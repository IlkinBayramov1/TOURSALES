import prisma from '../../config/db.js';
import env from '../../config/env.js';
import ApiError from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import { whatsappProvider } from '../notifications/whatsapp.provider.js';
import notificationsService from '../notifications/notifications.service.js';

const assertConversationParticipant = (conversation, currentUser) => {
  if (!currentUser) {
    throw ApiError.unauthorized('Autentifikasiya tələb olunur.');
  }
  if (currentUser.role === ROLES.SUPERADMIN) return true;
  if (conversation.userId === currentUser.id) return true;
  if (currentUser.companyId && conversation.companyId === currentUser.companyId) return true;
  throw ApiError.forbidden('Bu söhbətə giriş icazəniz yoxdur.');
};

const maskConversationUserPii = (conversation) => {
  if (!conversation || conversation.contextType !== 'CUSTOM_TOUR' || !conversation.user) {
    return conversation;
  }
  return {
    ...conversation,
    user: {
      ...conversation.user,
      email: null,
      phoneNumber: null,
    },
  };
};

const buildCustomTourPinnedMeta = (customRequest, customBid) => {
  if (!customRequest) return null;
  let destArray = [];
  try {
    destArray =
      typeof customRequest.destinations === 'string'
        ? JSON.parse(customRequest.destinations)
        : customRequest.destinations || [];
  } catch {
    destArray = [];
  }

  return JSON.stringify({
    type: 'CUSTOM_TOUR',
    id: customRequest.id,
    requestNumber: customRequest.requestNumber,
    bidId: customBid?.id || null,
    bidNumber: customBid?.bidNumber || null,
    title: customRequest.title,
    destinations: Array.isArray(destArray) ? destArray : [],
    startDate: customRequest.startDate,
    endDate: customRequest.endDate,
    pax: (Number(customRequest.adultsCount) || 0) + (Number(customRequest.childrenCount) || 0),
    budgetMin:
      customRequest.budgetMin !== null && customRequest.budgetMin !== undefined
        ? Number(customRequest.budgetMin)
        : null,
    budgetMax:
      customRequest.budgetMax !== null && customRequest.budgetMax !== undefined
        ? Number(customRequest.budgetMax)
        : null,
    offeredPrice: customBid?.offeredPrice !== undefined ? Number(customBid.offeredPrice) : null,
    status: customRequest.status,
    link: `/custom-tour/${customRequest.id}`,
  });
};

const anonymizeCustomTourCompanyForUser = async (conversations) => {
  const isArray = Array.isArray(conversations);
  const list = isArray ? conversations : (conversations ? [conversations] : []);
  if (list.length === 0) return conversations;

  const requestIds = [
    ...new Set(
      list
        .filter((c) => c?.contextType === 'CUSTOM_TOUR' && c.contextCustomTourRequestId && c.company)
        .map((c) => c.contextCustomTourRequestId)
    ),
  ];

  if (requestIds.length === 0) return conversations;

  const requests = await prisma.customTourRequest.findMany({
    where: { id: { in: requestIds } },
    select: {
      id: true,
      status: true,
      bids: {
        select: { id: true, companyId: true },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  const requestMap = new Map(requests.map((r) => [r.id, r]));

  const anonymized = list.map((conv) => {
    if (!conv || conv.contextType !== 'CUSTOM_TOUR' || !conv.contextCustomTourRequestId || !conv.company) {
      return conv;
    }
    const req = requestMap.get(conv.contextCustomTourRequestId);
    if (!req || req.status === 'PAID_CONFIRMED') {
      return conv;
    }
    const idx = req.bids.findIndex((b) => b.companyId === conv.companyId);
    const labelIndex = idx >= 0 ? idx + 1 : 1;
    return {
      ...conv,
      company: {
        ...conv.company,
        name: `Tərəfdaş Agentlik #${labelIndex}`,
        logoUrl: null,
      },
    };
  });

  return isArray ? anonymized : anonymized[0];
};

class ChatService {
  /**
   * Start or retrieve an active conversation between user and company with context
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
  }) {
    let resolvedUserId = userId;
    let resolvedCompanyId = companyId;
    let resolvedRequestId = contextCustomTourRequestId || null;
    let customRequest = null;
    let customBid = null;

    if (contextType === 'CUSTOM_TOUR') {
      if (contextCustomTourBidId) {
        customBid = await prisma.customTourBid.findUnique({
          where: { id: contextCustomTourBidId },
        });
        if (!resolvedRequestId && customBid) {
          resolvedRequestId = customBid.requestId;
        }
        if (!resolvedCompanyId && customBid) {
          resolvedCompanyId = customBid.companyId;
        }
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
      }
    }

    if (!resolvedUserId || !resolvedCompanyId) {
      throw ApiError.badRequest('userId və companyId tələb olunur.');
    }

    const findWhere =
      contextType === 'CUSTOM_TOUR' && resolvedRequestId
        ? {
            userId: resolvedUserId,
            companyId: resolvedCompanyId,
            contextType: 'CUSTOM_TOUR',
            contextCustomTourRequestId: resolvedRequestId,
            status: 'ACTIVE',
          }
        : {
            userId: resolvedUserId,
            companyId: resolvedCompanyId,
            contextType,
            contextTourId: contextTourId || null,
            contextHotelId: contextHotelId || null,
            contextBookingId: contextBookingId || null,
            contextCustomTourRequestId: resolvedRequestId || null,
            contextCustomTourBidId: contextCustomTourBidId || null,
            status: 'ACTIVE',
          };

    let conversation = await prisma.conversation.findFirst({
      where: findWhere,
      include: {
        company: { select: { id: true, name: true, logoUrl: true, rating: true } },
        user: { select: { id: true, name: true, email: true, phoneNumber: true } },
      },
    });

    const shouldAnonymizeForCustomer =
      callerRole !== ROLES.VENDOR && callerRole !== ROLES.SUPERADMIN;

    if (conversation) {
      const updateData = {};
      if (conversation.deletedByUserAt) updateData.deletedByUserAt = null;
      if (conversation.deletedByVendorAt) updateData.deletedByVendorAt = null;
      if (
        contextType === 'CUSTOM_TOUR' &&
        contextCustomTourBidId &&
        !conversation.contextCustomTourBidId
      ) {
        updateData.contextCustomTourBidId = contextCustomTourBidId;
        updateData.pinnedMeta = buildCustomTourPinnedMeta(customRequest, customBid);
      }

      if (Object.keys(updateData).length > 0) {
        conversation = await prisma.conversation.update({
          where: { id: conversation.id },
          data: updateData,
          include: {
            company: { select: { id: true, name: true, logoUrl: true, rating: true } },
            user: { select: { id: true, name: true, email: true, phoneNumber: true } },
          },
        });
      }

      const result = shouldAnonymizeForCustomer
        ? await anonymizeCustomTourCompanyForUser(conversation)
        : conversation;
      return maskConversationUserPii(result);
    }

    let pinnedMeta = null;

    if (contextType === 'CUSTOM_TOUR' && customRequest) {
      pinnedMeta = buildCustomTourPinnedMeta(customRequest, customBid);
    } else if (contextTourId) {
      const tour = await prisma.tour.findUnique({
        where: { id: contextTourId },
        select: { id: true, title: true, price: true, startDate: true, images: true },
      });
      if (tour) {
        let tourImages = [];
        try {
          tourImages = typeof tour.images === 'string' ? JSON.parse(tour.images) : (tour.images || []);
        } catch {
          tourImages = [];
        }
        const img = Array.isArray(tourImages) && tourImages.length > 0 ? tourImages[0] : null;
        pinnedMeta = JSON.stringify({
          type: 'TOUR',
          id: tour.id,
          title: tour.title,
          price: Number(tour.price),
          date: tour.startDate,
          image: img,
          imageUrl: img,
          link: `/tours/${tour.id}`,
        });
      }
    } else if (contextHotelId) {
      const hotel = await prisma.hotel.findUnique({
        where: { id: contextHotelId },
        select: { id: true, name: true, city: true, starRating: true, images: true },
      });
      if (hotel) {
        let hotelImages = [];
        try {
          hotelImages = typeof hotel.images === 'string' ? JSON.parse(hotel.images) : (hotel.images || []);
        } catch {
          hotelImages = [];
        }
        const img = Array.isArray(hotelImages) && hotelImages.length > 0 ? hotelImages[0] : null;
        pinnedMeta = JSON.stringify({
          type: 'HOTEL',
          id: hotel.id,
          title: hotel.name,
          city: hotel.city,
          stars: hotel.starRating,
          image: img,
          imageUrl: img,
          link: `/hotels/${hotel.id}`,
        });
      }
    } else if (contextBookingId) {
      const booking = await prisma.booking.findUnique({
        where: { id: contextBookingId },
        select: { id: true, totalAmount: true, status: true, tour: { select: { title: true } } },
      });
      if (booking) {
        pinnedMeta = JSON.stringify({
          type: 'BOOKING',
          id: booking.id,
          bookingNumber: booking.id,
          title: booking.tour?.title || 'Tur Sifarişi',
          amount: Number(booking.totalAmount),
          status: booking.status,
          link: `/bookings/${booking.id}`,
        });
      }
    }

    const conversationId = await generateUniqueId('C', 'conversation');

    conversation = await prisma.conversation.create({
      data: {
        id: conversationId,
        userId: resolvedUserId,
        companyId: resolvedCompanyId,
        contextType,
        contextTourId: contextTourId || null,
        contextHotelId: contextHotelId || null,
        contextBookingId: contextBookingId || null,
        contextCustomTourRequestId: resolvedRequestId || null,
        contextCustomTourBidId: contextCustomTourBidId || null,
        pinnedMeta,
        status: 'ACTIVE',
      },
      include: {
        company: { select: { id: true, name: true, logoUrl: true, rating: true } },
        user: { select: { id: true, name: true, email: true, phoneNumber: true } },
      },
    });

    const result = shouldAnonymizeForCustomer
      ? await anonymizeCustomTourCompanyForUser(conversation)
      : conversation;
    return maskConversationUserPii(result);
  }

  /**
   * Get all conversations for a customer
   */
  async getUserConversations(userId) {
    const conversations = await prisma.conversation.findMany({
      where: { userId, deletedByUserAt: null },
      include: {
        company: { select: { id: true, name: true, logoUrl: true, rating: true } },
      },
      orderBy: { lastMessageAt: 'desc' },
    });

    return anonymizeCustomTourCompanyForUser(conversations);
  }

  /**
   * Get all conversations for a vendor company
   */
  async getVendorConversations(companyId) {
    const conversations = await prisma.conversation.findMany({
      where: { companyId, deletedByVendorAt: null },
      include: {
        user: { select: { id: true, name: true, email: true, phoneNumber: true, loyaltyPoints: true } },
      },
      orderBy: { lastMessageAt: 'desc' },
    });

    return conversations.map(maskConversationUserPii);
  }

  /**
   * Get message history for a conversation (strict participant check + per-side clear filter)
   */
  async getMessages(conversationId, userId, companyId, callerRole) {
    const currentUser =
      typeof userId === 'object' && userId !== null
        ? userId
        : { id: userId, companyId, role: callerRole };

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

    assertConversationParticipant(conversation, currentUser);

    const where = { conversationId };
    if (currentUser.role !== ROLES.SUPERADMIN) {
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
   * Send a chat message (strict participant check + valid WhatsApp text alert)
   */
  async sendMessage({
    conversationId,
    currentUser,
    senderId,
    senderRole = 'USER',
    content,
    attachments = null,
  }) {
    const trimmedContent = typeof content === 'string' ? content.trim() : '';
    if (!trimmedContent && (!attachments || attachments.length === 0)) {
      throw ApiError.badRequest('Mesaj mətni və ya qoşma fayl tələb olunur.');
    }

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        user: { select: { id: true, name: true, email: true, phoneNumber: true } },
        company: { select: { id: true, name: true } },
      },
    });

    if (!conversation) {
      throw ApiError.notFound('Çat otağı tapılmadı.');
    }

    assertConversationParticipant(conversation, currentUser);

    const messageId = await generateUniqueId('CM', 'chatMessage');

    const message = await prisma.chatMessage.create({
      data: {
        id: messageId,
        conversationId,
        senderId,
        senderRole,
        content: trimmedContent,
        attachments: attachments ? JSON.stringify(attachments) : null,
        isRead: false,
      },
    });

    const isSenderUser = senderRole === 'USER';
    const updatedConv = await prisma.conversation.update({
      where: { id: conversationId },
      data: {
        lastMessageText: trimmedContent || '[Fayl əlavə edildi]',
        lastMessageAt: new Date(),
        deletedByUserAt: null,
        deletedByVendorAt: null,
        unreadCountVendor: isSenderUser ? { increment: 1 } : undefined,
        unreadCountUser: !isSenderUser ? { increment: 1 } : undefined,
      },
    });

    // Offline notification fallback via WhatsApp (with valid formal text & env.FRONTEND_WEB_URL)
    // CUSTOM_TOUR söhbətlərində müştəri əlaqə məlumatı və xarici WhatsApp bildirişi gizli saxlanılır
    if (!isSenderUser && conversation.contextType !== 'CUSTOM_TOUR' && conversation.user?.phoneNumber) {
      const recipientPhone = conversation.user.phoneNumber;
      const preview = trimmedContent.length > 80 ? `${trimmedContent.slice(0, 80)}...` : (trimmedContent || 'Yeni fayl əlavəsi');
      const chatUrl = `${env.FRONTEND_WEB_URL.replace(/\/+$/, '')}/chat/${conversationId}`;
      const senderName = conversation.company?.name || 'Tur Agentliyi';

      const alertText = [
        `Hörmətli müştəri, ${senderName} tərəfindən yeni mesajınız var.`,
        `Mesaj: "${preview}"`,
        `Cavab vermək üçün keçid: ${chatUrl}`,
        'TOURSALES Müştəri Dəstəyi',
      ].join('\n');

      whatsappProvider
        .sendMessage({
          to: recipientPhone,
          text: alertText,
          templateName: 'chat_new_message_alert',
          bookingId: conversation.contextBookingId || null,
          metadata: { conversationId, companyId: conversation.companyId },
        })
        .catch((err) => console.warn('[WhatsApp Chat Alert] Offline warning:', err.message));
    }

    try {
      notificationsService.broadcastChatMessage(conversationId, message, {
        userId: updatedConv.userId,
        companyId: updatedConv.companyId,
        unreadCountUser: updatedConv.unreadCountUser,
        unreadCountVendor: updatedConv.unreadCountVendor,
      });
    } catch (e) {
      console.warn('Chat message broadcast warning:', e.message);
    }

    return message;
  }

  /**
   * Mark conversation messages as read (strict participant check)
   */
  async markAsRead(conversationId, readerRole, currentUser) {
    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { id: true, userId: true, companyId: true },
    });

    if (!conversation) {
      throw ApiError.notFound('Çat otağı tapılmadı.');
    }

    assertConversationParticipant(conversation, currentUser);

    const isUser = readerRole === 'USER';

    await prisma.conversation.update({
      where: { id: conversationId },
      data: {
        unreadCountUser: isUser ? 0 : undefined,
        unreadCountVendor: !isUser ? 0 : undefined,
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
   * Canned Responses (Templates for quick vendor replies)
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
   * Müştərinin CRM profilini və bu şirkətlə keçmiş rezervasiyalarını gətirir
   */
  async getCustomerCrmProfile(companyId, userId) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        phoneNumber: true,
        loyaltyPoints: true,
        status: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw ApiError.notFound('İstifadəçi tapılmadı.');
    }

    const bookings = await prisma.booking.findMany({
      where: {
        companyId,
        deletedAt: null,
        OR: [
          { contactEmail: user.email },
          ...(user.phoneNumber ? [{ contactNumber: user.phoneNumber }] : []),
        ],
      },
      select: {
        id: true,
        passengerName: true,
        passengerSurname: true,
        totalAmount: true,
        status: true,
        paymentStatus: true,
        bookingDate: true,
        seats: true,
        tour: {
          select: {
            id: true,
            title: true,
            startDate: true,
          },
        },
      },
      orderBy: { bookingDate: 'desc' },
      take: 5,
    });

    const totalSpent = Number(
      bookings.reduce((sum, b) => sum + Number(b.totalAmount || 0), 0).toFixed(2)
    );

    return {
      user,
      totalBookingsCount: bookings.length,
      totalSpent,
      recentBookings: bookings,
    };
  }

  /**
   * Müştərinin CRM profilini söhbət ID-si üzrə gətirir (strict participant & tenant check)
   */
  async getCustomerCrmProfileByConversation(conversationId, currentUser) {
    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { userId: true, companyId: true, contextType: true },
    });

    if (!conversation) {
      throw ApiError.notFound('Söhbət tapılmadı.');
    }

    if (
      currentUser.role !== ROLES.SUPERADMIN &&
      (!currentUser.companyId || conversation.companyId !== currentUser.companyId)
    ) {
      throw ApiError.forbidden('Bu müştəri məlumatlarını görmək hüququnuz yoxdur.');
    }

    const profile = await this.getCustomerCrmProfile(conversation.companyId, conversation.userId);
    if (conversation.contextType === 'CUSTOM_TOUR' && profile?.user) {
      return {
        ...profile,
        user: {
          ...profile.user,
          email: null,
          phoneNumber: null,
        },
      };
    }
    return profile;
  }

  /**
   * Söhbətin statusunu yeniləyir (ACTIVE, ARCHIVED, BLOCKED)
   */
  async updateConversationStatus(conversationId, currentUser, status) {
    const allowedStatuses = ['ACTIVE', 'ARCHIVED', 'BLOCKED', 'RESOLVED'];
    if (!status || !allowedStatuses.includes(String(status).toUpperCase())) {
      throw ApiError.badRequest('Keçərsiz söhbət statusu.');
    }

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
    });

    if (!conversation) {
      throw ApiError.notFound('Söhbət tapılmadı.');
    }

    if (
      currentUser.role !== ROLES.SUPERADMIN &&
      (!currentUser.companyId || conversation.companyId !== currentUser.companyId)
    ) {
      throw ApiError.forbidden('Bu söhbəti dəyişmək hüququnuz yoxdur.');
    }

    return prisma.conversation.update({
      where: { id: conversationId },
      data: { status: String(status).toUpperCase() },
    });
  }

  /**
   * Per-side soft-delete & clear history for a conversation (never deletes DB rows)
   */
  async deleteConversation(conversationId, userId, companyId, callerRole) {
    const currentUser = { id: userId, companyId, role: callerRole };
    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { id: true, userId: true, companyId: true },
    });

    if (!conversation) {
      throw ApiError.notFound('Çat otağı tapılmadı.');
    }

    assertConversationParticipant(conversation, currentUser);

    const now = new Date();
    const isVendor = callerRole === ROLES.VENDOR;

    await prisma.conversation.update({
      where: { id: conversationId },
      data: isVendor
        ? {
            deletedByVendorAt: now,
            clearedByVendorAt: now,
            unreadCountVendor: 0,
          }
        : {
            deletedByUserAt: now,
            clearedByUserAt: now,
            unreadCountUser: 0,
          },
    });

    return { success: true };
  }
}

export const chatService = new ChatService();
export default chatService;
