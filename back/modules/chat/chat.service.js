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
  }) {
    if (!userId || !companyId) {
      throw ApiError.badRequest('userId və companyId tələb olunur.');
    }

    let conversation = await prisma.conversation.findFirst({
      where: {
        userId,
        companyId,
        contextType,
        contextTourId: contextTourId || undefined,
        contextHotelId: contextHotelId || undefined,
        contextBookingId: contextBookingId || undefined,
        status: 'ACTIVE',
      },
      include: {
        company: { select: { id: true, name: true, logoUrl: true, rating: true } },
        user: { select: { id: true, name: true, email: true, phoneNumber: true } },
      },
    });

    if (conversation) {
      return conversation;
    }

    let pinnedMeta = null;

    if (contextTourId) {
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
        userId,
        companyId,
        contextType,
        contextTourId: contextTourId || null,
        contextHotelId: contextHotelId || null,
        contextBookingId: contextBookingId || null,
        pinnedMeta,
        status: 'ACTIVE',
      },
      include: {
        company: { select: { id: true, name: true, logoUrl: true, rating: true } },
        user: { select: { id: true, name: true, email: true, phoneNumber: true } },
      },
    });

    return conversation;
  }

  /**
   * Get all conversations for a customer
   */
  async getUserConversations(userId) {
    return prisma.conversation.findMany({
      where: { userId },
      include: {
        company: { select: { id: true, name: true, logoUrl: true, rating: true } },
      },
      orderBy: { lastMessageAt: 'desc' },
    });
  }

  /**
   * Get all conversations for a vendor company
   */
  async getVendorConversations(companyId) {
    return prisma.conversation.findMany({
      where: { companyId },
      include: {
        user: { select: { id: true, name: true, email: true, phoneNumber: true, loyaltyPoints: true } },
      },
      orderBy: { lastMessageAt: 'desc' },
    });
  }

  /**
   * Get message history for a conversation (strict participant check)
   */
  async getMessages(conversationId, currentUser) {
    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { id: true, userId: true, companyId: true },
    });

    if (!conversation) {
      throw ApiError.notFound('Çat otağı tapılmadı.');
    }

    assertConversationParticipant(conversation, currentUser);

    return prisma.chatMessage.findMany({
      where: { conversationId },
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
    await prisma.conversation.update({
      where: { id: conversationId },
      data: {
        lastMessageText: trimmedContent || '[Fayl əlavə edildi]',
        lastMessageAt: new Date(),
        unreadCountVendor: isSenderUser ? { increment: 1 } : undefined,
        unreadCountUser: !isSenderUser ? { increment: 1 } : undefined,
      },
    });

    // Offline notification fallback via WhatsApp (with valid formal text & env.FRONTEND_WEB_URL)
    if (!isSenderUser && conversation.user?.phoneNumber) {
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
      notificationsService.broadcastChatMessage(conversationId, message);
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
      select: { userId: true, companyId: true },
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

    return this.getCustomerCrmProfile(conversation.companyId, conversation.userId);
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
}

export const chatService = new ChatService();
export default chatService;
