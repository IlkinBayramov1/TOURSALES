import prisma from '../../config/db.js';
import ApiError from '../../core/api.error.js';
import { ROLES, isAdminStaffRole } from '../../config/constants.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import notificationsService from '../notifications/notifications.service.js';
import {
  ADMIN_VIEW_AUDIT_COOLDOWN_MS,
  ALLOWED_CHAT_STATUSES,
  VENDOR_CHAT_ROLES,
  assertChatParticipant,
  formatAvgResponseText,
  getAgencyRole,
  getRelationshipAndContactLock,
  recordChatAudit,
  resolveContextCardMeta,
  serializeConversationsBatch,
} from './chat.helpers.js';

const CONVERSATION_INCLUDE = {
  company: {
    select: {
      id: true,
      name: true,
      logoUrl: true,
      rating: true,
      avgChatResponseMinutes: true,
      avgChatResponseCount: true,
    },
  },
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      phoneNumber: true,
    },
  },
};

class ChatService {
  /**
   * "Bir agentlik = bir söhbət" (DIRECT) və ayrı Tender söhbəti (CUSTOM_TOUR)
   * - Vendor yalnız mövcud sifarişi və ya tender təklifi olan müştəri ilə söhbət aça bilər.
   * - Bloklanmış söhbət yenidən açılanda status: BLOCKED olaraq qalır (bypass edilmir).
   */
  async startOrGetConversation({
    userId,
    companyId,
    contextType = 'GENERAL',
    contextTourId = null,
    contextHotelId = null,
    contextBookingId = null,
    contextCustomTourRequestId = null,
    contextCustomTourBidId = null,
    callerRole = null,
    currentUser = null,
  }) {
    if (callerRole === ROLES.VENDOR) {
      const agencyRole = getAgencyRole(currentUser);
      if (!VENDOR_CHAT_ROLES.has(agencyRole)) {
        throw ApiError.forbidden('Çat bölməsinə yalnız Şirkət Sahibi və Menecer daxil ola bilər.');
      }
    }

    if (isAdminStaffRole(callerRole)) {
      throw ApiError.forbidden('Admin heyəti yeni müştəri-agentlik söhbəti başlada bilməz.');
    }

    let resolvedUserId = userId;
    let resolvedCompanyId = companyId;
    let resolvedRequestId = contextCustomTourRequestId || null;
    let customRequest = null;
    let customBid = null;

    const isTender = String(contextType || '').toUpperCase() === 'CUSTOM_TOUR' || Boolean(resolvedRequestId || contextCustomTourBidId);
    const threadScope = isTender ? 'CUSTOM_TOUR' : 'DIRECT';

    if (isTender) {
      if (contextCustomTourBidId) {
        customBid = await prisma.customTourBid.findUnique({
          where: { id: contextCustomTourBidId },
        });
        if (!resolvedRequestId && customBid) resolvedRequestId = customBid.requestId;
        if (!resolvedCompanyId && customBid) resolvedCompanyId = customBid.companyId;
      }

      if (!resolvedRequestId) {
        throw ApiError.badRequest('Fərdi tur sorğusu ID-si (contextCustomTourRequestId) tələb olunur.');
      }

      customRequest = await prisma.customTourRequest.findUnique({
        where: { id: resolvedRequestId },
      });
      if (!customRequest) {
        throw ApiError.notFound('Fərdi tur sorğusu tapılmadı.');
      }

      if (callerRole === ROLES.VENDOR) {
        resolvedUserId = customRequest.userId;
      } else if (customRequest.userId !== resolvedUserId) {
        throw ApiError.forbidden('Bu fərdi tur sorğusuna giriş icazəniz yoxdur.');
      }
    }

    if (!resolvedUserId || !resolvedCompanyId) {
      throw ApiError.badRequest('userId və companyId tələb olunur.');
    }

    // Məxfilik & "İlk mesajı müştəri yazır" qaydası:
    // Agentlik YALNIZ sifariş və ya tenderə təklifi olduqda özü söhbət başlada bilər.
    if (callerRole === ROLES.VENDOR) {
      const rel = await getRelationshipAndContactLock(resolvedCompanyId, resolvedUserId, {
        threadScope,
        contextCustomTourRequestId: resolvedRequestId,
      });
      if (!rel.canVendorInitiate) {
        throw ApiError.forbidden(
          'Agentlik yalnız mövcud sifarişi və ya tender təklifi olan müştəri ilə söhbət başlada bilər.'
        );
      }
    }

    const conversationKey = isTender
      ? `TENDER:${resolvedRequestId}:${resolvedCompanyId}`
      : `DIRECT:${resolvedUserId}:${resolvedCompanyId}`;

    const contextResolved = await resolveContextCardMeta({
      contextType: isTender ? 'CUSTOM_TOUR' : contextType,
      contextTourId,
      contextHotelId,
      contextBookingId,
      customRequest,
      customBid,
    });

    const newPinnedMeta = contextResolved.pinnedMetaObj
      ? JSON.stringify(contextResolved.pinnedMetaObj)
      : null;

    // Unikal söhbəti tap (status-dan asılı olmayaraq: BLOCKED daxil!)
    let conversation = await prisma.conversation.findUnique({
      where: { conversationKey },
      include: CONVERSATION_INCLUDE,
    });

    if (!conversation) {
      // Legacy fallback: conversationKey null olan köhnə qeydlər
      conversation = await prisma.conversation.findFirst({
        where: isTender
          ? {
              userId: resolvedUserId,
              companyId: resolvedCompanyId,
              contextType: 'CUSTOM_TOUR',
              contextCustomTourRequestId: resolvedRequestId,
            }
          : {
              userId: resolvedUserId,
              companyId: resolvedCompanyId,
              contextType: { not: 'CUSTOM_TOUR' },
            },
        include: CONVERSATION_INCLUDE,
        orderBy: { lastMessageAt: 'desc' },
      });
    }

    if (conversation) {
      const updateData = {};
      if (!conversation.conversationKey) {
        updateData.conversationKey = conversationKey;
        updateData.threadScope = threadScope;
      }
      if (callerRole !== ROLES.VENDOR && conversation.deletedByUserAt) {
        updateData.deletedByUserAt = null;
      }
      if (callerRole === ROLES.VENDOR && conversation.deletedByVendorAt) {
        updateData.deletedByVendorAt = null;
      }
      if (isTender && contextCustomTourBidId && !conversation.contextCustomTourBidId) {
        updateData.contextCustomTourBidId = contextCustomTourBidId;
      }
      if (newPinnedMeta) {
        updateData.pinnedMeta = newPinnedMeta;
        updateData.contextType = contextResolved.contextType;
        if (contextResolved.contextTourId || contextTourId) {
          updateData.contextTourId = contextResolved.contextTourId || contextTourId;
        }
        if (contextResolved.contextHotelId || contextHotelId) {
          updateData.contextHotelId = contextResolved.contextHotelId || contextHotelId;
        }
        if (contextBookingId) {
          updateData.contextBookingId = contextBookingId;
        }
      }

      if (Object.keys(updateData).length > 0) {
        try {
          conversation = await prisma.conversation.update({
            where: { id: conversation.id },
            data: updateData,
            include: CONVERSATION_INCLUDE,
          });
        } catch {
          // Concurrent update fallback
          conversation = await prisma.conversation.findUnique({
            where: { id: conversation.id },
            include: CONVERSATION_INCLUDE,
          });
        }
      }

      return serializeConversationsBatch(
        conversation,
        currentUser || { id: resolvedUserId, role: callerRole || ROLES.USER }
      );
    }

    const conversationId = await generateUniqueId('C', 'conversation');
    try {
      conversation = await prisma.conversation.create({
        data: {
          id: conversationId,
          userId: resolvedUserId,
          companyId: resolvedCompanyId,
          threadScope,
          conversationKey,
          initiatedByRole: callerRole === ROLES.VENDOR ? 'VENDOR' : 'USER',
          contextType: contextResolved.contextType,
          contextTourId: contextResolved.contextTourId || contextTourId || null,
          contextHotelId: contextResolved.contextHotelId || contextHotelId || null,
          contextBookingId: contextBookingId || null,
          contextCustomTourRequestId: resolvedRequestId || null,
          contextCustomTourBidId: contextCustomTourBidId || null,
          pinnedMeta: newPinnedMeta,
          status: 'ACTIVE',
        },
        include: CONVERSATION_INCLUDE,
      });
    } catch (err) {
      if (err?.code === 'P2002') {
        conversation = await prisma.conversation.findUnique({
          where: { conversationKey },
          include: CONVERSATION_INCLUDE,
        });
      } else {
        throw err;
      }
    }

    return serializeConversationsBatch(
      conversation,
      currentUser || { id: resolvedUserId, role: callerRole || ROLES.USER }
    );
  }

  /**
   * Müştərinin söhbət siyahısı (Yalnız özünün silmədiyi söhbətlər)
   */
  async getUserConversations(userId) {
    const conversations = await prisma.conversation.findMany({
      where: { userId, deletedByUserAt: null },
      include: {
        company: CONVERSATION_INCLUDE.company,
      },
      orderBy: { lastMessageAt: 'desc' },
    });

    return serializeConversationsBatch(conversations, { id: userId, role: ROLES.USER });
  }

  /**
   * Agentliyin söhbət siyahısı:
   * - Yalnız mesaj yazılmış və ya Vendor-un öz sifariş/tenderdən başlatdığı söhbətlər ("İlk mesajı müştəri yazır")
   * - Yalnız Hamısı / Cavabsız filtrləri
   * - Telefon/email sifariş təsdiqlənənə qədər gizli
   */
  async getVendorConversations(companyId, query = {}, currentUser = null) {
    if (currentUser) {
      const agencyRole = getAgencyRole(currentUser);
      if (!VENDOR_CHAT_ROLES.has(agencyRole)) {
        throw ApiError.forbidden('Çat siyahısına yalnız Şirkət Sahibi və Menecer baxa bilər.');
      }
    }

    const { filter = 'ALL', search } = query || {};
    const where = {
      companyId,
      deletedByVendorAt: null,
      AND: [
        {
          OR: [{ messages: { some: {} } }, { initiatedByRole: 'VENDOR' }],
        },
      ],
    };

    if (String(filter).toUpperCase() === 'UNANSWERED') {
      where.AND.push({
        OR: [
          { lastMessageSenderRole: 'USER' },
          { lastUnansweredUserMessageAt: { not: null } },
          { unreadCountVendor: { gt: 0 } },
        ],
      });
    }

    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.AND.push({
        OR: [
          { user: { name: { contains: q, mode: 'insensitive' } } },
          { lastMessageText: { contains: q, mode: 'insensitive' } },
        ],
      });
    }

    const conversations = await prisma.conversation.findMany({
      where,
      include: {
        user: CONVERSATION_INCLUDE.user,
        company: CONVERSATION_INCLUDE.company,
      },
      orderBy: { lastMessageAt: 'desc' },
    });

    return serializeConversationsBatch(
      conversations,
      currentUser || { role: ROLES.VENDOR, agencyRole: 'OWNER', companyId }
    );
  }

  /**
   * Tək söhbətin məlumatını gətirir (/chat/:id səhifəsi və ya Admin yoxlaması üçün)
   */
  async getConversationById(conversationId, currentUser) {
    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: CONVERSATION_INCLUDE,
    });

    if (!conversation) {
      throw ApiError.notFound('Çat söhbəti tapılmadı.');
    }

    await assertChatParticipant(conversation, currentUser);

    return serializeConversationsBatch(conversation, currentUser);
  }

  /**
   * Mesaj tarixçəsini gətirir:
   * - Admin baxışı hər dəfə AuditLog-a yazılır (30s cooldown ilə auto-poll dublikatlarını önləyərək)
   */
  async getMessages(conversationId, currentUser, options = {}) {
    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      select: {
        id: true,
        userId: true,
        companyId: true,
        clearedByUserAt: true,
        clearedByVendorAt: true,
      },
    });

    if (!conversation) {
      throw ApiError.notFound('Çat otağı tapılmadı.');
    }

    await assertChatParticipant(conversation, currentUser);

    const isAdminViewer = isAdminStaffRole(currentUser.role);
    if (isAdminViewer && options.poll !== 'true' && options.poll !== true) {
      const cooldownCutoff = new Date(Date.now() - ADMIN_VIEW_AUDIT_COOLDOWN_MS);
      const performerLabel = `${currentUser.name || currentUser.email || currentUser.id} (${currentUser.role})`;
      const recentAudit = await prisma.auditLog.findFirst({
        where: {
          entityName: 'Conversation',
          entityId: conversationId,
          action: 'ADMIN_VIEW_CHAT',
          performedBy: performerLabel,
          createdAt: { gte: cooldownCutoff },
        },
        select: { id: true },
      });

      if (!recentAudit) {
        await recordChatAudit({
          tenantId: conversation.companyId,
          entityName: 'Conversation',
          entityId: conversationId,
          action: 'ADMIN_VIEW_CHAT',
          performedByUser: currentUser,
          newValues: {
            viewerId: currentUser.id,
            viewerRole: currentUser.role,
            reason: options.reason || (options.ticketId ? 'Müştəri şikayəti / Bilet araşdırması' : 'Qayda pozuntusu / Şikayət yoxlaması'),
            ticketId: options.ticketId || null,
          },
        });
      }
    }

    const where = { conversationId };
    if (!isAdminViewer) {
      if (currentUser.role === ROLES.VENDOR && conversation.clearedByVendorAt) {
        where.createdAt = { gt: conversation.clearedByVendorAt };
      } else if (currentUser.role !== ROLES.VENDOR && conversation.clearedByUserAt) {
        where.createdAt = { gt: conversation.clearedByUserAt };
      }
    }

    return prisma.chatMessage.findMany({
      where,
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Mesaj göndərilməsi:
   * - Admin mesaj göndərə bilməz (403)
   * - BLOCKED söhbətə mesaj gedə bilməz (403)
   * - GUIDE / ACCOUNTANT yaza bilməz (403)
   * - Fərqli tur/sifarişdən yazdıqda eyni söhbətin içində kiçik tur kartı (CONTEXT_CARD) əlavə olunur
   * - Dərhal WhatsApp göndərilmir (yalnız real-vaxt sayt bildirişi; 10 dəq oxunmazsa cron işləyir)
   */
  async sendMessage({
    conversationId,
    currentUser,
    senderId,
    senderRole = 'USER',
    content,
    attachments = null,
    messageType = 'TEXT',
    metaJson = null,
    contextType: msgContextType = null,
    contextTourId: msgTourId = null,
    contextHotelId: msgHotelId = null,
    contextBookingId: msgBookingId = null,
  }) {
    if (!currentUser) {
      throw ApiError.unauthorized('Autentifikasiya tələb olunur.');
    }

    if (isAdminStaffRole(currentUser.role)) {
      throw ApiError.forbidden(
        'Admin heyəti müştəri-agentlik çatında mesaj göndərə bilməz. Müştəriyə cavabı Dəstək Biletində yazın.'
      );
    }

    const trimmedContent = typeof content === 'string' ? content.trim() : '';
    const hasAttachments = Array.isArray(attachments) && attachments.length > 0;
    if (!trimmedContent && !hasAttachments && !metaJson) {
      throw ApiError.badRequest('Mesaj mətni və ya qoşma fayl tələb olunur.');
    }

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        user: { select: { id: true, name: true, email: true, phoneNumber: true } },
        company: {
          select: {
            id: true,
            name: true,
            avgChatResponseMinutes: true,
            avgChatResponseCount: true,
          },
        },
      },
    });

    if (!conversation) {
      throw ApiError.notFound('Çat otağı tapılmadı.');
    }

    await assertChatParticipant(conversation, currentUser);

    if (conversation.status === 'BLOCKED') {
      throw ApiError.forbidden('Bu söhbət bloklanıb. Yeni mesaj göndərilə bilməz.');
    }

    const isSenderUser = currentUser.role !== ROLES.VENDOR;
    const effectiveSenderRole = isSenderUser ? 'USER' : 'VENDOR';
    const now = new Date();

    // 1. Eyni söhbətin içində tur/sifariş konteksti dəyişibsə, kiçik CONTEXT_CARD mesajı əlavə et
    let nextLastContextCardKey = conversation.lastContextCardKey;
    const candidateTourId = msgTourId !== undefined && msgTourId !== null ? msgTourId : conversation.contextTourId;
    const candidateHotelId = msgHotelId !== undefined && msgHotelId !== null ? msgHotelId : conversation.contextHotelId;
    const candidateBookingId = msgBookingId !== undefined && msgBookingId !== null ? msgBookingId : conversation.contextBookingId;
    const candidateContextType = msgContextType || conversation.contextType;

    if (conversation.threadScope !== 'CUSTOM_TOUR' && conversation.contextType !== 'CUSTOM_TOUR') {
      const targetContext = await resolveContextCardMeta({
        contextType: candidateContextType,
        contextTourId: candidateTourId,
        contextHotelId: candidateHotelId,
        contextBookingId: candidateBookingId,
      });

      if (targetContext.contextCardKey && targetContext.contextCardKey !== conversation.lastContextCardKey) {
        const cardMsgId = await generateUniqueId('CM', 'chatMessage');
        const cardMessage = await prisma.chatMessage.create({
          data: {
            id: cardMsgId,
            conversationId,
            senderId,
            senderRole: 'SYSTEM',
            messageType: 'CONTEXT_CARD',
            content: targetContext.pinnedMetaObj?.title || 'Seçilmiş Tur / Sifariş',
            metaJson: targetContext.pinnedMetaObj ? JSON.stringify(targetContext.pinnedMetaObj) : null,
            isRead: true,
            readAt: now,
            isSystemEvent: true,
          },
        });
        nextLastContextCardKey = targetContext.contextCardKey;

        try {
          notificationsService.broadcastChatMessage(conversationId, cardMessage, {
            userId: conversation.userId,
            companyId: conversation.companyId,
            unreadCountUser: conversation.unreadCountUser,
            unreadCountVendor: conversation.unreadCountVendor,
          });
        } catch {
          // non-fatal
        }
      }
    }

    // Detect structured promo offer when Vendor sends offer text
    let finalMsgType = messageType || 'TEXT';
    let finalMetaJson = metaJson
      ? typeof metaJson === 'string'
        ? metaJson
        : JSON.stringify(metaJson)
      : null;
    if (!isSenderUser && finalMsgType === 'TEXT' && trimmedContent.includes('XÜSUSİ TƏKLİF')) {
      finalMsgType = 'PROMO_OFFER';
    }

    const messageId = await generateUniqueId('CM', 'chatMessage');
    const message = await prisma.chatMessage.create({
      data: {
        id: messageId,
        conversationId,
        senderId,
        senderRole: effectiveSenderRole,
        messageType: finalMsgType,
        content: trimmedContent,
        attachments: hasAttachments ? JSON.stringify(attachments) : null,
        metaJson: finalMetaJson,
        isRead: false,
      },
    });

    // Update Company average response speed when Vendor answers an unanswered turn
    if (!isSenderUser && conversation.lastUnansweredUserMessageAt) {
      const turnMinutes = Math.max(
        1,
        Math.min(10080, Math.round((now.getTime() - new Date(conversation.lastUnansweredUserMessageAt).getTime()) / 60000))
      );
      const prevCount = Number(conversation.company?.avgChatResponseCount || 0);
      const prevAvg = Number(conversation.company?.avgChatResponseMinutes || 0);
      const nextCount = prevCount + 1;
      const nextAvg = Math.max(1, Math.round((prevAvg * prevCount + turnMinutes) / nextCount));
      await prisma.company.update({
        where: { id: conversation.companyId },
        data: {
          avgChatResponseMinutes: nextAvg,
          avgChatResponseCount: nextCount,
        },
      }).catch((e) => console.warn('[Chat AvgResponse update warning]:', e.message));
    }

    const previewText =
      finalMsgType === 'SUPPORT_REDIRECT'
        ? 'Dəstək Mərkəzinə yönləndirmə'
        : trimmedContent || '[Fayl əlavə edildi]';

    const updateData = {
      lastMessageText: previewText,
      lastMessageAt: now,
      lastMessageSenderRole: effectiveSenderRole,
      lastContextCardKey: nextLastContextCardKey,
      deletedByUserAt: null,
      deletedByVendorAt: null,
    };

    if (isSenderUser) {
      updateData.lastCustomerMessageAt = now;
      if (!conversation.lastUnansweredUserMessageAt) {
        updateData.lastUnansweredUserMessageAt = now;
      }
      updateData.unreadCountVendor = { increment: 1 };
      if (!conversation.lastUnreadForVendorSince || conversation.unreadCountVendor === 0) {
        updateData.lastUnreadForVendorSince = now;
      }
    } else {
      updateData.lastVendorReplyAt = now;
      updateData.lastUnansweredUserMessageAt = null;
      updateData.supportSuggested24hAt = null;
      updateData.unreadCountUser = { increment: 1 };
      if (!conversation.lastUnreadForUserSince || conversation.unreadCountUser === 0) {
        updateData.lastUnreadForUserSince = now;
      }
    }

    const updatedConv = await prisma.conversation.update({
      where: { id: conversationId },
      data: updateData,
    });

    // Yalnız real-vaxt sayt bildirişi (Socket.IO) yayımlanır.
    // 10 dəqiqə oxunmadıqda cron 1 ədəd WhatsApp/Email göndərir.
    try {
      notificationsService.broadcastChatMessage(conversationId, message, {
        userId: updatedConv.userId,
        companyId: updatedConv.companyId,
        unreadCountUser: updatedConv.unreadCountUser,
        unreadCountVendor: updatedConv.unreadCountVendor,
        status: updatedConv.status,
      });
    } catch (e) {
      console.warn('Chat message broadcast warning:', e.message);
    }

    return message;
  }

  /**
   * Agentlik şikayət/geri ödəniş zamanı "Dəstəyə yönləndir" düyməsi ilə müştəriyə bilet keçidi göndərir
   */
  async sendSupportRedirect(conversationId, currentUser, { department = 'ORDER_TOUR', bookingId = null, reason = '' } = {}) {
    if (!currentUser || currentUser.role !== ROLES.VENDOR) {
      throw ApiError.forbidden('Yalnız agentlik nümayəndəsi müştərini dəstəyə yönləndirə bilər.');
    }
    const agencyRole = getAgencyRole(currentUser);
    if (!VENDOR_CHAT_ROLES.has(agencyRole)) {
      throw ApiError.forbidden('Bu əməliyyat yalnız Şirkət Sahibi və Menecer üçündür.');
    }

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
    });
    if (!conversation) {
      throw ApiError.notFound('Çat otağı tapılmadı.');
    }
    if (conversation.companyId !== currentUser.companyId) {
      throw ApiError.forbidden('Bu söhbət sizin şirkətə aid deyil.');
    }
    if (conversation.status === 'BLOCKED') {
      throw ApiError.forbidden('Bloklanmış söhbətdə yönləndirmə göndərilə bilməz.');
    }

    const resolvedBookingId = bookingId || conversation.contextBookingId || null;
    const params = new URLSearchParams();
    params.set('conversationId', conversationId);
    params.set('companyId', conversation.companyId);
    if (resolvedBookingId) params.set('bookingId', resolvedBookingId);
    if (department) params.set('department', String(department).toUpperCase());

    const ticketUrl = `/account/tickets/new?${params.toString()}`;
    const trimmedReason = String(reason || '').trim();
    const contentText = trimmedReason
      ? `Bu məsələ (şikayət, ləğv və ya geri ödəniş) Platforma Dəstək Mərkəzi tərəfindən icra olunur. Qeyd: ${trimmedReason}`
      : 'Şikayət, sifariş ləğvi və ya geri ödəniş sorğunuz üçün Platforma Dəstək Mərkəzinə bilet açmağınız xahiş olunur.';

    return this.sendMessage({
      conversationId,
      currentUser,
      senderId: currentUser.id,
      senderRole: 'VENDOR',
      content: contentText,
      messageType: 'SUPPORT_REDIRECT',
      metaJson: {
        type: 'SUPPORT_REDIRECT',
        department: String(department || 'ORDER_TOUR').toUpperCase(),
        bookingId: resolvedBookingId,
        companyId: conversation.companyId,
        conversationId,
        ticketUrl,
        reason: trimmedReason || null,
      },
    });
  }

  /**
   * Oxundu qeyd edilməsi + 10 dəqiqəlik bildiriş sayğaclarının sıfırlanması
   */
  async markAsRead(conversationId, currentUser) {
    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { id: true, userId: true, companyId: true },
    });

    if (!conversation) {
      throw ApiError.notFound('Çat otağı tapılmadı.');
    }

    await assertChatParticipant(conversation, currentUser);

    // Admin yalnız izləyicidir: qarşı tərəfin oxunmamış sayğacını sıfırlamır
    if (isAdminStaffRole(currentUser.role)) {
      return { success: true };
    }

    const isUser = currentUser.role !== ROLES.VENDOR;
    const readerRole = isUser ? 'USER' : 'VENDOR';

    await prisma.conversation.update({
      where: { id: conversationId },
      data: isUser
        ? {
            unreadCountUser: 0,
            lastUnreadForUserSince: null,
            userOfflineAlertSentAt: null,
          }
        : {
            unreadCountVendor: 0,
            lastUnreadForVendorSince: null,
            vendorOfflineAlertSentAt: null,
          },
    });

    await prisma.chatMessage.updateMany({
      where: {
        conversationId,
        senderRole: isUser ? { not: 'USER' } : 'USER',
        isRead: false,
      },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    try {
      notificationsService.broadcastChatRead(conversationId, readerRole);
    } catch (e) {
      console.warn('Chat read broadcast warning:', e.message);
    }

    return { success: true };
  }

  /**
   * Canned Responses (Hazır Cavablar)
   */
  async getCannedResponses(companyId) {
    return prisma.cannedResponse.findMany({
      where: { companyId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createCannedResponse(companyId, { title, shortcut, content, category = 'GENERAL' }) {
    if (!title || !shortcut || !content) {
      throw ApiError.badRequest('Başlıq, qısa yol (shortcut) və mətn tələb olunur.');
    }
    const id = await generateUniqueId('CR', 'cannedResponse');
    const cleanShortcut = String(shortcut).trim();
    return prisma.cannedResponse.create({
      data: {
        id,
        companyId,
        title: String(title).trim(),
        shortcut: cleanShortcut.startsWith('/') ? cleanShortcut : `/${cleanShortcut}`,
        content: String(content).trim(),
        category,
      },
    });
  }

  async deleteCannedResponse(id, companyId) {
    return prisma.cannedResponse.deleteMany({
      where: { id, companyId },
    });
  }

  /**
   * Vendor yanda "Qısa Müştəri Kartı" — ad, sifarişlər, səfər tarixi.
   * Telefon və email yalnız sifariş təsdiqlənəndən sonra açılır!
   */
  async getCustomerCrmProfileByConversation(conversationId, currentUser) {
    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      select: {
        id: true,
        userId: true,
        companyId: true,
        threadScope: true,
        contextType: true,
        contextCustomTourRequestId: true,
        status: true,
        blockedByRole: true,
        blockedReason: true,
      },
    });

    if (!conversation) {
      throw ApiError.notFound('Söhbət tapılmadı.');
    }

    await assertChatParticipant(conversation, currentUser);

    const user = await prisma.user.findUnique({
      where: { id: conversation.userId },
      select: {
        id: true,
        name: true,
        email: true,
        phoneNumber: true,
        status: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw ApiError.notFound('İstifadəçi tapılmadı.');
    }

    const isAdmin = isAdminStaffRole(currentUser.role);
    const scope =
      conversation.threadScope === 'CUSTOM_TOUR' || conversation.contextType === 'CUSTOM_TOUR'
        ? 'CUSTOM_TOUR'
        : 'DIRECT';

    const rel = await getRelationshipAndContactLock(conversation.companyId, conversation.userId, {
      threadScope: scope,
      contextCustomTourRequestId: conversation.contextCustomTourRequestId,
    });

    const unlocked = isAdmin || rel.contactUnlocked;

    return {
      contactUnlocked: unlocked,
      user: {
        id: user.id,
        name: user.name,
        email: unlocked ? user.email : null,
        phoneNumber: unlocked ? user.phoneNumber : null,
        status: user.status,
        createdAt: user.createdAt,
      },
      totalBookingsCount: rel.allBookings.length,
      recentBookings: rel.allBookings.slice(0, 8),
    };
  }

  /**
   * İki vəziyyət: ACTIVE və BLOCKED.
   * Admin istənilən vaxt bloklaya/aça bilər. Vendor yalnız Admin bloklamayıbsa dəyişə bilər.
   */
  async updateConversationStatus(conversationId, currentUser, status, reason = '') {
    const normalizedStatus = String(status || '').trim().toUpperCase();
    if (!ALLOWED_CHAT_STATUSES.has(normalizedStatus)) {
      throw ApiError.badRequest('Yalnız ACTIVE (Aktiv) və BLOCKED (Bloklanıb) statuslarına icazə verilir.');
    }

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: CONVERSATION_INCLUDE,
    });

    if (!conversation) {
      throw ApiError.notFound('Söhbət tapılmadı.');
    }

    await assertChatParticipant(conversation, currentUser);

    if (currentUser.role === ROLES.USER) {
      throw ApiError.forbidden('Müştəri söhbət statusunu dəyişə bilməz.');
    }

    const isAdmin = isAdminStaffRole(currentUser.role);
    if (!isAdmin && conversation.blockedByRole === 'ADMIN' && normalizedStatus === 'ACTIVE') {
      throw ApiError.forbidden('Bu söhbət Platforma Admini tərəfindən bloklanıb. Yalnız Admin aktiv edə bilər.');
    }

    const now = new Date();
    const actorRole = isAdmin ? 'ADMIN' : 'VENDOR';
    const trimmedReason = String(reason || '').trim() || null;

    const updated = await prisma.conversation.update({
      where: { id: conversationId },
      data:
        normalizedStatus === 'BLOCKED'
          ? {
              status: 'BLOCKED',
              blockedByRole: actorRole,
              blockedById: currentUser.id,
              blockedAt: now,
              blockedReason: trimmedReason,
            }
          : {
              status: 'ACTIVE',
              blockedByRole: null,
              blockedById: null,
              blockedAt: null,
              blockedReason: null,
            },
      include: CONVERSATION_INCLUDE,
    });

    const sysMsgId = await generateUniqueId('CM', 'chatMessage');
    await prisma.chatMessage.create({
      data: {
        id: sysMsgId,
        conversationId,
        senderId: currentUser.id,
        senderRole: 'SYSTEM',
        messageType: 'SYSTEM',
        content:
          normalizedStatus === 'BLOCKED'
            ? `Söhbət bloklandı (${actorRole === 'ADMIN' ? 'Platforma Nəzarəti' : 'Agentlik'}).${trimmedReason ? ` Səbəb: ${trimmedReason}` : ''}`
            : 'Söhbət yenidən aktiv edildi.',
        isRead: true,
        readAt: now,
        isSystemEvent: true,
      },
    });

    await recordChatAudit({
      tenantId: conversation.companyId,
      entityName: 'Conversation',
      entityId: conversationId,
      action: normalizedStatus === 'BLOCKED' ? 'CONVERSATION_BLOCKED' : 'CONVERSATION_UNBLOCKED',
      performedByUser: currentUser,
      oldValues: { status: conversation.status, blockedByRole: conversation.blockedByRole },
      newValues: { status: normalizedStatus, blockedByRole: normalizedStatus === 'BLOCKED' ? actorRole : null, reason: trimmedReason },
    });

    try {
      notificationsService.broadcastChatMessage(conversationId, null, {
        userId: updated.userId,
        companyId: updated.companyId,
        unreadCountUser: updated.unreadCountUser,
        unreadCountVendor: updated.unreadCountVendor,
        status: updated.status,
      });
    } catch {
      // non-fatal
    }

    return serializeConversationsBatch(updated, currentUser);
  }

  /**
   * Yumşaq silmə: yalnız silən tərəfdən gizlədir (qarşı tərəfdə və Admin-də qalır)
   */
  async deleteConversation(conversationId, currentUser) {
    if (isAdminStaffRole(currentUser.role)) {
      throw ApiError.forbidden('Admin heç bir söhbəti silə bilməz.');
    }

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { id: true, userId: true, companyId: true },
    });

    if (!conversation) {
      throw ApiError.notFound('Çat otağı tapılmadı.');
    }

    await assertChatParticipant(conversation, currentUser);

    const now = new Date();
    const isVendor = currentUser.role === ROLES.VENDOR;

    await prisma.conversation.update({
      where: { id: conversationId },
      data: isVendor
        ? {
            deletedByVendorAt: now,
            clearedByVendorAt: now,
            unreadCountVendor: 0,
            lastUnreadForVendorSince: null,
            vendorOfflineAlertSentAt: null,
          }
        : {
            deletedByUserAt: now,
            clearedByUserAt: now,
            unreadCountUser: 0,
            lastUnreadForUserSince: null,
            userOfflineAlertSentAt: null,
          },
    });

    return { success: true };
  }

  /**
   * Cron (Bildirişlər):
   * 1) 10 dəqiqə oxunmayan mesajlara 1 dəfə WhatsApp və ya Email (oxuyana qədər təkrarlanmır)
   * 2) 24 saat cavab verilməyən söhbətlərdə müştəriyə "Dəstəyə yaz" təklifi
   */
  async processChatNotificationTimers({ now = new Date(), frontendWebUrl = '', frontendVendorUrl = '' } = {}) {
    const tenMinCutoff = new Date(now.getTime() - 10 * 60 * 1000);
    const dayCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    let userAlertsSent = 0;
    let vendorAlertsSent = 0;
    let supportNudgesSent = 0;

    // 1A. Müştəri tərəfində 10+ dəq oxunmayan aktiv söhbətlər
    const unreadUserConvs = await prisma.conversation.findMany({
      where: {
        status: 'ACTIVE',
        unreadCountUser: { gt: 0 },
        lastUnreadForUserSince: { not: null, lte: tenMinCutoff },
        userOfflineAlertSentAt: null,
      },
      include: {
        user: { select: { id: true, name: true, email: true, phoneNumber: true } },
        company: { select: { id: true, name: true } },
      },
      take: 50,
    });

    const webBase = (frontendWebUrl || 'http://localhost:5173').replace(/\/+$/, '');
    const vendorBase = (frontendVendorUrl || 'http://localhost:5173/vendor').replace(/\/+$/, '');

    for (const conv of unreadUserConvs) {
      // Saytdadırsa, yalnız sayt bildirişi gedir — istifadəçi artıq onlayndırsa və saytda aktivdirsə,
      // lakin 10 dəqiqə ərzində hələ də oxumayıbsa yalnız oflayn olanlara və ya 10 dəq oxunmayanlara tək WA/Email
      const isTender = conv.threadScope === 'CUSTOM_TOUR' || conv.contextType === 'CUSTOM_TOUR';
      let isPaidTender = false;
      if (isTender && conv.contextCustomTourRequestId) {
        const req = await prisma.customTourRequest.findUnique({
          where: { id: conv.contextCustomTourRequestId },
          select: { status: true },
        });
        isPaidTender = Boolean(req && ['PAID_CONFIRMED', 'COMPLETED'].includes(req.status));
      }

      const senderLabel = isTender && !isPaidTender ? 'Tərəfdaş Tur Agentliyi' : conv.company?.name || 'Tur Agentliyi';
      const targetUrl = isTender && !isPaidTender && conv.contextCustomTourRequestId
        ? `${webBase}/custom-tour/${conv.contextCustomTourRequestId}`
        : `${webBase}/chat/${conv.id}`;

      const msgBody = `Hörmətli ${conv.user?.name || 'Müştəri'}, ${senderLabel} tərəfindən 10 dəqiqədən artıqdır oxunmamış mesajınız var.\nKeçid: ${targetUrl}\nTOURSALES`;

      let delivered = false;
      if (conv.user?.phoneNumber) {
        const waRes = await notificationsService.sendWhatsApp({
          to: conv.user.phoneNumber,
          text: msgBody,
          templateName: 'chat_unread_10m_alert',
          bookingId: conv.contextBookingId || null,
          metadata: { conversationId: conv.id, companyId: conv.companyId },
        }).catch(() => null);
        delivered = Boolean(waRes?.success);
      }
      if (!delivered && conv.user?.email) {
        await notificationsService.send({
          userId: conv.user.id,
          email: conv.user.email,
          type: 'CHAT_UNREAD_10M',
          title: `${senderLabel} — Oxunmamış mesajınız var`,
          message: msgBody,
        }).catch(() => {});
        delivered = true;
      }

      await prisma.conversation.update({
        where: { id: conv.id },
        data: { userOfflineAlertSentAt: now },
      });
      userAlertsSent++;
    }

    // 1B. Agentlik tərəfində 10+ dəq oxunmayan aktiv söhbətlər
    const unreadVendorConvs = await prisma.conversation.findMany({
      where: {
        status: 'ACTIVE',
        unreadCountVendor: { gt: 0 },
        lastUnreadForVendorSince: { not: null, lte: tenMinCutoff },
        vendorOfflineAlertSentAt: null,
      },
      include: {
        user: { select: { id: true, name: true } },
        company: { select: { id: true, name: true, email: true, phoneNumber: true } },
      },
      take: 50,
    });

    for (const conv of unreadVendorConvs) {
      const chatUrl = `${vendorBase}/chat?conversationId=${conv.id}`;
      const customerLabel = conv.user?.name || 'Müştəri';
      const msgBody = `Hörmətli ${conv.company?.name || 'Tərəfdaş'}, "${customerLabel}" tərəfindən 10 dəqiqədən artıqdır oxunmamış mesaj var.\nCavab vermək üçün keçid: ${chatUrl}\nTOURSALES`;

      let delivered = false;
      if (conv.company?.phoneNumber) {
        const waRes = await notificationsService.sendWhatsApp({
          to: conv.company.phoneNumber,
          text: msgBody,
          templateName: 'vendor_chat_unread_10m_alert',
          bookingId: conv.contextBookingId || null,
          metadata: { conversationId: conv.id, companyId: conv.companyId },
        }).catch(() => null);
        delivered = Boolean(waRes?.success);
      }
      if (!delivered && conv.company?.email) {
        await notificationsService.send({
          userId: null,
          email: conv.company.email,
          type: 'VENDOR_CHAT_UNREAD_10M',
          title: `Yeni cavabsız müştəri mesajı — ${customerLabel}`,
          message: msgBody,
        }).catch(() => {});
      }

      await prisma.conversation.update({
        where: { id: conv.id },
        data: { vendorOfflineAlertSentAt: now },
      });
      vendorAlertsSent++;
    }

    // 2. Agentlik 24 saat cavab verməsə -> Müştəriyə "Dəstəyə yaz" təklifi
    const unanswered24hConvs = await prisma.conversation.findMany({
      where: {
        status: 'ACTIVE',
        lastUnansweredUserMessageAt: { not: null, lte: dayCutoff },
        supportSuggested24hAt: null,
      },
      include: {
        company: { select: { id: true, name: true } },
        user: { select: { id: true, name: true } },
      },
      take: 50,
    });

    for (const conv of unanswered24hConvs) {
      const nudgeMsgId = await generateUniqueId('CM', 'chatMessage');
      const params = new URLSearchParams();
      params.set('conversationId', conv.id);
      params.set('companyId', conv.companyId);
      if (conv.contextBookingId) params.set('bookingId', conv.contextBookingId);
      const ticketUrl = `/account/tickets/new?${params.toString()}`;

      const nudgeMsg = await prisma.chatMessage.create({
        data: {
          id: nudgeMsgId,
          conversationId: conv.id,
          senderId: 'SYSTEM',
          senderRole: 'SYSTEM',
          messageType: 'SUPPORT_NUDGE',
          content:
            'Agentlik 24 saat ərzində cavab vermədiyi üçün sualınızı və ya şikayətinizi birbaşa Platforma Dəstək Mərkəzinə yönləndirə bilərsiniz.',
          metaJson: JSON.stringify({
            type: 'SUPPORT_NUDGE',
            ticketUrl,
            conversationId: conv.id,
            companyId: conv.companyId,
            bookingId: conv.contextBookingId || null,
          }),
          isRead: false,
          isSystemEvent: true,
        },
      });

      await prisma.conversation.update({
        where: { id: conv.id },
        data: { supportSuggested24hAt: now },
      });

      try {
        notificationsService.broadcastChatMessage(conv.id, nudgeMsg, {
          userId: conv.userId,
          companyId: conv.companyId,
          unreadCountUser: conv.unreadCountUser,
          unreadCountVendor: conv.unreadCountVendor,
        });
        await notificationsService.send({
          userId: conv.userId,
          type: 'CHAT_24H_SUPPORT_SUGGESTED',
          title: '24 saat cavab verilmədi — Dəstəyə yaz',
          message: 'Agentlik 24 saatdır cavab verməyib. Problem və ya sualınız üçün Dəstək bileti aça bilərsiniz.',
        });
      } catch {
        // non-fatal
      }

      supportNudgesSent++;
    }

    return { userAlertsSent, vendorAlertsSent, supportNudgesSent };
  }
}

export const chatService = new ChatService();
export default chatService;
