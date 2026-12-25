import prisma from '../../config/db.js';
import ApiError from '../../core/api.error.js';
import { ROLES, isAdminStaffRole } from '../../config/constants.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import notificationsService from '../notifications/notifications.service.js';
import {
  REQUESTER_TYPES,
  TURN_OWNERS,
  TICKET_STATUSES,
  CUSTOMER_DEPARTMENTS,
  AGENCY_DEPARTMENTS,
  SUPPORT_SLA_DEFAULTS,
  normalizeDepartment,
  isClosedTicketStatus,
  deriveTurnOwner,
} from './tickets.constants.js';
import {
  SUMMARY_REF_SELECT,
  assertTicketParticipant,
  computeFirstResponseDueAt,
  computeRefundPolicy,
  computeTicketOverdueMeta,
  getAgencyRole,
  getOrCreateSupportSettings,
  isAccountantFinanceDepartment,
  parseSupportDepartments,
  recordSupportAudit,
  serializeTicket,
} from './tickets.helpers.js';

const mapStatusFilter = (status) => {
  const s = String(status || '').trim().toUpperCase();
  if (!s || s === 'ALL') return null;
  if (s === 'ANSWERED') return { in: ['ANSWERED', 'WAITING_CUSTOMER', 'WAITING_VENDOR'] };
  if (s === 'CLOSED') return { in: ['CLOSED', 'RESOLVED'] };
  if (s === 'OPEN') return { in: ['OPEN'] };
  if (s === 'IN_PROGRESS') return { in: ['IN_PROGRESS', 'ESCALATED_TO_ADMIN'] };
  return s;
};

const mapDepartmentFilter = (dept) => {
  const d = String(dept || '').trim().toUpperCase();
  if (!d || d === 'ALL') return null;
  return {
    OR: [{ department: d }, { category: d }],
  };
};

const computeStatsSummary = (list = [], currentUserId = null) => {
  const s = (t) => String(t.status || '').toUpperCase();
  const now = new Date();
  return {
    total: list.length,
    open: list.filter((t) => s(t) === 'OPEN').length,
    activeOpen: list.filter((t) => !['CLOSED', 'RESOLVED'].includes(s(t))).length,
    unread: list.filter((t) => Boolean(t.unreadByRequester)).length,
    inProgress: list.filter((t) => s(t) === 'IN_PROGRESS' || s(t) === 'ESCALATED_TO_ADMIN').length,
    answered: list.filter((t) => ['ANSWERED', 'WAITING_CUSTOMER', 'WAITING_VENDOR'].includes(s(t))).length,
    customerReply: list.filter((t) => s(t) === 'CUSTOMER_REPLY').length,
    agencyReply: list.filter((t) => s(t) === 'AGENCY_REPLY').length,
    closed: list.filter((t) => ['CLOSED', 'RESOLVED'].includes(s(t))).length,
    escalated: list.filter((t) => s(t) === 'ESCALATED_TO_ADMIN').length,
    critical: list.filter((t) => ['URGENT', 'HIGH', 'CRITICAL'].includes(String(t.priority || '').toUpperCase())).length,
    waiting: list.filter((t) => ['ANSWERED', 'WAITING_CUSTOMER', 'WAITING_VENDOR'].includes(s(t))).length,
    resolved: list.filter((t) => ['CLOSED', 'RESOLVED'].includes(s(t))).length,
    customerCount: list.filter((t) => (t.requesterType || REQUESTER_TYPES.CUSTOMER) === REQUESTER_TYPES.CUSTOMER).length,
    agencyCount: list.filter((t) => t.requesterType === REQUESTER_TYPES.AGENCY).length,
    mineCount: currentUserId ? list.filter((t) => t.assignedAdminId === currentUserId).length : 0,
    unassignedCount: list.filter((t) => !t.assignedAdminId && !isClosedTicketStatus(t.status)).length,
    overdueCount: list.filter((t) => computeTicketOverdueMeta(t, now).isOverdue).length,
    supportTurnCount: list.filter(
      (t) => (t.turnOwner || deriveTurnOwner(t.status)) === TURN_OWNERS.SUPPORT && !isClosedTicketStatus(t.status)
    ).length,
  };
};

class TicketsService {
  getSupportMetadata() {
    return {
      customerDepartments: CUSTOMER_DEPARTMENTS,
      agencyDepartments: AGENCY_DEPARTMENTS,
      statuses: [
        { key: TICKET_STATUSES.OPEN, label: 'Açıq', turn: 'Support' },
        { key: TICKET_STATUSES.IN_PROGRESS, label: 'Araşdırılır', turn: 'Support' },
        { key: TICKET_STATUSES.ANSWERED, label: 'Cavablandırıldı', turn: 'Bileti açan' },
        { key: TICKET_STATUSES.CUSTOMER_REPLY, label: 'Müştəri cavabı', turn: 'Support' },
        { key: TICKET_STATUSES.AGENCY_REPLY, label: 'Agentlik cavabı', turn: 'Support' },
        { key: TICKET_STATUSES.CLOSED, label: 'Bağlı', turn: '–' },
      ],
      sla: {
        warnAfterDays: SUPPORT_SLA_DEFAULTS.WARN_AFTER_DAYS,
        closeAfterWarnDays: SUPPORT_SLA_DEFAULTS.CLOSE_AFTER_WARN_DAYS,
      },
    };
  }

  /**
   * Create a new support ticket
   */
  async createTicket(
    userId,
    {
      companyId = null,
      bookingId = null,
      tourId = null,
      customTourRequestId = null,
      payoutId = null,
      sourceConversationId = null,
      requesterType: explicitRequesterType = null,
      department: explicitDepartment = null,
      category = 'OTHER',
      priority = 'MEDIUM',
      subject,
      description,
      requestedRefund = null,
      attachments = null,
      senderRole = 'USER',
      agencyRole: passedAgencyRole = null,
      parentTicketId = null,
    }
  ) {
    if (!subject || !String(subject).trim() || !description || !String(description).trim()) {
      throw ApiError.badRequest('Mövzu və müraciət mətni tələb olunur.');
    }

    const requesterType =
      senderRole === 'VENDOR' || (senderRole === 'ADMIN' && explicitRequesterType === REQUESTER_TYPES.AGENCY)
        ? REQUESTER_TYPES.AGENCY
        : REQUESTER_TYPES.CUSTOMER;

    const normalizedDept = normalizeDepartment(explicitDepartment || category, requesterType);

    if (requesterType === REQUESTER_TYPES.AGENCY && senderRole === 'VENDOR') {
      const agencyRole = String(passedAgencyRole || 'OWNER').trim().toUpperCase();
      if (agencyRole === 'GUIDE') {
        throw ApiError.forbidden('Bələdçi hesabları dəstək bileti aça bilməz.');
      }
      if (agencyRole === 'ACCOUNTANT') {
        if (!isAccountantFinanceDepartment(normalizedDept)) {
          throw ApiError.forbidden('Mühasib yalnız "Maliyyə və Çıxarış" şöbəsi üzrə bilet aça bilər.');
        }
        if (tourId || customTourRequestId) {
          throw ApiError.forbidden('Mühasib biletə yalnız maliyyə və sifariş/çıxarış obyektləri bağlaya bilər.');
        }
      }
    }

    let targetCompanyId = companyId;
    let targetBookingId = bookingId || null;
    let targetTourId = tourId || null;
    let targetCustomRequestId = customTourRequestId || null;
    let targetPayoutId = payoutId || null;
    let validSourceConversationId = null;

    if (sourceConversationId && requesterType === REQUESTER_TYPES.CUSTOMER) {
      const conv = await prisma.conversation.findUnique({
        where: { id: String(sourceConversationId).trim() },
        select: { id: true, userId: true, companyId: true },
      });
      if (conv && conv.userId === userId) {
        validSourceConversationId = conv.id;
        targetCompanyId = targetCompanyId || conv.companyId;
      }
    }

    if (parentTicketId) {
      const parentTicket = await prisma.supportTicket.findUnique({
        where: { id: String(parentTicketId).trim() },
      });
      if (!parentTicket) {
        throw ApiError.notFound('Köhnə istinad bileti tapılmadı.');
      }
      const isSameAgencyParent =
        requesterType === REQUESTER_TYPES.AGENCY &&
        (parentTicket.requesterType || REQUESTER_TYPES.CUSTOMER) === REQUESTER_TYPES.AGENCY &&
        Boolean(targetCompanyId) &&
        parentTicket.companyId === targetCompanyId;
      const isSameCustomerParent =
        requesterType === REQUESTER_TYPES.CUSTOMER &&
        (parentTicket.requesterType || REQUESTER_TYPES.CUSTOMER) === REQUESTER_TYPES.CUSTOMER &&
        parentTicket.userId === userId;

      if (!isSameAgencyParent && !isSameCustomerParent) {
        throw ApiError.forbidden('Köhnə bilet üzərindən yeni bilet açmaq icazəniz yoxdur.');
      }
      if (
        requesterType === REQUESTER_TYPES.AGENCY &&
        senderRole === 'VENDOR' &&
        String(passedAgencyRole || 'OWNER').trim().toUpperCase() === 'ACCOUNTANT' &&
        !isAccountantFinanceDepartment(parentTicket.department || parentTicket.category)
      ) {
        throw ApiError.forbidden('Mühasib yalnız maliyyə biletləri əsasında davam bileti aça bilər.');
      }
      if (!isClosedTicketStatus(parentTicket.status)) {
        throw ApiError.badRequest('Yalnız bağlı biletlər əsasında yeni əlaqəli bilet açıla bilər.');
      }
      targetCompanyId = targetCompanyId || parentTicket.companyId;
      targetBookingId = targetBookingId || parentTicket.bookingId;
      targetTourId = targetTourId || parentTicket.tourId;
      targetCustomRequestId = targetCustomRequestId || parentTicket.customTourRequestId;
      targetPayoutId = targetPayoutId || parentTicket.payoutId;
    }

    let recommendedRefund = null;
    let departureDate = null;
    if (targetBookingId) {
      const requesterUser =
        requesterType === REQUESTER_TYPES.CUSTOMER
          ? await prisma.user.findUnique({
              where: { id: userId },
              select: { id: true, email: true, phoneNumber: true },
            })
          : null;

      const tourBooking = await prisma.booking.findUnique({
        where: { id: targetBookingId },
        include: { tour: true },
      });

      if (tourBooking) {
        if (requesterType === REQUESTER_TYPES.AGENCY) {
          if (targetCompanyId && tourBooking.companyId !== targetCompanyId) {
            throw ApiError.forbidden('Seçilmiş sifariş sizin şirkətə aid deyil.');
          }
        } else if (requesterType === REQUESTER_TYPES.CUSTOMER && requesterUser) {
          const emailMatch =
            Boolean(requesterUser.email) &&
            String(tourBooking.contactEmail || '').trim().toLowerCase() ===
              String(requesterUser.email).trim().toLowerCase();
          const phoneClean = (v) => String(v || '').replace(/\D/g, '');
          const phoneMatch =
            Boolean(phoneClean(requesterUser.phoneNumber)) &&
            phoneClean(tourBooking.contactNumber) === phoneClean(requesterUser.phoneNumber);
          if (!emailMatch && !phoneMatch) {
            throw ApiError.forbidden('Seçilmiş sifariş sizin hesabınıza aid deyil.');
          }
        }

        targetCompanyId = targetCompanyId || tourBooking.companyId;
        targetTourId = targetTourId || tourBooking.tourId;
        if (tourBooking.tour?.startDate) {
          departureDate = tourBooking.tour.startDate;
        }

        if (
          requesterType === REQUESTER_TYPES.CUSTOMER &&
          (normalizedDept === 'CANCELLATION_REFUND' || category === 'REFUND_REQUEST') &&
          tourBooking.tour?.startDate
        ) {
          const totalPaid = Number(tourBooking.paidAmount || tourBooking.totalAmount || 0);
          recommendedRefund = computeRefundPolicy(tourBooking.tour.startDate, totalPaid).recommendedAmount;
        }
      } else {
        const hotelBooking = await prisma.hotelBooking.findUnique({
          where: { id: targetBookingId },
        });
        if (!hotelBooking) {
          throw ApiError.notFound('Seçilmiş sifariş tapılmadı.');
        }
        if (requesterType === REQUESTER_TYPES.AGENCY) {
          if (targetCompanyId && hotelBooking.companyId !== targetCompanyId) {
            throw ApiError.forbidden('Seçilmiş otel sifarişi sizin şirkətə aid deyil.');
          }
        } else if (requesterType === REQUESTER_TYPES.CUSTOMER && requesterUser) {
          const ownsHotelBooking =
            hotelBooking.userId === userId ||
            (Boolean(requesterUser.email) &&
              String(hotelBooking.primaryGuestEmail || '').trim().toLowerCase() ===
                String(requesterUser.email).trim().toLowerCase());
          if (!ownsHotelBooking) {
            throw ApiError.forbidden('Seçilmiş otel sifarişi sizin hesabınıza aid deyil.');
          }
        }
        targetCompanyId = targetCompanyId || hotelBooking.companyId;
        if (hotelBooking.checkInDate) {
          departureDate = hotelBooking.checkInDate;
        }
        if (
          requesterType === REQUESTER_TYPES.CUSTOMER &&
          (normalizedDept === 'CANCELLATION_REFUND' || category === 'REFUND_REQUEST') &&
          hotelBooking.checkInDate
        ) {
          const totalPaid = Number(hotelBooking.paidAmount || hotelBooking.totalAmount || 0);
          recommendedRefund = computeRefundPolicy(hotelBooking.checkInDate, totalPaid).recommendedAmount;
        }
      }
    }

    if (targetCustomRequestId) {
      if (requesterType === REQUESTER_TYPES.CUSTOMER) {
        const customReq = await prisma.customTourRequest.findUnique({
          where: { id: targetCustomRequestId },
          select: { id: true, userId: true },
        });
        if (!customReq || customReq.userId !== userId) {
          throw ApiError.forbidden('Seçilmiş fərdi tur sorğusu sizin hesabınıza aid deyil.');
        }
      } else if (requesterType === REQUESTER_TYPES.AGENCY && targetCompanyId) {
        const agencyBid = await prisma.customTourBid.findFirst({
          where: { requestId: targetCustomRequestId, companyId: targetCompanyId },
          select: { id: true },
        });
        if (!agencyBid) {
          throw ApiError.forbidden('Seçilmiş tenderdə sizin şirkətin təklifi və ya iştirakı tapılmadı.');
        }
      }
    }

    if (targetTourId) {
      const tour = await prisma.tour.findUnique({
        where: { id: targetTourId },
        select: { id: true, companyId: true, startDate: true },
      });
      if (!tour) {
        throw ApiError.notFound('Seçilmiş tur tapılmadı.');
      }
      if (requesterType === REQUESTER_TYPES.AGENCY && targetCompanyId && tour.companyId !== targetCompanyId) {
        throw ApiError.forbidden('Seçilmiş tur sizin şirkətə aid deyil.');
      }
      if (!targetCompanyId && tour.companyId) {
        targetCompanyId = tour.companyId;
      }
      if (!departureDate && tour.startDate) {
        departureDate = tour.startDate;
      }
    }

    if (targetPayoutId) {
      if (requesterType !== REQUESTER_TYPES.AGENCY) {
        throw ApiError.forbidden('Çıxarış sorğuları yalnız agentlik biletlərinə bağlana bilər.');
      }
      const payout = await prisma.payout.findUnique({
        where: { id: targetPayoutId },
        select: { id: true, companyId: true },
      });
      if (!payout) {
        throw ApiError.notFound('Seçilmiş çıxarış sorğusu tapılmadı.');
      }
      if (targetCompanyId && payout.companyId !== targetCompanyId) {
        throw ApiError.forbidden('Seçilmiş çıxarış sorğusu sizin şirkətə aid deyil.');
      }
    }

    const slaSettings = await getOrCreateSupportSettings();
    const rawPri = String(priority || 'MEDIUM').trim().toUpperCase();
    // Qayda: "Təcili" (URGENT) yalnız Support və ya Sistem (səfərə <24s qalanda) tərəfindən təyin edilir
    let effectivePriority = ['LOW', 'MEDIUM', 'HIGH'].includes(rawPri)
      ? rawPri
      : rawPri === 'URGENT' && senderRole === 'ADMIN'
        ? 'URGENT'
        : 'HIGH';

    if (departureDate) {
      const hoursLeft = (new Date(departureDate).getTime() - Date.now()) / 3600000;
      const autoHours = Number(slaSettings.autoUrgentBeforeDepartureHours ?? 24);
      if (hoursLeft >= 0 && hoursLeft < autoHours) {
        effectivePriority = 'URGENT';
      }
    }

    const id = await generateUniqueId('TCK', 'supportTicket');
    const ticketNumber = id;
    const attachmentsJson = attachments
      ? typeof attachments === 'string'
        ? attachments
        : JSON.stringify(attachments)
      : null;

    const hasRefundContext =
      requesterType === REQUESTER_TYPES.CUSTOMER &&
      (normalizedDept === 'CANCELLATION_REFUND' ||
        category === 'REFUND_REQUEST' ||
        (requestedRefund !== null && requestedRefund !== undefined && requestedRefund !== '') ||
        recommendedRefund !== null);

    const now = new Date();
    const firstResponseDueAt = computeFirstResponseDueAt(effectivePriority, slaSettings, now);
    const ticket = await prisma.supportTicket.create({
      data: {
        id,
        ticketNumber,
        userId,
        companyId: targetCompanyId,
        requesterType,
        department: normalizedDept,
        category: normalizedDept,
        bookingId: targetBookingId,
        tourId: targetTourId,
        customTourRequestId: targetCustomRequestId,
        payoutId: targetPayoutId,
        sourceConversationId: validSourceConversationId,
        parentTicketId: parentTicketId ? String(parentTicketId).trim() : null,
        priority: effectivePriority,
        firstResponseDueAt,
        status: TICKET_STATUSES.OPEN,
        turnOwner: TURN_OWNERS.SUPPORT,
        unreadByRequester: false,
        lastReadByRequesterAt: now,
        refundStage: hasRefundContext ? 'REQUESTED' : null,
        subject: String(subject).trim(),
        description: String(description).trim(),
        requestedRefund:
          requesterType === REQUESTER_TYPES.CUSTOMER
            ? requestedRefund !== null && requestedRefund !== undefined && requestedRefund !== ''
              ? Number(requestedRefund)
              : recommendedRefund
            : null,
        attachments: attachmentsJson,
      },
      include: {
        company: { select: { id: true, name: true } },
        user: { select: { id: true, name: true, email: true, phoneNumber: true } },
        parentTicket: { select: SUMMARY_REF_SELECT },
      },
    });

    const messageId = await generateUniqueId('TM', 'ticketMessage');
    await prisma.ticketMessage.create({
      data: {
        id: messageId,
        ticketId: ticket.id,
        senderId: userId,
        senderRole: senderRole || (requesterType === REQUESTER_TYPES.AGENCY ? 'VENDOR' : 'USER'),
        message: String(description).trim(),
        attachments: attachmentsJson,
        isInternalNote: false,
        visibility: 'PUBLIC',
      },
    });

    const serialized = serializeTicket(ticket);
    try {
      notificationsService.broadcastTicketCreated(serialized);
    } catch (e) {
      console.warn('Ticket created broadcast warning:', e.message);
    }

    return serialized;
  }

  /**
   * Get tickets for customer (strips internalNotes & includes unread stats)
   */
  async getMyTickets(userId, filters = {}, { withStats = false } = {}) {
    const where = { userId };
    const statusCond = mapStatusFilter(filters.status);
    if (statusCond) where.status = statusCond;
    if (filters.unreadOnly === true || filters.unreadOnly === 'true') {
      where.unreadByRequester = true;
    }
    if (filters.priority && filters.priority !== 'ALL') where.priority = filters.priority;

    const andConditions = [];
    const deptCond = mapDepartmentFilter(filters.department || filters.category);
    if (deptCond) andConditions.push(deptCond);

    if (filters.search && String(filters.search).trim()) {
      const q = String(filters.search).trim();
      andConditions.push({
        OR: [
          { ticketNumber: { contains: q, mode: 'insensitive' } },
          { subject: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
        ],
      });
    }
    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const [tickets, allForStats] = await Promise.all([
      prisma.supportTicket.findMany({
        where,
        include: {
          company: { select: { id: true, name: true } },
          assignedAdmin: { select: { id: true, name: true, email: true } },
          parentTicket: { select: SUMMARY_REF_SELECT },
          _count: { select: { messages: true, followUpTickets: true } },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      withStats
        ? prisma.supportTicket.findMany({
            where: { userId },
            select: { id: true, status: true, priority: true, requesterType: true, turnOwner: true, unreadByRequester: true },
          })
        : Promise.resolve(null),
    ]);

    const mapped = tickets.map(({ internalNotes, ...t }) => serializeTicket(t));
    if (withStats) {
      return {
        tickets: mapped,
        stats: computeStatsSummary(allForStats || []),
      };
    }
    return mapped;
  }

  /**
   * Agency context helper: returns company's own tours, bookings, tenders, and payouts
   * strictly scoped by companyId and agencyRole.
   */
  async getVendorContext(companyId, currentUser = null) {
    const agencyRole = currentUser ? getAgencyRole(currentUser) : 'OWNER';
    if (currentUser?.role === ROLES.VENDOR && agencyRole === 'GUIDE') {
      throw ApiError.forbidden('Bələdçi hesabları dəstək biletlərinə daxil ola bilməz.');
    }

    const isAccountant = currentUser?.role === ROLES.VENDOR && agencyRole === 'ACCOUNTANT';

    const [tours, bookings, bids, payouts] = await Promise.all([
      isAccountant
        ? Promise.resolve([])
        : prisma.tour.findMany({
            where: { companyId, deletedAt: null },
            select: { id: true, title: true, startDate: true, type: true, status: true },
            orderBy: { createdAt: 'desc' },
            take: 100,
          }),
      prisma.booking.findMany({
        where: { companyId },
        select: {
          id: true,
          seats: true,
          totalAmount: true,
          status: true,
          bookingDate: true,
          tour: { select: { title: true } },
        },
        orderBy: { bookingDate: 'desc' },
        take: 100,
      }),
      isAccountant
        ? Promise.resolve([])
        : prisma.customTourBid.findMany({
            where: { companyId },
            select: {
              id: true,
              bidNumber: true,
              requestId: true,
              offeredPrice: true,
              status: true,
              request: { select: { id: true, requestNumber: true, title: true, status: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 100,
          }),
      prisma.payout.findMany({
        where: { companyId },
        select: { id: true, amount: true, bankAccount: true, status: true, payoutDate: true },
        orderBy: { payoutDate: 'desc' },
        take: 100,
      }),
    ]);

    const tenderMap = new Map();
    for (const b of bids) {
      if (b.request && !tenderMap.has(b.requestId)) {
        tenderMap.set(b.requestId, {
          requestId: b.requestId,
          requestNumber: b.request.requestNumber,
          title: b.request.title,
          requestStatus: b.request.status,
          bidNumber: b.bidNumber,
          offeredPrice: Number(b.offeredPrice || 0),
          bidStatus: b.status,
        });
      }
    }

    return {
      tours: tours.map((t) => ({
        id: t.id,
        title: t.title,
        startDate: t.startDate,
        type: t.type,
        status: t.status,
      })),
      bookings: bookings.map((b) => ({
        id: b.id,
        tourTitle: b.tour?.title || 'Tur sifarişi',
        seats: b.seats,
        totalAmount: Number(b.totalAmount || 0),
        status: b.status,
        bookingDate: b.bookingDate,
      })),
      tenders: Array.from(tenderMap.values()),
      payouts: payouts.map((p) => ({
        id: p.id,
        amount: Number(p.amount || 0),
        bankAccount: p.bankAccount,
        status: p.status,
        payoutDate: p.payoutDate,
      })),
    };
  }

  /**
   * Get tickets for vendor company — STRICTLY isolated to AGENCY tickets owned by company.
   * Customer tickets, customer complaint texts, and internalNotes are NEVER exposed.
   */
  async getVendorTickets(companyId, filters = {}, currentUser = null) {
    if (!companyId) {
      return {
        tickets: [],
        stats: computeStatsSummary([]),
      };
    }

    const agencyRole = currentUser?.role === ROLES.VENDOR ? getAgencyRole(currentUser) : 'OWNER';
    if (agencyRole === 'GUIDE') {
      throw ApiError.forbidden('Bələdçi hesabları dəstək biletlərinə daxil ola bilməz.');
    }

    const where = {
      companyId,
      requesterType: REQUESTER_TYPES.AGENCY,
    };
    const statsWhere = {
      companyId,
      requesterType: REQUESTER_TYPES.AGENCY,
    };

    const statusCond = mapStatusFilter(filters.status);
    if (statusCond) where.status = statusCond;
    if (filters.priority && filters.priority !== 'ALL') where.priority = filters.priority;

    const andConditions = [];
    if (agencyRole === 'ACCOUNTANT') {
      const accountantDeptCond = {
        OR: [
          { department: { in: ['FINANCE_PAYOUT', 'FINANCIAL_DISPUTE'] } },
          { category: { in: ['FINANCE_PAYOUT', 'FINANCIAL_DISPUTE'] } },
        ],
      };
      andConditions.push(accountantDeptCond);
      statsWhere.AND = [accountantDeptCond];
    } else {
      const deptCond = mapDepartmentFilter(filters.department || filters.category);
      if (deptCond) andConditions.push(deptCond);
    }

    if (filters.search && String(filters.search).trim()) {
      const q = String(filters.search).trim();
      andConditions.push({
        OR: [
          { ticketNumber: { contains: q, mode: 'insensitive' } },
          { subject: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
        ],
      });
    }
    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const [rawTickets, allVendorTickets] = await Promise.all([
      prisma.supportTicket.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, email: true, agencyRole: true } },
          assignedAdmin: { select: { id: true, name: true, email: true } },
          parentTicket: { select: SUMMARY_REF_SELECT },
          _count: { select: { messages: true, followUpTickets: true } },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.supportTicket.findMany({
        where: statsWhere,
        select: { id: true, status: true, priority: true, requesterType: true, turnOwner: true, unreadByRequester: true },
      }),
    ]);

    const stats = computeStatsSummary(allVendorTickets);

    const tourIds = [...new Set(rawTickets.map((t) => t.tourId).filter(Boolean))];
    const bookingIds = [...new Set(rawTickets.map((t) => t.bookingId).filter(Boolean))];
    const requestIds = [...new Set(rawTickets.map((t) => t.customTourRequestId).filter(Boolean))];
    const payoutIds = [...new Set(rawTickets.map((t) => t.payoutId).filter(Boolean))];

    const [toursList, bookingsList, tendersList, payoutsList] = await Promise.all([
      tourIds.length
        ? prisma.tour.findMany({
            where: { id: { in: tourIds }, companyId },
            select: { id: true, title: true, startDate: true, status: true },
          })
        : Promise.resolve([]),
      bookingIds.length
        ? prisma.booking.findMany({
            where: { id: { in: bookingIds }, companyId },
            select: {
              id: true,
              seats: true,
              totalAmount: true,
              status: true,
              tour: { select: { title: true, startDate: true } },
            },
          })
        : Promise.resolve([]),
      requestIds.length
        ? prisma.customTourRequest.findMany({
            where: { id: { in: requestIds } },
            select: { id: true, requestNumber: true, title: true, status: true },
          })
        : Promise.resolve([]),
      payoutIds.length
        ? prisma.payout.findMany({
            where: { id: { in: payoutIds }, companyId },
            select: { id: true, amount: true, status: true, bankAccount: true, payoutDate: true },
          })
        : Promise.resolve([]),
    ]);

    const toursMap = new Map(toursList.map((x) => [x.id, x]));
    const bookingsMap = new Map(bookingsList.map((x) => [x.id, x]));
    const tendersMap = new Map(tendersList.map((x) => [x.id, x]));
    const payoutsMap = new Map(payoutsList.map((x) => [x.id, x]));

    const tickets = rawTickets.map(({ internalNotes, ...ticket }) => {
      const tour = ticket.tourId ? toursMap.get(ticket.tourId) : null;
      const booking = ticket.bookingId ? bookingsMap.get(ticket.bookingId) : null;
      const tender = ticket.customTourRequestId ? tendersMap.get(ticket.customTourRequestId) : null;
      const payout = ticket.payoutId ? payoutsMap.get(ticket.payoutId) : null;

      return {
        ...serializeTicket(ticket),
        relatedTour: tour || null,
        relatedBooking: booking
          ? {
              id: booking.id,
              tourTitle: booking.tour?.title || 'Tur sifarişi',
              seats: booking.seats,
              totalAmount: Number(booking.totalAmount || 0),
              status: booking.status,
            }
          : null,
        relatedTender: tender || null,
        relatedPayout: payout
          ? {
              id: payout.id,
              amount: Number(payout.amount || 0),
              status: payout.status,
              bankAccount: payout.bankAccount,
              payoutDate: payout.payoutDate,
            }
          : null,
      };
    });

    return { tickets, stats };
  }

  /**
   * Get all tickets for Platform Support / SuperAdmin
   */
  async getAllTicketsAdmin(filters = {}, { withStats = false, currentUser = null } = {}) {
    const now = new Date();
    const where = {};
    if (filters.escalatedOnly === true || filters.escalatedOnly === 'true') {
      where.status = 'ESCALATED_TO_ADMIN';
    } else {
      const statusCond = mapStatusFilter(filters.status);
      if (statusCond) where.status = statusCond;
    }

    if (filters.requesterType && filters.requesterType !== 'ALL') {
      where.requesterType = String(filters.requesterType).toUpperCase();
    }
    if (filters.turnOwner && filters.turnOwner !== 'ALL') {
      where.turnOwner = String(filters.turnOwner).toUpperCase();
    }
    if (filters.priority && filters.priority !== 'ALL') {
      where.priority = filters.priority;
    }
    if (filters.ownership === 'MINE' && currentUser?.id) {
      where.assignedAdminId = currentUser.id;
    } else if (filters.ownership === 'UNASSIGNED') {
      where.assignedAdminId = null;
      if (!where.status) {
        where.status = { notIn: ['CLOSED', 'RESOLVED'] };
      }
    }
    if (filters.overdueOnly === true || filters.overdueOnly === 'true') {
      where.firstResponseAt = null;
      where.firstResponseDueAt = { lt: now };
      where.status = { notIn: ['CLOSED', 'RESOLVED'] };
    }

    const andConditions = [];
    const statsAndConditions = [];

    // Support işçisi (SupportAgent) yalnız öz şöbəsini (+ özünə təyin edilənləri) görür
    if (currentUser?.role === ROLES.SUPPORT_AGENT) {
      const allowedDepts = parseSupportDepartments(currentUser.supportDepartments);
      const agentScope = {
        OR: [
          { assignedAdminId: currentUser.id },
          ...(allowedDepts.length > 0
            ? [{ department: { in: allowedDepts } }, { category: { in: allowedDepts } }]
            : []),
        ],
      };
      andConditions.push(agentScope);
      statsAndConditions.push(agentScope);
    }

    const deptCond = mapDepartmentFilter(filters.department || filters.category);
    if (deptCond) andConditions.push(deptCond);

    if (filters.search && String(filters.search).trim()) {
      const q = String(filters.search).trim();
      andConditions.push({
        OR: [
          { ticketNumber: { contains: q, mode: 'insensitive' } },
          { subject: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
          { user: { name: { contains: q, mode: 'insensitive' } } },
          { company: { name: { contains: q, mode: 'insensitive' } } },
        ],
      });
    }
    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const statsWhere = statsAndConditions.length > 0 ? { AND: statsAndConditions } : {};

    const [tickets, allForStats] = await Promise.all([
      prisma.supportTicket.findMany({
        where,
        include: {
          company: { select: { id: true, name: true, phoneNumber: true, availableBalance: true, frozenBalance: true } },
          user: { select: { id: true, name: true, email: true, phoneNumber: true, loyaltyPoints: true } },
          assignedAdmin: { select: { id: true, name: true, email: true, role: true } },
          parentTicket: { select: SUMMARY_REF_SELECT },
          sourceCustomerTicket: { select: SUMMARY_REF_SELECT },
          _count: { select: { messages: true, followUpTickets: true, agencyInquiries: true } },
        },
        orderBy: [{ firstResponseDueAt: 'asc' }, { updatedAt: 'desc' }],
      }),
      withStats
        ? prisma.supportTicket.findMany({
            where: statsWhere,
            select: {
              id: true,
              status: true,
              priority: true,
              requesterType: true,
              turnOwner: true,
              assignedAdminId: true,
              firstResponseAt: true,
              firstResponseDueAt: true,
            },
          })
        : Promise.resolve(null),
    ]);

    const mapped = tickets.map((t) => serializeTicket(t, { includeAdminMeta: true }));
    if (withStats) {
      return {
        tickets: mapped,
        stats: computeStatsSummary(allForStats || [], currentUser?.id),
      };
    }
    return mapped;
  }

  /**
   * Claim / Take Over a ticket as Support staff -> Araşdırılır (IN_PROGRESS)
   */
  async claimTicket(ticketId, currentUser) {
    if (!currentUser || !isAdminStaffRole(currentUser.role)) {
      throw ApiError.forbidden('Bileti icraya götürmək yalnız Support əməkdaşlarına icazəlidir.');
    }

    const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) {
      throw ApiError.notFound('Dəstək bileti tapılmadı.');
    }
    assertTicketParticipant(ticket, currentUser);

    if (isClosedTicketStatus(ticket.status)) {
      throw ApiError.badRequest('Bağlı bilet yenidən açıla və icraya götürülə bilməz.');
    }

    const now = new Date();
    const shouldMoveToInProgress = [
      TICKET_STATUSES.OPEN,
      TICKET_STATUSES.CUSTOMER_REPLY,
      TICKET_STATUSES.AGENCY_REPLY,
      TICKET_STATUSES.ESCALATED_TO_ADMIN,
    ].includes(ticket.status);

    await prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        assignedAdminId: currentUser.id,
        claimedAt: now,
        status: shouldMoveToInProgress ? TICKET_STATUSES.IN_PROGRESS : ticket.status,
        turnOwner: shouldMoveToInProgress ? TURN_OWNERS.SUPPORT : ticket.turnOwner,
      },
    });

    const msgId = await generateUniqueId('TM', 'ticketMessage');
    await prisma.ticketMessage.create({
      data: {
        id: msgId,
        ticketId,
        senderId: currentUser.id,
        senderRole: 'ADMIN',
        message: `Dəstək mütəxəssisi (${currentUser.name || 'Support'}) müraciəti icraya götürdü. Status: Araşdırılır.`,
        isInternalNote: false,
      },
    });

    await recordSupportAudit({
      ticketId,
      companyId: ticket.companyId,
      action: 'TICKET_CLAIMED',
      performedByUser: currentUser,
      oldValues: { assignedAdminId: ticket.assignedAdminId, status: ticket.status },
      newValues: { assignedAdminId: currentUser.id, status: shouldMoveToInProgress ? TICKET_STATUSES.IN_PROGRESS : ticket.status },
    });

    const full = await this.getTicketDetails(ticketId, currentUser);
    try {
      notificationsService.broadcastTicketStatusChange(ticketId, full);
    } catch (e) {
      console.warn('Ticket claim broadcast warning:', e.message);
    }

    return full;
  }

  /**
   * Get full ticket details including parentTicket & followUpTickets links
   */
  async getTicketDetails(ticketId, currentUser) {
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            phoneNumber: true,
            email: true,
            status: true,
            availableBalance: true,
            pendingBalance: true,
            frozenBalance: true,
            frozenReason: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phoneNumber: true,
            role: true,
            agencyRole: true,
            loyaltyPoints: true,
            createdAt: true,
          },
        },
        assignedAdmin: { select: { id: true, name: true, email: true, role: true } },
        parentTicket: { select: SUMMARY_REF_SELECT },
        followUpTickets: {
          select: SUMMARY_REF_SELECT,
          orderBy: { createdAt: 'desc' },
        },
        sourceCustomerTicket: { select: SUMMARY_REF_SELECT },
        agencyInquiries: {
          select: SUMMARY_REF_SELECT,
          orderBy: { createdAt: 'desc' },
        },
        mergedIntoTicket: { select: SUMMARY_REF_SELECT },
        mergedTickets: {
          select: SUMMARY_REF_SELECT,
          orderBy: { createdAt: 'desc' },
        },
        messages: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!ticket) {
      throw ApiError.notFound('Dəstək bileti tapılmadı.');
    }

    assertTicketParticipant(ticket, currentUser);

    const isAdminViewer = isAdminStaffRole(currentUser.role);
    const isTicketRequester =
      ticket.userId === currentUser.id ||
      (currentUser.role === ROLES.VENDOR &&
        (ticket.requesterType || REQUESTER_TYPES.CUSTOMER) === REQUESTER_TYPES.AGENCY &&
        currentUser.companyId === ticket.companyId);

    // Bileti açan (Müştəri və ya Agentlik) baxdıqda oxunmamış bayrağını təmizlə
    if (!isAdminViewer && isTicketRequester && ticket.unreadByRequester) {
      await prisma.supportTicket.update({
        where: { id: ticketId },
        data: {
          unreadByRequester: false,
          lastReadByRequesterAt: new Date(),
        },
      });
      ticket.unreadByRequester = false;
      ticket.lastReadByRequesterAt = new Date();
    }

    // Məxfilik süzgəci:
    // - SuperAdmin (Support) hər şeyi görür.
    // - Həm Müştəri, həm də Agentlik (Vendor) YALNIZ açıq (PUBLIC) mesajları görür (daxili qeydlər gizlidir).
    const visibleMessages = ticket.messages.filter((m) => {
      const vis = m.visibility || (m.isInternalNote ? 'INTERNAL_NOTE' : 'PUBLIC');
      if (isAdminViewer) return true;
      if (m.isInternalNote || vis !== 'PUBLIC') return false;
      if (
        (ticket.requesterType || REQUESTER_TYPES.CUSTOMER) === REQUESTER_TYPES.CUSTOMER &&
        m.senderRole === 'VENDOR'
      ) {
        return false;
      }
      return true;
    });

    const formattedMessages = visibleMessages.map((m) => {
      let senderName = 'İstifadəçi';
      let roleLabel = 'Müştəri';

      if (m.senderId === 'SYSTEM') {
        senderName = 'Sistem (Support SLA)';
        roleLabel = 'Sistem';
      } else if (m.senderRole === 'VENDOR') {
        senderName = ticket.company?.name || 'Tur Şirkəti (Agentlik)';
        roleLabel = ticket.requesterType === REQUESTER_TYPES.AGENCY ? 'Agentlik' : 'Tur Şirkəti';
      } else if (m.senderRole === 'ADMIN') {
        senderName = ticket.assignedAdmin?.name
          ? `${ticket.assignedAdmin.name} (Support)`
          : 'Platforma Support (SuperAdmin)';
        roleLabel = 'Support';
      } else if (m.senderRole === 'USER') {
        senderName = ticket.user?.name || 'Müştəri';
        roleLabel = 'Müştəri';
      }

      let parsedAttachments = [];
      if (m.attachments) {
        try {
          parsedAttachments =
            typeof m.attachments === 'string' ? JSON.parse(m.attachments) : m.attachments;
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
        parsedAttachments =
          typeof ticket.attachments === 'string' ? JSON.parse(ticket.attachments) : ticket.attachments;
      } catch {
        parsedAttachments = [];
      }
    }

    const [relatedTour, relatedTender, relatedPayout, adminExtras] = await Promise.all([
      ticket.tourId
        ? prisma.tour.findUnique({
            where: { id: ticket.tourId },
            select: { id: true, title: true, startDate: true, type: true, status: true },
          })
        : Promise.resolve(null),
      ticket.customTourRequestId
        ? prisma.customTourRequest.findUnique({
            where: { id: ticket.customTourRequestId },
            select: { id: true, requestNumber: true, title: true, status: true },
          })
        : Promise.resolve(null),
      ticket.payoutId
        ? prisma.payout.findUnique({
            where: { id: ticket.payoutId },
            select: { id: true, amount: true, status: true, bankAccount: true, payoutDate: true },
          })
        : Promise.resolve(null),
      isAdminViewer
        ? Promise.all([
            prisma.supportTicket.findMany({
              where: {
                id: { not: ticket.id },
                ...(ticket.requesterType === REQUESTER_TYPES.AGENCY && ticket.companyId
                  ? { companyId: ticket.companyId, requesterType: REQUESTER_TYPES.AGENCY }
                  : { userId: ticket.userId, requesterType: REQUESTER_TYPES.CUSTOMER }),
              },
              select: SUMMARY_REF_SELECT,
              orderBy: { createdAt: 'desc' },
              take: 8,
            }),
            ticket.bookingId
              ? prisma.transaction.findMany({
                  where: { bookingId: ticket.bookingId },
                  select: { id: true, type: true, amount: true, commission: true, netAmount: true, status: true, createdAt: true },
                  orderBy: { createdAt: 'desc' },
                  take: 10,
                })
              : Promise.resolve([]),
            prisma.auditLog.findMany({
              where: { entityName: 'SupportTicket', entityId: ticket.id },
              orderBy: { createdAt: 'desc' },
              take: 40,
            }),
            (ticket.requesterType || REQUESTER_TYPES.CUSTOMER) === REQUESTER_TYPES.CUSTOMER
              ? (ticket.sourceConversationId
                  ? prisma.conversation.findUnique({
                      where: { id: ticket.sourceConversationId },
                      select: {
                        id: true,
                        threadScope: true,
                        status: true,
                        blockedByRole: true,
                        blockedReason: true,
                        lastMessageText: true,
                        lastMessageAt: true,
                        deletedByUserAt: true,
                        deletedByVendorAt: true,
                        _count: { select: { messages: true } },
                      },
                    })
                  : ticket.companyId
                  ? prisma.conversation.findFirst({
                      where: {
                        userId: ticket.userId,
                        companyId: ticket.companyId,
                        ...(ticket.customTourRequestId
                          ? { contextCustomTourRequestId: ticket.customTourRequestId }
                          : { threadScope: 'DIRECT' }),
                      },
                      select: {
                        id: true,
                        threadScope: true,
                        status: true,
                        blockedByRole: true,
                        blockedReason: true,
                        lastMessageText: true,
                        lastMessageAt: true,
                        deletedByUserAt: true,
                        deletedByVendorAt: true,
                        _count: { select: { messages: true } },
                      },
                      orderBy: { lastMessageAt: 'desc' },
                    })
                  : Promise.resolve(null))
              : Promise.resolve(null),
          ])
        : Promise.resolve(null),
    ]);

    const departureDateRaw = bookingDetails?.startDate || relatedTour?.startDate || null;
    const departureMeta = departureDateRaw
      ? {
          date: departureDateRaw,
          hoursLeft: Math.round((new Date(departureDateRaw).getTime() - Date.now()) / 3600000),
        }
      : null;

    const response = {
      ...serializeTicket(ticket, { includeAdminMeta: isAdminViewer }),
      messages: formattedMessages,
      attachmentsList: Array.isArray(parsedAttachments) ? parsedAttachments : [],
      booking: bookingDetails,
      relatedTour: relatedTour || null,
      relatedBooking: bookingDetails
        ? {
            id: bookingDetails.id,
            title: bookingDetails.title,
            totalAmount: bookingDetails.totalAmount,
            status: bookingDetails.status,
          }
        : null,
      relatedTender: relatedTender || null,
      relatedPayout: relatedPayout
        ? {
            id: relatedPayout.id,
            amount: Number(relatedPayout.amount || 0),
            status: relatedPayout.status,
            bankAccount: relatedPayout.bankAccount,
            payoutDate: relatedPayout.payoutDate,
          }
        : null,
      cancellationPolicyAnalysis:
        (ticket.requesterType || REQUESTER_TYPES.CUSTOMER) === REQUESTER_TYPES.CUSTOMER
          ? cancellationPolicyAnalysis
          : null,
      ...(isAdminViewer && adminExtras
        ? {
            requesterProfile: ticket.user,
            agencyProfile: ticket.company
              ? {
                  ...ticket.company,
                  availableBalance: Number(ticket.company.availableBalance || 0),
                  pendingBalance: Number(ticket.company.pendingBalance || 0),
                  frozenBalance: Number(ticket.company.frozenBalance || 0),
                }
              : null,
            departureMeta,
            previousTickets: adminExtras[0] || [],
            paymentTransactions: (adminExtras[1] || []).map((txRow) => ({
              ...txRow,
              amount: Number(txRow.amount || 0),
              commission: Number(txRow.commission || 0),
              netAmount: Number(txRow.netAmount || 0),
            })),
            auditHistory: adminExtras[2] || [],
            linkedConversation: adminExtras[3]
              ? {
                  ...adminExtras[3],
                  messagesCount: adminExtras[3]._count?.messages ?? 0,
                }
              : null,
          }
        : {}),
    };

    if (!isAdminViewer) {
      delete response.internalNotes;
      delete response.company;
      if (ticket.requesterType !== REQUESTER_TYPES.CUSTOMER) {
        // agency sees its own object refs safely
      }
    }

    return response;
  }

  /**
   * Explicitly mark ticket as read by requester
   */
  async markTicketRead(ticketId, currentUser) {
    const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) throw ApiError.notFound('Dəstək bileti tapılmadı.');
    assertTicketParticipant(ticket, currentUser);

    const isRequester =
      ticket.userId === currentUser.id ||
      (ticket.requesterType === REQUESTER_TYPES.AGENCY &&
        currentUser.role === ROLES.VENDOR &&
        currentUser.companyId === ticket.companyId);

    if (isRequester && ticket.unreadByRequester) {
      await prisma.supportTicket.update({
        where: { id: ticketId },
        data: { unreadByRequester: false, lastReadByRequesterAt: new Date() },
      });
    }
    return this.getTicketDetails(ticketId, currentUser);
  }

  /**
   * Rate Support ticket (1-5 stars by requester)
   */
  async rateTicket(ticketId, currentUser, { rating, comment } = {}) {
    const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) throw ApiError.notFound('Dəstək bileti tapılmadı.');

    assertTicketParticipant(ticket, currentUser);

    const isRequester =
      ticket.userId === currentUser.id ||
      (ticket.requesterType === REQUESTER_TYPES.AGENCY &&
        currentUser.role === ROLES.VENDOR &&
        currentUser.companyId === ticket.companyId);

    if (!isRequester) {
      throw ApiError.forbidden('Yalnız bileti açan tərəf dəstək xidmətini qiymətləndirə bilər.');
    }

    const numericRating = Number(rating);
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      throw ApiError.badRequest('Qiymət 1 ilə 5 ulduz arasında tam ədəd olmalıdır.');
    }

    const hasSupportActivity =
      Boolean(ticket.answeredAt) ||
      ['ANSWERED', 'CUSTOMER_REPLY', 'AGENCY_REPLY', 'CLOSED', 'RESOLVED', 'WAITING_CUSTOMER'].includes(
        String(ticket.status || '').toUpperCase()
      );
    if (!hasSupportActivity) {
      throw ApiError.badRequest('Support cavab verdikdən sonra biletə ulduz verə bilərsiniz.');
    }

    await prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        rating: numericRating,
        ratingComment: comment ? String(comment).trim() : null,
        ratedAt: new Date(),
      },
    });

    return this.getTicketDetails(ticketId, currentUser);
  }

  /**
   * Reply to a ticket thread — automatically updates status, turnOwner, unreadByRequester, & enforces privacy visibility
   */
  async replyTicket(
    ticketId,
    currentUser,
    { senderId, senderRole = 'USER', message, isInternalNote = false, visibility = null, attachments = null }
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

    if (isClosedTicketStatus(ticket.status)) {
      throw ApiError.badRequest('Bağlı biletə cavab yazmaq olmaz. Xahiş edirik yeni bilet açın.');
    }

    const requesterType = ticket.requesterType || REQUESTER_TYPES.CUSTOMER;
    let resolvedVisibility = 'PUBLIC';

    if (senderRole === 'ADMIN' && (Boolean(isInternalNote) || visibility === 'INTERNAL_NOTE')) {
      resolvedVisibility = 'INTERNAL_NOTE';
    } else if (
      senderRole === 'ADMIN' &&
      requesterType === REQUESTER_TYPES.CUSTOMER &&
      visibility === 'SUPPORT_AGENCY'
    ) {
      resolvedVisibility = 'SUPPORT_AGENCY';
    }

    const safeInternalNote = resolvedVisibility === 'INTERNAL_NOTE';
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
        visibility: resolvedVisibility,
      },
    });

    const now = new Date();
    const updateData = { updatedAt: now };

    if (resolvedVisibility === 'PUBLIC') {
      const isAgencyTicketRequester =
        requesterType === REQUESTER_TYPES.AGENCY && senderRole === 'VENDOR';
      const isCustomerTicketRequester =
        requesterType === REQUESTER_TYPES.CUSTOMER && senderRole === 'USER';

      if (isAgencyTicketRequester) {
        updateData.status = TICKET_STATUSES.AGENCY_REPLY;
        updateData.turnOwner = TURN_OWNERS.SUPPORT;
        updateData.lastRequesterReplyAt = now;
        updateData.answeredAt = null;
        updateData.autoCloseWarnedAt = null;
        updateData.unreadByRequester = false;
        updateData.lastReadByRequesterAt = now;
      } else if (isCustomerTicketRequester) {
        updateData.status = TICKET_STATUSES.CUSTOMER_REPLY;
        updateData.turnOwner = TURN_OWNERS.SUPPORT;
        updateData.lastRequesterReplyAt = now;
        updateData.answeredAt = null;
        updateData.autoCloseWarnedAt = null;
        updateData.unreadByRequester = false;
        updateData.lastReadByRequesterAt = now;
      } else if (senderRole === 'ADMIN') {
        updateData.status = TICKET_STATUSES.ANSWERED;
        updateData.turnOwner = TURN_OWNERS.REQUESTER;
        updateData.answeredAt = now;
        if (!ticket.firstResponseAt) {
          updateData.firstResponseAt = now;
        }
        updateData.autoCloseWarnedAt = null;
        updateData.unreadByRequester = true;
        if (!ticket.assignedAdminId) {
          updateData.assignedAdminId = currentUser.id;
          updateData.claimedAt = now;
        }
      }
    }

    const updatedTicket = await prisma.supportTicket.update({
      where: { id: ticketId },
      data: updateData,
      include: {
        company: { select: { id: true, name: true } },
        user: { select: { id: true, name: true, email: true, phoneNumber: true } },
        assignedAdmin: { select: { id: true, name: true, email: true } },
        parentTicket: { select: SUMMARY_REF_SELECT },
      },
    });

    if (senderRole === 'ADMIN') {
      await recordSupportAudit({
        ticketId,
        companyId: ticket.companyId,
        action: safeInternalNote ? 'INTERNAL_NOTE_ADDED' : 'SUPPORT_REPLY_SENT',
        performedByUser: currentUser,
        newValues: { visibility: resolvedVisibility, status: updatedTicket.status },
      });
    }

    const serializedTicket = serializeTicket(updatedTicket);
    try {
      notificationsService.broadcastTicketReply(ticketId, ticketMessage, serializedTicket);
    } catch (e) {
      console.warn('Ticket reply broadcast warning:', e.message);
    }

    return ticketMessage;
  }

  /**
   * Update status, priority or resolution of a ticket — blocks reopening CLOSED tickets
   */
  async updateTicketStatus(
    ticketId,
    currentUser,
    { status, priority, resolutionReason, approvedRefund, refundStage, internalNotes }
  ) {
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
    });

    if (!ticket) {
      throw ApiError.notFound('Dəstək bileti tapılmadı.');
    }

    assertTicketParticipant(ticket, currentUser);

    if (isClosedTicketStatus(ticket.status)) {
      throw ApiError.badRequest('Bağlı bilet yenidən açıla bilməz. Yeni bilet yaradın.');
    }

    const isAdmin = isAdminStaffRole(currentUser.role);
    const normalizedRequestedStatus = status ? String(status).trim().toUpperCase() : null;
    const isClosingAction =
      normalizedRequestedStatus === TICKET_STATUSES.CLOSED ||
      normalizedRequestedStatus === TICKET_STATUSES.RESOLVED;

    if (!isAdmin) {
      if (
        priority !== undefined ||
        approvedRefund !== undefined ||
        refundStage !== undefined ||
        internalNotes !== undefined ||
        resolutionReason !== undefined ||
        (normalizedRequestedStatus && !isClosingAction)
      ) {
        throw ApiError.forbidden(
          'Bilet statusunu və qərarları yalnız Support yeniləyə bilər (siz yalnız öz biletinizi bağlaya bilərsiniz).'
        );
      }
    }

    if (isAdmin && approvedRefund !== undefined && currentUser.role === ROLES.SUPPORT_AGENT) {
      throw ApiError.forbidden('Geri ödənişi təsdiqləmək yalnız Support Rəhbəri (limitə qədər) və ya SuperAdmin üçündür.');
    }
    if (
      isAdmin &&
      approvedRefund !== undefined &&
      approvedRefund !== null &&
      approvedRefund !== '' &&
      currentUser.role === ROLES.SUPPORT_LEAD
    ) {
      const limit =
        currentUser.refundApprovalLimit !== null && currentUser.refundApprovalLimit !== undefined
          ? Number(currentUser.refundApprovalLimit)
          : 0;
      if (limit <= 0 || Number(approvedRefund) > limit) {
        throw ApiError.forbidden(
          `Support Rəhbəri üçün təsdiq limiti ${limit.toFixed(2)} AZN-dir. Bu məbləği SuperAdmin təsdiqləməlidir.`
        );
      }
    }

    const now = new Date();
    const data = {};

    if (normalizedRequestedStatus) {
      if (normalizedRequestedStatus === 'RESOLVED' || normalizedRequestedStatus === 'CLOSED') {
        data.status = TICKET_STATUSES.CLOSED;
        data.turnOwner = TURN_OWNERS.NONE;
        data.closedAt = now;
        data.closedByRole = isAdmin
          ? 'SUPPORT'
          : ticket.requesterType === REQUESTER_TYPES.AGENCY
            ? 'AGENCY'
            : 'CUSTOMER';
        if (normalizedRequestedStatus === 'RESOLVED') {
          data.resolvedAt = now;
        }
      } else {
        const mappedStatus =
          normalizedRequestedStatus === 'WAITING_CUSTOMER' || normalizedRequestedStatus === 'WAITING_VENDOR'
            ? TICKET_STATUSES.ANSWERED
            : normalizedRequestedStatus;
        data.status = mappedStatus;
        data.turnOwner = deriveTurnOwner(mappedStatus);
        if (mappedStatus === TICKET_STATUSES.ANSWERED) {
          data.answeredAt = now;
          if (!ticket.firstResponseAt) data.firstResponseAt = now;
          data.autoCloseWarnedAt = null;
        } else if (mappedStatus === TICKET_STATUSES.IN_PROGRESS && isAdmin) {
          data.assignedAdminId = currentUser.id;
          data.claimedAt = ticket.claimedAt || now;
        }
      }
    }

    if (isAdmin) {
      if (priority) data.priority = priority;
      if (resolutionReason !== undefined) data.resolutionReason = resolutionReason;
      if (approvedRefund !== undefined) {
        const parsedRefund = approvedRefund !== null && approvedRefund !== '' ? Number(approvedRefund) : null;
        data.approvedRefund = parsedRefund;
        if (parsedRefund !== null) {
          data.refundApprovedById = currentUser.id;
          data.refundApprovedAt = now;
          if (!refundStage) {
            data.refundStage = parsedRefund > 0 ? 'APPROVED' : 'REJECTED';
          }
        }
      }
      if (refundStage) {
        data.refundStage = String(refundStage).trim().toUpperCase();
      }
      if (internalNotes !== undefined) data.internalNotes = internalNotes;
      if (!data.assignedAdminId && !ticket.assignedAdminId) {
        data.assignedAdminId = currentUser.id;
      }
      if (normalizedRequestedStatus === TICKET_STATUSES.ANSWERED || isClosingAction) {
        data.unreadByRequester = true;
      }
    } else if (isClosingAction) {
      data.unreadByRequester = false;
      data.lastReadByRequesterAt = now;
    }

    await prisma.supportTicket.update({
      where: { id: ticketId },
      data,
    });

    await recordSupportAudit({
      ticketId,
      companyId: ticket.companyId,
      action: isClosingAction ? 'TICKET_CLOSED' : 'TICKET_UPDATED',
      performedByUser: currentUser,
      oldValues: {
        status: ticket.status,
        approvedRefund: ticket.approvedRefund ? Number(ticket.approvedRefund) : null,
        refundStage: ticket.refundStage,
      },
      newValues: data,
    });

    if (isClosingAction) {
      const closerLabel = isAdmin
        ? 'Support'
        : ticket.requesterType === REQUESTER_TYPES.AGENCY
          ? 'Agentlik'
          : 'Müştəri';
      const msgId = await generateUniqueId('TM', 'ticketMessage');
      await prisma.ticketMessage.create({
        data: {
          id: msgId,
          ticketId,
          senderId: 'SYSTEM',
          senderRole: 'ADMIN',
          message: `Bilet ${closerLabel} tərəfindən bağlandı.${
            resolutionReason ? ` Səbəb: ${String(resolutionReason).trim()}` : ''
          }`,
          isInternalNote: false,
        },
      });
    }

    const full = await this.getTicketDetails(ticketId, currentUser);
    try {
      notificationsService.broadcastTicketStatusChange(ticketId, full);
    } catch (e) {
      console.warn('Ticket status broadcast warning:', e.message);
    }

    return full;
  }

  /**
   * Escalate dispute to SuperAdmin (blocked if CLOSED)
   */
  async escalateToAdmin(ticketId, currentUser, reason) {
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
    });

    if (!ticket) {
      throw ApiError.notFound('Dəstək bileti tapılmadı.');
    }

    assertTicketParticipant(ticket, currentUser);

    if (isClosedTicketStatus(ticket.status)) {
      throw ApiError.badRequest('Bağlı bilet arbitraca yönləndirilə və ya yenidən açıla bilməz.');
    }

    await prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        status: 'ESCALATED_TO_ADMIN',
        turnOwner: TURN_OWNERS.SUPPORT,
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

  /**
   * SLA Worker:
   * - "Cavablandırıldı" (ANSWERED) statusunda 5 gün cavab gəlməsə xəbərdarlıq göndərir
   * - Xəbərdarlıqdan 2 gün sonra (cəmi 7 gün) cavab gəlməsə bileti avtomatik Bağlı (CLOSED) edir
   */
  async processSupportTicketSla(options = {}) {
    const now = options.now ? new Date(options.now) : new Date();
    const slaSettings = await getOrCreateSupportSettings();
    const warnDays = Number(
      options.warnAfterDays ?? slaSettings.autoWarnDays ?? process.env.TICKET_WARN_AFTER_DAYS ?? SUPPORT_SLA_DEFAULTS.WARN_AFTER_DAYS
    );
    const closeAfterWarnDays = Number(
      options.closeAfterWarnDays ??
        slaSettings.autoCloseDays ??
        process.env.TICKET_CLOSE_AFTER_WARN_DAYS ??
        SUPPORT_SLA_DEFAULTS.CLOSE_AFTER_WARN_DAYS
    );

    const warnCutoff = new Date(now.getTime() - warnDays * 24 * 60 * 60 * 1000);
    const closeCutoff = new Date(now.getTime() - closeAfterWarnDays * 24 * 60 * 60 * 1000);

    // 0. İlk cavab SLA müddəti keçən biletlər ("Gecikənlər") -> Support rəhbərliyinə/adminə xəbərdarlıq
    const overdueTickets = await prisma.supportTicket.findMany({
      where: {
        status: { notIn: [TICKET_STATUSES.CLOSED, 'RESOLVED'] },
        firstResponseAt: null,
        firstResponseDueAt: { not: null, lte: now },
        slaBreachNotifiedAt: null,
      },
      include: {
        assignedAdmin: { select: { id: true, name: true, email: true } },
      },
    });

    let breachedCount = 0;
    for (const ov of overdueTickets) {
      await prisma.supportTicket.update({
        where: { id: ov.id },
        data: { slaBreachNotifiedAt: now },
      });
      await recordSupportAudit({
        ticketId: ov.id,
        companyId: ov.companyId,
        action: 'SLA_FIRST_RESPONSE_BREACHED',
        performedByUser: null,
        newValues: { priority: ov.priority, firstResponseDueAt: ov.firstResponseDueAt },
      });
      try {
        notificationsService.emitToRooms(['admin'], 'ticket:sla_breach', {
          ticketId: ov.id,
          ticketNumber: ov.ticketNumber,
          subject: ov.subject,
          priority: ov.priority,
        });
      } catch {
        // non-fatal
      }
      breachedCount++;
    }

    // 1. 5 gün cavab gözləyən biletlərə xəbərdarlıq
    const ticketsToWarn = await prisma.supportTicket.findMany({
      where: {
        status: { in: [TICKET_STATUSES.ANSWERED, 'WAITING_CUSTOMER', 'WAITING_VENDOR'] },
        answeredAt: { not: null, lte: warnCutoff },
        autoCloseWarnedAt: null,
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        company: { select: { id: true, name: true } },
      },
    });

    let warnedCount = 0;
    for (const ticket of ticketsToWarn) {
      await prisma.supportTicket.update({
        where: { id: ticket.id },
        data: { autoCloseWarnedAt: now, unreadByRequester: true },
      });

      const warnMsgId = await generateUniqueId('TM', 'ticketMessage');
      const warnMessageText = `[AVTO-XƏBƏRDARLIQ]: Bu bilet "${
        ticket.ticketNumber
      }" ${warnDays} gündür "Cavablandırıldı" statusundadır və cavabınız gözlənilir. ${closeAfterWarnDays} gün ərzində cavab yazılmasa bilet avtomatik bağlanacaq.`;

      const createdMsg = await prisma.ticketMessage.create({
        data: {
          id: warnMsgId,
          ticketId: ticket.id,
          senderId: 'SYSTEM',
          senderRole: 'ADMIN',
          message: warnMessageText,
          isInternalNote: false,
        },
      });

      try {
        await notificationsService.send({
          userId: ticket.userId,
          email: ticket.user?.email,
          type: 'TICKET_AUTO_CLOSE_WARNING',
          title: `Xəbərdarlıq: #${ticket.ticketNumber} nömrəli bilet ${closeAfterWarnDays} günə bağlanacaq`,
          message: warnMessageText,
        });
        notificationsService.broadcastTicketReply(ticket.id, createdMsg, {
          ...ticket,
          autoCloseWarnedAt: now,
        });
      } catch (e) {
        console.warn('[Ticket SLA Warning notify failed]:', e.message);
      }

      warnedCount++;
    }

    // 2. Xəbərdarlıqdan 2 gün sonra cavab gəlməsə avtomatik Bağlı (CLOSED)
    const ticketsToClose = await prisma.supportTicket.findMany({
      where: {
        status: { in: [TICKET_STATUSES.ANSWERED, 'WAITING_CUSTOMER', 'WAITING_VENDOR'] },
        autoCloseWarnedAt: { not: null, lte: closeCutoff },
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        company: { select: { id: true, name: true } },
      },
    });

    let closedCount = 0;
    for (const ticket of ticketsToClose) {
      const closeReason = `Cavablandırıldı statusunda ${warnDays} gün + xəbərdarlıqdan sonra ${closeAfterWarnDays} gün ərzində cavab verilmədiyi üçün avtomatik bağlandı.`;

      const closedTicket = await prisma.supportTicket.update({
        where: { id: ticket.id },
        data: {
          status: TICKET_STATUSES.CLOSED,
          turnOwner: TURN_OWNERS.NONE,
          closedAt: now,
          autoClosed: true,
          closedByRole: 'SYSTEM',
          unreadByRequester: true,
          resolutionReason: ticket.resolutionReason || closeReason,
        },
        include: {
          user: { select: { id: true, name: true, email: true } },
          company: { select: { id: true, name: true } },
        },
      });

      const closeMsgId = await generateUniqueId('TM', 'ticketMessage');
      const closeMessageText = `[AVTO-BAĞLANMA]: ${closeReason} Əlavə sualınız varsa, köhnə biletə istinadla yeni bilet aça bilərsiniz.`;

      await prisma.ticketMessage.create({
        data: {
          id: closeMsgId,
          ticketId: ticket.id,
          senderId: 'SYSTEM',
          senderRole: 'ADMIN',
          message: closeMessageText,
          isInternalNote: false,
        },
      });

      try {
        await notificationsService.send({
          userId: ticket.userId,
          email: ticket.user?.email,
          type: 'TICKET_AUTO_CLOSED',
          title: `#${ticket.ticketNumber} nömrəli bilet avtomatik bağlandı`,
          message: closeMessageText,
        });
        notificationsService.broadcastTicketStatusChange(ticket.id, serializeTicket(closedTicket));
      } catch (e) {
        console.warn('[Ticket SLA Auto-Close notify failed]:', e.message);
      }

      closedCount++;
    }

    return { warnedCount, closedCount, breachedCount };
  }
}

export const ticketsService = new TicketsService();
export default ticketsService;
