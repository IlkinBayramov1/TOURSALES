import prisma from '../../config/db.js';
import ApiError from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import notificationsService from '../notifications/notifications.service.js';

const computeRefundPolicy = (startDate, totalPaid) => {
  const departure = new Date(startDate).getTime();
  const now = Date.now();
  const hoursLeft = (departure - now) / (1000 * 3600);
  const daysLeft = Math.ceil(hoursLeft / 24);
  const safePaid = Number(totalPaid || 0);

  let refundPercent = 30;
  let policyTier = 'LAST_MINUTE_REFUND';
  let policyExplanation =
    'Səfərə 24 saatdan az vaxt qaldığı üçün vahid ləğv siyasətinə əsasən 70% cərimə tutulur, 30% geri qaytarılma tətbiq olunur.';

  if (hoursLeft >= 72) {
    refundPercent = 100;
    policyTier = 'FULL_REFUND';
    policyExplanation =
      'Səfərə 72 saat və daha çox vaxt qaldığı üçün vahid ləğv siyasətinə əsasən 100% tam geri qaytarılma tətbiq olunur.';
  } else if (hoursLeft >= 24) {
    refundPercent = 70;
    policyTier = 'PARTIAL_REFUND';
    policyExplanation =
      'Səfərə 24-72 saat qaldığı üçün vahid ləğv siyasətinə əsasən 30% cərimə tutulur, 70% geri qaytarılma tətbiq olunur.';
  }

  const recommendedAmount = Math.round(safePaid * (refundPercent / 100) * 100) / 100;

  return {
    hoursLeft: Math.max(0, Math.round(hoursLeft)),
    daysLeft,
    refundPercent,
    totalPaid: safePaid,
    recommendedAmount,
    policyExplanation,
    policyTier,
  };
};

const isStaffUser = (user) =>
  user?.role === ROLES.SUPERADMIN || (user?.role === ROLES.VENDOR && Boolean(user?.companyId));

const assertTicketParticipant = (ticket, currentUser) => {
  if (!currentUser) {
    throw ApiError.unauthorized('Autentifikasiya tələb olunur.');
  }
  if (currentUser.role === ROLES.SUPERADMIN) return true;
  if (currentUser.role === ROLES.VENDOR) {
    if (currentUser.companyId && ticket.companyId === currentUser.companyId) return true;
    throw ApiError.forbidden('Bu dəstək bileti sizin şirkətə aid deyil.');
  }
  if (ticket.userId === currentUser.id) return true;
  throw ApiError.forbidden('Bu dəstək biletinə giriş icazəniz yoxdur.');
};

class TicketsService {
  /**
   * Create a new support ticket
   */
  async createTicket(
    userId,
    {
      companyId = null,
      bookingId = null,
      tourId = null,
      category = 'GENERAL_SUPPORT',
      priority = 'MEDIUM',
      subject,
      description,
      requestedRefund = null,
      attachments = null,
      senderRole = 'USER',
    }
  ) {
    if (!subject || !String(subject).trim() || !description || !String(description).trim()) {
      throw ApiError.badRequest('Mövzu və müraciət mətni tələb olunur.');
    }

    const id = await generateUniqueId('TCK', 'supportTicket');
    const ticketNumber = id;

    let recommendedRefund = null;
    let targetCompanyId = companyId;

    if (bookingId) {
      const tourBooking = await prisma.booking.findUnique({
        where: { id: bookingId },
        include: { tour: true },
      });

      if (tourBooking) {
        targetCompanyId = targetCompanyId || tourBooking.companyId;

        if (category === 'REFUND_REQUEST' && tourBooking.tour?.startDate) {
          const totalPaid = Number(tourBooking.paidAmount || tourBooking.totalAmount || 0);
          recommendedRefund = computeRefundPolicy(tourBooking.tour.startDate, totalPaid).recommendedAmount;
        }
      } else {
        const hotelBooking = await prisma.hotelBooking.findUnique({
          where: { id: bookingId },
        });
        if (hotelBooking) {
          targetCompanyId = targetCompanyId || hotelBooking.companyId;
          if (category === 'REFUND_REQUEST' && hotelBooking.checkInDate) {
            const totalPaid = Number(hotelBooking.paidAmount || hotelBooking.totalAmount || 0);
            recommendedRefund = computeRefundPolicy(hotelBooking.checkInDate, totalPaid).recommendedAmount;
          }
        }
      }
    }

    if (tourId && !targetCompanyId) {
      const tour = await prisma.tour.findUnique({
        where: { id: tourId },
        select: { companyId: true },
      });
      if (tour?.companyId) {
        targetCompanyId = tour.companyId;
      }
    }

    const attachmentsJson = attachments
      ? typeof attachments === 'string'
        ? attachments
        : JSON.stringify(attachments)
      : null;

    const ticket = await prisma.supportTicket.create({
      data: {
        id,
        ticketNumber,
        userId,
        companyId: targetCompanyId,
        bookingId: bookingId || null,
        category,
        priority,
        status: 'OPEN',
        subject: String(subject).trim(),
        description: String(description).trim(),
        requestedRefund:
          requestedRefund !== null && requestedRefund !== undefined && requestedRefund !== ''
            ? Number(requestedRefund)
            : recommendedRefund,
        attachments: attachmentsJson,
      },
      include: {
        company: { select: { id: true, name: true } },
        user: { select: { id: true, name: true, email: true, phoneNumber: true } },
      },
    });

    const messageId = await generateUniqueId('TM', 'ticketMessage');
    await prisma.ticketMessage.create({
      data: {
        id: messageId,
        ticketId: ticket.id,
        senderId: userId,
        senderRole: senderRole || 'USER',
        message: String(description).trim(),
        attachments: attachmentsJson,
        isInternalNote: false,
      },
    });

    try {
      notificationsService.broadcastTicketCreated(ticket);
    } catch (e) {
      console.warn('Ticket created broadcast warning:', e.message);
    }

    return ticket;
  }

  /**
   * Get tickets for customer (strips internalNotes)
   */
  async getMyTickets(userId, filters = {}) {
    const where = { userId };
    if (filters.status && filters.status !== 'ALL') where.status = filters.status;
    if (filters.category && filters.category !== 'ALL') where.category = filters.category;
    if (filters.priority && filters.priority !== 'ALL') where.priority = filters.priority;

    const tickets = await prisma.supportTicket.findMany({
      where,
      include: {
        company: { select: { id: true, name: true } },
        _count: { select: { messages: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return tickets.map(({ internalNotes, _count, ...t }) => ({
      ...t,
      messagesCount: _count?.messages || 0,
      escalatedToAdmin: t.status === 'ESCALATED_TO_ADMIN',
      requestedRefund: t.requestedRefund !== null && t.requestedRefund !== undefined ? Number(t.requestedRefund) : null,
      approvedRefund: t.approvedRefund !== null && t.approvedRefund !== undefined ? Number(t.approvedRefund) : null,
    }));
  }

  /**
   * Get tickets for vendor company with advanced filtering, search, and KPI aggregation
   */
  async getVendorTickets(companyId, filters = {}) {
    if (!companyId) {
      return {
        tickets: [],
        stats: { total: 0, open: 0, waiting: 0, critical: 0, resolved: 0, escalated: 0, closed: 0 },
      };
    }

    const where = { companyId };
    if (filters.status && filters.status !== 'ALL') where.status = filters.status;
    if (filters.priority && filters.priority !== 'ALL') where.priority = filters.priority;
    if (filters.category && filters.category !== 'ALL') where.category = filters.category;
    if (filters.escalatedOnly === true || filters.escalatedOnly === 'true') {
      where.status = 'ESCALATED_TO_ADMIN';
    }

    if (filters.search && String(filters.search).trim()) {
      const q = String(filters.search).trim();
      where.OR = [
        { ticketNumber: { contains: q } },
        { subject: { contains: q } },
        { description: { contains: q } },
        { user: { name: { contains: q } } },
        { user: { email: { contains: q } } },
        { user: { phoneNumber: { contains: q } } },
      ];
    }

    const [rawTickets, allVendorTickets] = await Promise.all([
      prisma.supportTicket.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, email: true, phoneNumber: true } },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.supportTicket.findMany({
        where: { companyId },
        select: { id: true, status: true, priority: true },
      }),
    ]);

    const stats = {
      total: allVendorTickets.length,
      open: allVendorTickets.filter((t) => t.status === 'OPEN' || t.status === 'IN_PROGRESS').length,
      waiting: allVendorTickets.filter((t) => t.status === 'WAITING_CUSTOMER').length,
      critical: allVendorTickets.filter((t) => t.priority === 'URGENT' || t.priority === 'HIGH' || t.priority === 'CRITICAL').length,
      resolved: allVendorTickets.filter((t) => t.status === 'RESOLVED').length,
      escalated: allVendorTickets.filter((t) => t.status === 'ESCALATED_TO_ADMIN').length,
      closed: allVendorTickets.filter((t) => t.status === 'CLOSED').length,
    };

    const bookingIds = [...new Set(rawTickets.map((t) => t.bookingId).filter(Boolean))];
    const bookingsMap = new Map();

    if (bookingIds.length > 0) {
      const bookings = await prisma.booking.findMany({
        where: { id: { in: bookingIds } },
        include: { tour: { select: { id: true, title: true, startDate: true, destinationCountry: true, type: true } } },
      });
      bookings.forEach((b) => bookingsMap.set(b.id, b));
    }

    const tickets = rawTickets.map((ticket) => {
      const booking = ticket.bookingId ? bookingsMap.get(ticket.bookingId) : null;
      let bookingInfo = null;
      if (booking) {
        bookingInfo = {
          id: booking.id,
          tourTitle: booking.tour?.title || 'Tur',
          tourStartDate: booking.tour?.startDate || null,
          seats: booking.seats,
          totalAmount: Number(booking.totalAmount),
          paidAmount: Number(booking.paidAmount),
          status: booking.status,
          paymentStatus: booking.paymentStatus,
        };
      }

      return {
        ...ticket,
        escalatedToAdmin: ticket.status === 'ESCALATED_TO_ADMIN',
        requestedRefund: ticket.requestedRefund !== null && ticket.requestedRefund !== undefined ? Number(ticket.requestedRefund) : null,
        approvedRefund: ticket.approvedRefund !== null && ticket.approvedRefund !== undefined ? Number(ticket.approvedRefund) : null,
        booking: bookingInfo,
      };
    });

    return { tickets, stats };
  }

  /**
   * Get all tickets for SuperAdmin (supports escalatedOnly=true filter)
   */
  async getAllTicketsAdmin(filters = {}) {
    const where = {};
    if (filters.escalatedOnly === true || filters.escalatedOnly === 'true') {
      where.status = 'ESCALATED_TO_ADMIN';
    } else if (filters.status && filters.status !== 'ALL') {
      where.status = filters.status;
    }
    if (filters.category && filters.category !== 'ALL') where.category = filters.category;
    if (filters.priority && filters.priority !== 'ALL') where.priority = filters.priority;
    if (filters.search && String(filters.search).trim()) {
      const q = String(filters.search).trim();
      where.OR = [
        { ticketNumber: { contains: q } },
        { subject: { contains: q } },
        { description: { contains: q } },
        { user: { name: { contains: q } } },
      ];
    }

    const tickets = await prisma.supportTicket.findMany({
      where,
      include: {
        company: { select: { id: true, name: true } },
        user: { select: { id: true, name: true, email: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return tickets.map((t) => ({
      ...t,
      escalatedToAdmin: t.status === 'ESCALATED_TO_ADMIN',
      requestedRefund: t.requestedRefund !== null && t.requestedRefund !== undefined ? Number(t.requestedRefund) : null,
      approvedRefund: t.approvedRefund !== null && t.approvedRefund !== undefined ? Number(t.approvedRefund) : null,
    }));
  }

  /**
   * Get ticket details with strict ownership check, fixed hotel booking relation, unified refund schedule
   */
  async getTicketDetails(ticketId, currentUser) {
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: {
        company: { select: { id: true, name: true, phoneNumber: true, email: true } },
        user: { select: { id: true, name: true, email: true, phoneNumber: true } },
        messages: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!ticket) {
      throw ApiError.notFound('Dəstək bileti tapılmadı.');
    }

    assertTicketParticipant(ticket, currentUser);

    const viewerIsStaff = isStaffUser(currentUser);
    let visibleMessages = ticket.messages;
    if (!viewerIsStaff) {
      visibleMessages = ticket.messages.filter((m) => !m.isInternalNote);
    }

    const formattedMessages = visibleMessages.map((m) => {
      let senderName = 'İstifadəçi';
      let roleLabel = 'Müştəri';

      if (m.senderRole === 'VENDOR') {
        senderName = ticket.company?.name || 'Tur Şirkəti (Vendor)';
        roleLabel = 'Tur Şirkəti';
      } else if (m.senderRole === 'ADMIN') {
        senderName = 'Platforma Administrasiyası (SuperAdmin)';
        roleLabel = 'SuperAdmin';
      } else if (m.senderRole === 'USER') {
        senderName = ticket.user?.name || 'Müştəri';
        roleLabel = 'Müştəri';
      }

      let parsedAttachments = [];
      if (m.attachments) {
        try {
          parsedAttachments = typeof m.attachments === 'string' ? JSON.parse(m.attachments) : m.attachments;
        } catch {
          parsedAttachments = [];
        }
      }

      return {
        ...m,
        sender: {
          id: m.senderId,
          name: senderName,
          role: m.senderRole,
          roleLabel,
        },
        attachmentsList: Array.isArray(parsedAttachments) ? parsedAttachments : [],
      };
    });

    let bookingDetails = null;
    let cancellationPolicyAnalysis = null;

    if (ticket.bookingId) {
      const tourBooking = await prisma.booking.findUnique({
        where: { id: ticket.bookingId },
        include: {
          tour: {
            select: {
              id: true,
              title: true,
              startDate: true,
              destinationCountry: true,
              price: true,
              images: true,
            },
          },
        },
      });

      if (tourBooking) {
        bookingDetails = {
          id: tourBooking.id,
          type: 'TOUR',
          title: tourBooking.tour?.title || 'Tur Rezervasiyası',
          destination: tourBooking.tour?.destinationCountry || null,
          startDate: tourBooking.tour?.startDate || null,
          seats: tourBooking.seats,
          passengerName: `${tourBooking.passengerName} ${tourBooking.passengerSurname}`.trim(),
          contactNumber: tourBooking.contactNumber,
          contactEmail: tourBooking.contactEmail,
          totalAmount: Number(tourBooking.totalAmount),
          paidAmount: Number(tourBooking.paidAmount),
          remainingAmount: Number(tourBooking.remainingAmount),
          status: tourBooking.status,
          paymentStatus: tourBooking.paymentStatus,
          paymentType: tourBooking.paymentType,
        };

        if (tourBooking.tour?.startDate) {
          const totalPaid = Number(tourBooking.paidAmount || tourBooking.totalAmount || 0);
          cancellationPolicyAnalysis = computeRefundPolicy(tourBooking.tour.startDate, totalPaid);
        }
      } else {
        // Otel rezervasiyası (düzgün Prisma relation: roomType & primaryGuestName/primaryGuestPhone)
        const hotelBooking = await prisma.hotelBooking.findUnique({
          where: { id: ticket.bookingId },
          include: {
            hotel: { select: { id: true, name: true, city: true } },
            roomType: { select: { id: true, name: true, bedType: true, mealPlan: true } },
          },
        });

        if (hotelBooking) {
          bookingDetails = {
            id: hotelBooking.id,
            type: 'HOTEL',
            title: `${hotelBooking.hotel?.name || 'Otel'} - ${hotelBooking.roomType?.name || 'Otaq'}`,
            destination: hotelBooking.hotel?.city || null,
            startDate: hotelBooking.checkInDate || null,
            endDate: hotelBooking.checkOutDate || null,
            guestName: hotelBooking.primaryGuestName,
            contactNumber: hotelBooking.primaryGuestPhone,
            contactEmail: hotelBooking.primaryGuestEmail || null,
            totalAmount: Number(hotelBooking.totalAmount),
            paidAmount: Number(hotelBooking.paidAmount || hotelBooking.totalAmount),
            status: hotelBooking.status,
            paymentStatus: hotelBooking.paymentStatus,
          };

          if (hotelBooking.checkInDate) {
            const totalPaid = Number(hotelBooking.paidAmount || hotelBooking.totalAmount || 0);
            cancellationPolicyAnalysis = computeRefundPolicy(hotelBooking.checkInDate, totalPaid);
          }
        }
      }
    }

    let parsedAttachments = [];
    if (ticket.attachments) {
      try {
        parsedAttachments = typeof ticket.attachments === 'string' ? JSON.parse(ticket.attachments) : ticket.attachments;
      } catch {
        parsedAttachments = [];
      }
    }

    const response = {
      ...ticket,
      messages: formattedMessages,
      escalatedToAdmin: ticket.status === 'ESCALATED_TO_ADMIN',
      requestedRefund: ticket.requestedRefund !== null && ticket.requestedRefund !== undefined ? Number(ticket.requestedRefund) : null,
      approvedRefund: ticket.approvedRefund !== null && ticket.approvedRefund !== undefined ? Number(ticket.approvedRefund) : null,
      attachmentsList: Array.isArray(parsedAttachments) ? parsedAttachments : [],
      booking: bookingDetails,
      cancellationPolicyAnalysis,
    };

    if (!viewerIsStaff) {
      delete response.internalNotes;
    }

    return response;
  }

  /**
   * Reply to a ticket thread (ownership verified, senderRole strictly derived)
   */
  async replyTicket(
    ticketId,
    currentUser,
    { senderId, senderRole = 'USER', message, isInternalNote = false, attachments = null }
  ) {
    if (!message || !String(message).trim()) {
      throw ApiError.badRequest('Cavab mətni daxil edilməlidir.');
    }

    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
    });

    if (!ticket) {
      throw ApiError.notFound('Bilet tapılmadı.');
    }

    assertTicketParticipant(ticket, currentUser);

    const safeInternalNote = (senderRole === 'ADMIN' || senderRole === 'VENDOR') && Boolean(isInternalNote);
    const messageId = await generateUniqueId('TM', 'ticketMessage');
    const attachmentsJson = attachments
      ? typeof attachments === 'string'
        ? attachments
        : JSON.stringify(attachments)
      : null;

    const ticketMessage = await prisma.ticketMessage.create({
      data: {
        id: messageId,
        ticketId,
        senderId,
        senderRole,
        message: String(message).trim(),
        attachments: attachmentsJson,
        isInternalNote: safeInternalNote,
      },
    });

    let nextStatus = ticket.status;
    if (!safeInternalNote) {
      if (senderRole === 'VENDOR' || senderRole === 'ADMIN') {
        nextStatus = 'WAITING_CUSTOMER';
      } else if (senderRole === 'USER' && ticket.status === 'WAITING_CUSTOMER') {
        nextStatus = 'IN_PROGRESS';
      }
    }

    const updatedTicket = await prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        status: nextStatus,
        updatedAt: new Date(),
      },
    });

    try {
      notificationsService.broadcastTicketReply(ticketId, ticketMessage, updatedTicket);
    } catch (e) {
      console.warn('Ticket reply broadcast warning:', e.message);
    }

    return ticketMessage;
  }

  /**
   * Update status, priority or resolution of a ticket (ownership & role verified)
   */
  async updateTicketStatus(
    ticketId,
    currentUser,
    { status, priority, resolutionReason, approvedRefund, internalNotes }
  ) {
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
    });

    if (!ticket) {
      throw ApiError.notFound('Dəstək bileti tapılmadı.');
    }

    assertTicketParticipant(ticket, currentUser);

    const staff = isStaffUser(currentUser);
    if (!staff) {
      // Müştəri yalnız öz biletini CLOSED edə bilər; refund/internalNotes/priority dəyişə bilməz
      if (
        priority !== undefined ||
        approvedRefund !== undefined ||
        internalNotes !== undefined ||
        resolutionReason !== undefined ||
        (status && status !== 'CLOSED')
      ) {
        throw ApiError.forbidden('Bilet qərarını, geri ödənişi və daxili qeydləri yalnız agentlik və ya administrasiya yeniləyə bilər.');
      }
    }

    const data = {};
    if (status) data.status = status;
    if (staff) {
      if (priority) data.priority = priority;
      if (resolutionReason !== undefined) data.resolutionReason = resolutionReason;
      if (approvedRefund !== undefined) {
        data.approvedRefund = approvedRefund !== null && approvedRefund !== '' ? Number(approvedRefund) : null;
      }
      if (internalNotes !== undefined) data.internalNotes = internalNotes;
      if (currentUser.role === ROLES.SUPERADMIN) {
        data.assignedAdminId = currentUser.id;
      }
    }

    if (status === 'RESOLVED') {
      data.resolvedAt = new Date();
    } else if (status === 'CLOSED') {
      data.closedAt = new Date();
    }

    await prisma.supportTicket.update({
      where: { id: ticketId },
      data,
    });

    const full = await this.getTicketDetails(ticketId, currentUser);
    try {
      notificationsService.broadcastTicketStatusChange(ticketId, full);
    } catch (e) {
      console.warn('Ticket status broadcast warning:', e.message);
    }

    return full;
  }

  /**
   * Escalate dispute to SuperAdmin (participant ownership verified)
   */
  async escalateToAdmin(ticketId, currentUser, reason) {
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
    });

    if (!ticket) {
      throw ApiError.notFound('Dəstək bileti tapılmadı.');
    }

    assertTicketParticipant(ticket, currentUser);

    await prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        status: 'ESCALATED_TO_ADMIN',
        priority: 'URGENT',
        internalNotes: reason ? `[Eskalasiya Səbəbi]: ${String(reason).trim()}` : ticket.internalNotes,
      },
    });

    const messageId = await generateUniqueId('TM', 'ticketMessage');
    await prisma.ticketMessage.create({
      data: {
        id: messageId,
        ticketId,
        senderId: 'SYSTEM',
        senderRole: 'ADMIN',
        message: `[ARBITRAJ]: Bu bilet platforma SuperAdmin heyətinə yönləndirildi. Əsaslandırma: ${
          reason ? String(reason).trim() : 'Müştəri və tərəfdaş arasında razılaşma əldə edilmədi.'
        }`,
        isInternalNote: false,
      },
    });

    const full = await this.getTicketDetails(ticketId, currentUser);
    try {
      notificationsService.broadcastTicketStatusChange(ticketId, full);
    } catch (e) {
      console.warn('Ticket escalation broadcast warning:', e.message);
    }

    return full;
  }
}

export const ticketsService = new TicketsService();
export default ticketsService;
