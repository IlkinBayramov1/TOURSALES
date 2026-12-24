import prisma from '../../config/db.js';
import ApiError from '../../core/api.error.js';
import { ROLES, isAdminStaffRole } from '../../config/constants.js';
import { generateUniqueId } from '../../utils/id-generator.js';

export const ALLOWED_CHAT_STATUSES = new Set(['ACTIVE', 'BLOCKED']);
export const VENDOR_CHAT_ROLES = new Set(['OWNER', 'MANAGER']);
export const ADMIN_VIEW_AUDIT_COOLDOWN_MS = 30 * 1000;

export const getAgencyRole = (user) => String(user?.agencyRole || 'OWNER').trim().toUpperCase();

export const formatAvgResponseText = (minutes) => {
  if (minutes === null || minutes === undefined || Number.isNaN(Number(minutes))) {
    return null;
  }
  const mins = Number(minutes);
  if (mins <= 0) return null;
  if (mins <= 10) return 'Adətən bir neçə dəqiqəyə cavab verir';
  if (mins <= 45) return 'Adətən ~30 dəqiqəyə cavab verir';
  if (mins < 90) return 'Adətən 1 saata cavab verir';
  if (mins < 1440) return `Adətən ${Math.round(mins / 60)} saata cavab verir`;
  return `Adətən ${Math.max(1, Math.round(mins / 1440))} günə cavab verir`;
};

export async function recordChatAudit({
  tenantId = 'PLATFORM',
  entityName = 'Conversation',
  entityId,
  action,
  performedByUser = null,
  oldValues = null,
  newValues = null,
}) {
  try {
    const id = await generateUniqueId('AUD', 'auditLog');
    await prisma.auditLog.create({
      data: {
        id,
        tenantId: tenantId || 'PLATFORM',
        entityName,
        entityId,
        action,
        performedBy: performedByUser
          ? `${performedByUser.name || performedByUser.email || performedByUser.id} (${performedByUser.role})`
          : 'SYSTEM',
        oldValues: oldValues ? JSON.stringify(oldValues) : null,
        newValues: newValues ? JSON.stringify(newValues) : null,
      },
    });
  } catch (err) {
    console.warn('[Chat AuditLog warning]:', err.message);
  }
}

export async function assertChatParticipant(conversation, currentUser) {
  if (!currentUser) {
    throw ApiError.unauthorized('Autentifikasiya tələb olunur.');
  }

  if (isAdminStaffRole(currentUser.role)) {
    if (currentUser.role === ROLES.SUPPORT_AGENT) {
      let allowedDepts = [];
      try {
        const raw = currentUser.supportDepartments;
        allowedDepts = Array.isArray(raw) ? raw : raw ? JSON.parse(raw) : [];
      } catch {
        allowedDepts = [];
      }
      const normDepts = allowedDepts.map((d) => String(d).trim().toUpperCase()).filter(Boolean);
      const linkedTicket = await prisma.supportTicket.findFirst({
        where: {
          OR: [
            { sourceConversationId: conversation.id },
            {
              requesterType: 'CUSTOMER',
              userId: conversation.userId,
              companyId: conversation.companyId,
            },
          ],
          AND: [
            {
              OR: [
                { assignedAdminId: currentUser.id },
                ...(normDepts.length > 0
                  ? [{ department: { in: normDepts } }, { category: { in: normDepts } }]
                  : []),
              ],
            },
          ],
        },
        select: { id: true },
      });
      if (!linkedTicket) {
        throw ApiError.forbidden('Bu söhbətə yalnız əlaqəli şikayət bileti üzrə baxa bilərsiniz.');
      }
    }
    return true;
  }

  if (currentUser.role === ROLES.VENDOR) {
    const agencyRole = getAgencyRole(currentUser);
    if (!VENDOR_CHAT_ROLES.has(agencyRole)) {
      throw ApiError.forbidden('Çat bölməsinə yalnız Şirkət Sahibi (OWNER) və Menecer (MANAGER) daxil ola bilər.');
    }
    if (!currentUser.companyId || conversation.companyId !== currentUser.companyId) {
      throw ApiError.forbidden('Bu söhbət sizin şirkətə aid deyil.');
    }
    return true;
  }

  if (conversation.userId === currentUser.id) return true;
  throw ApiError.forbidden('Bu söhbətə giriş icazəniz yoxdur.');
}

export async function findCustomerBookingsForCompany(companyId, userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, phoneNumber: true },
  });

  const tourOrConditions = [];
  if (user?.email) tourOrConditions.push({ contactEmail: user.email });
  if (user?.phoneNumber) tourOrConditions.push({ contactNumber: user.phoneNumber });

  const [tourBookings, hotelBookings, customBookings] = await Promise.all([
    tourOrConditions.length > 0
      ? prisma.booking.findMany({
          where: {
            companyId,
            deletedAt: null,
            OR: tourOrConditions,
          },
          select: {
            id: true,
            tourId: true,
            status: true,
            paymentStatus: true,
            totalAmount: true,
            paidAmount: true,
            bookingDate: true,
            seats: true,
            tour: { select: { id: true, title: true, startDate: true } },
          },
          orderBy: { bookingDate: 'desc' },
          take: 15,
        })
      : Promise.resolve([]),
    prisma.hotelBooking.findMany({
      where: {
        companyId,
        deletedAt: null,
        OR: [{ userId }, ...(user?.email ? [{ primaryGuestEmail: user.email }] : [])],
      },
      select: {
        id: true,
        bookingNumber: true,
        hotelId: true,
        status: true,
        paymentStatus: true,
        totalAmount: true,
        checkInDate: true,
        checkOutDate: true,
        guestsCount: true,
        createdAt: true,
        hotel: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    prisma.customTourBooking.findMany({
      where: { companyId, userId },
      select: {
        id: true,
        bookingNumber: true,
        requestId: true,
        status: true,
        paymentStatus: true,
        totalAmount: true,
        createdAt: true,
        request: { select: { id: true, title: true, startDate: true, totalPassengers: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
  ]);

  const normalizedList = [
    ...tourBookings.map((b) => ({
      id: b.id,
      bookingNumber: b.id,
      kind: 'TOUR',
      title: b.tour?.title || 'Tur Sifarişi',
      tripDate: b.tour?.startDate || null,
      status: b.status,
      paymentStatus: b.paymentStatus,
      totalAmount: Number(b.totalAmount || 0),
      seats: b.seats || 1,
      createdAt: b.bookingDate,
    })),
    ...hotelBookings.map((hb) => ({
      id: hb.id,
      bookingNumber: hb.bookingNumber || hb.id,
      kind: 'HOTEL',
      title: hb.hotel?.name || 'Otel Rezervasiyası',
      tripDate: hb.checkInDate || null,
      status: hb.status,
      paymentStatus: hb.paymentStatus,
      totalAmount: Number(hb.totalAmount || 0),
      seats: hb.guestsCount || 1,
      createdAt: hb.createdAt,
    })),
    ...customBookings.map((cb) => ({
      id: cb.id,
      bookingNumber: cb.bookingNumber || cb.id,
      kind: 'CUSTOM_TOUR',
      title: cb.request?.title || 'Fərdi Tur Sifarişi',
      tripDate: cb.request?.startDate || null,
      status: cb.status,
      paymentStatus: cb.paymentStatus,
      totalAmount: Number(cb.totalAmount || 0),
      seats: cb.request?.totalPassengers || 1,
      createdAt: cb.createdAt,
      requestId: cb.requestId,
    })),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return { tourBookings, hotelBookings, customBookings, allBookings: normalizedList };
}

export async function getRelationshipAndContactLock(
  companyId,
  userId,
  { threadScope = 'DIRECT', contextCustomTourRequestId = null } = {}
) {
  const { allBookings } = await findCustomerBookingsForCompany(companyId, userId);

  let hasBidOnTender = false;
  let isTenderPaid = false;

  if (threadScope === 'CUSTOM_TOUR' && contextCustomTourRequestId) {
    const req = await prisma.customTourRequest.findUnique({
      where: { id: contextCustomTourRequestId },
      select: {
        id: true,
        userId: true,
        status: true,
        bids: { where: { companyId }, select: { id: true } },
      },
    });
    hasBidOnTender = Boolean(req && req.userId === userId && req.bids.length > 0);
    isTenderPaid = Boolean(req && ['PAID_CONFIRMED', 'COMPLETED'].includes(req.status));
  }

  const isBookingConfirmed = (b) => {
    const st = String(b.status || '').toUpperCase();
    const pst = String(b.paymentStatus || '').toUpperCase();
    return (
      ['CONFIRMED', 'COMPLETED', 'PARTIALLY_PAID'].includes(st) ||
      ['PAID', 'PARTIALLY_PAID'].includes(pst)
    );
  };

  const hasConfirmedBooking = allBookings.some(isBookingConfirmed);
  const contactUnlocked =
    threadScope === 'CUSTOM_TOUR' ? isTenderPaid || allBookings.some((b) => b.kind === 'CUSTOM_TOUR' && b.requestId === contextCustomTourRequestId && isBookingConfirmed(b)) : hasConfirmedBooking;

  const canVendorInitiate =
    threadScope === 'CUSTOM_TOUR' ? hasBidOnTender : allBookings.length > 0;

  return {
    allBookings,
    hasConfirmedBooking,
    contactUnlocked,
    canVendorInitiate,
    isTenderPaid,
  };
}

export async function resolveContextCardMeta({
  contextType = 'GENERAL',
  contextTourId = null,
  contextHotelId = null,
  contextBookingId = null,
  customRequest = null,
  customBid = null,
}) {
  if (contextType === 'CUSTOM_TOUR' && customRequest) {
    let destArray = [];
    try {
      destArray =
        typeof customRequest.destinations === 'string'
          ? JSON.parse(customRequest.destinations)
          : customRequest.destinations || [];
    } catch {
      destArray = [];
    }

    return {
      contextCardKey: `CUSTOM_TOUR:${customRequest.id}`,
      contextType: 'CUSTOM_TOUR',
      pinnedMetaObj: {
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
      },
    };
  }

  if (contextBookingId) {
    const booking = await prisma.booking.findUnique({
      where: { id: contextBookingId },
      select: {
        id: true,
        tourId: true,
        totalAmount: true,
        status: true,
        tour: { select: { id: true, title: true, startDate: true, images: true, price: true } },
      },
    });
    if (booking) {
      let tourImages = [];
      try {
        tourImages =
          typeof booking.tour?.images === 'string'
            ? JSON.parse(booking.tour.images)
            : booking.tour?.images || [];
      } catch {
        tourImages = [];
      }
      const img = Array.isArray(tourImages) && tourImages.length > 0 ? tourImages[0] : null;
      return {
        contextCardKey: `BOOKING:${booking.id}`,
        contextType: 'BOOKING',
        contextTourId: booking.tourId || contextTourId || null,
        pinnedMetaObj: {
          type: 'BOOKING',
          id: booking.id,
          tourId: booking.tourId || null,
          bookingNumber: booking.id,
          title: booking.tour?.title || 'Tur Sifarişi',
          amount: Number(booking.totalAmount),
          price: Number(booking.totalAmount),
          date: booking.tour?.startDate || null,
          image: img,
          imageUrl: img,
          status: booking.status,
          link: `/booking/voucher/${booking.id}`,
        },
      };
    }

    const hotelBooking = await prisma.hotelBooking.findUnique({
      where: { id: contextBookingId },
      select: {
        id: true,
        bookingNumber: true,
        hotelId: true,
        totalAmount: true,
        status: true,
        checkInDate: true,
        hotel: { select: { id: true, name: true, featuredImage: true } },
      },
    });
    if (hotelBooking) {
      return {
        contextCardKey: `BOOKING:${hotelBooking.id}`,
        contextType: 'BOOKING',
        contextHotelId: hotelBooking.hotelId || contextHotelId || null,
        pinnedMetaObj: {
          type: 'BOOKING',
          id: hotelBooking.id,
          bookingNumber: hotelBooking.bookingNumber || hotelBooking.id,
          title: hotelBooking.hotel?.name || 'Otel Rezervasiyası',
          amount: Number(hotelBooking.totalAmount),
          price: Number(hotelBooking.totalAmount),
          date: hotelBooking.checkInDate || null,
          image: hotelBooking.hotel?.featuredImage || null,
          imageUrl: hotelBooking.hotel?.featuredImage || null,
          status: hotelBooking.status,
          link: `/voucher/${hotelBooking.id}`,
        },
      };
    }
  }

  if (contextTourId) {
    const tour = await prisma.tour.findUnique({
      where: { id: contextTourId },
      select: { id: true, title: true, price: true, startDate: true, images: true },
    });
    if (tour) {
      let tourImages = [];
      try {
        tourImages = typeof tour.images === 'string' ? JSON.parse(tour.images) : tour.images || [];
      } catch {
        tourImages = [];
      }
      const img = Array.isArray(tourImages) && tourImages.length > 0 ? tourImages[0] : null;
      return {
        contextCardKey: `TOUR:${tour.id}`,
        contextType: 'TOUR',
        pinnedMetaObj: {
          type: 'TOUR',
          id: tour.id,
          title: tour.title,
          price: Number(tour.price),
          date: tour.startDate,
          image: img,
          imageUrl: img,
          link: `/tours/${tour.id}`,
        },
      };
    }
  }

  if (contextHotelId) {
    const hotel = await prisma.hotel.findUnique({
      where: { id: contextHotelId },
      select: { id: true, name: true, city: true, starRating: true, images: true, featuredImage: true },
    });
    if (hotel) {
      let hotelImages = [];
      try {
        hotelImages = typeof hotel.images === 'string' ? JSON.parse(hotel.images) : hotel.images || [];
      } catch {
        hotelImages = [];
      }
      const img =
        hotel.featuredImage || (Array.isArray(hotelImages) && hotelImages.length > 0 ? hotelImages[0] : null);
      return {
        contextCardKey: `HOTEL:${hotel.id}`,
        contextType: 'HOTEL',
        pinnedMetaObj: {
          type: 'HOTEL',
          id: hotel.id,
          title: hotel.name,
          city: hotel.city,
          stars: hotel.starRating,
          image: img,
          imageUrl: img,
          link: `/hotels/${hotel.id}`,
        },
      };
    }
  }

  return {
    contextCardKey: null,
    contextType: contextType || 'GENERAL',
    pinnedMetaObj: null,
  };
}

export async function serializeConversationsBatch(conversations, currentUser) {
  const isArray = Array.isArray(conversations);
  const list = isArray ? conversations : conversations ? [conversations] : [];
  if (list.length === 0) return conversations;

  const isAdmin = isAdminStaffRole(currentUser?.role);
  const isVendor = currentUser?.role === ROLES.VENDOR;
  const now = new Date();

  const tenderReqIds = [
    ...new Set(
      list
        .filter((c) => (c.threadScope === 'CUSTOM_TOUR' || c.contextType === 'CUSTOM_TOUR') && c.contextCustomTourRequestId)
        .map((c) => c.contextCustomTourRequestId)
    ),
  ];

  const requestMap = new Map();
  if (tenderReqIds.length > 0) {
    const requests = await prisma.customTourRequest.findMany({
      where: { id: { in: tenderReqIds } },
      select: {
        id: true,
        status: true,
        bids: { select: { id: true, companyId: true }, orderBy: { createdAt: 'asc' } },
      },
    });
    for (const r of requests) {
      requestMap.set(r.id, r);
    }
  }

  // Compute contactUnlocked per unique (companyId, userId, scope, reqId) if viewer is VENDOR or USER
  const relationshipCache = new Map();
  if (isVendor) {
    for (const c of list) {
      const scope = c.threadScope === 'CUSTOM_TOUR' || c.contextType === 'CUSTOM_TOUR' ? 'CUSTOM_TOUR' : 'DIRECT';
      const cacheKey = `${c.companyId}:${c.userId}:${scope}:${c.contextCustomTourRequestId || ''}`;
      if (!relationshipCache.has(cacheKey)) {
        const rel = await getRelationshipAndContactLock(c.companyId, c.userId, {
          threadScope: scope,
          contextCustomTourRequestId: c.contextCustomTourRequestId,
        });
        relationshipCache.set(cacheKey, rel);
      }
    }
  }

  const mapped = list.map((c) => {
    const isTender = c.threadScope === 'CUSTOM_TOUR' || c.contextType === 'CUSTOM_TOUR';
    const scope = isTender ? 'CUSTOM_TOUR' : 'DIRECT';
    const cacheKey = `${c.companyId}:${c.userId}:${scope}:${c.contextCustomTourRequestId || ''}`;
    const rel = relationshipCache.get(cacheKey);
    const contactUnlocked = isAdmin ? true : Boolean(rel?.contactUnlocked);

    let companyOut = c.company
      ? {
          id: c.company.id,
          name: c.company.name,
          logoUrl: c.company.logoUrl,
          rating: c.company.rating,
          avgChatResponseMinutes: c.company.avgChatResponseMinutes ?? null,
          avgResponseText: formatAvgResponseText(c.company.avgChatResponseMinutes),
        }
      : undefined;

    if (companyOut && !isAdmin && !isVendor && isTender && c.contextCustomTourRequestId) {
      const req = requestMap.get(c.contextCustomTourRequestId);
      if (!req || !['PAID_CONFIRMED', 'COMPLETED'].includes(req.status)) {
        const idx = req?.bids ? req.bids.findIndex((b) => b.companyId === c.companyId) : -1;
        const labelIndex = idx >= 0 ? idx + 1 : 1;
        companyOut = {
          ...companyOut,
          name: `Tərəfdaş Agentlik #${labelIndex}`,
          logoUrl: null,
        };
      }
    }

    let userOut = c.user
      ? {
          id: c.user.id,
          name: c.user.name,
          email: isAdmin || contactUnlocked ? c.user.email : null,
          phoneNumber: isAdmin || contactUnlocked ? c.user.phoneNumber : null,
        }
      : undefined;

    const normalizedStatus = c.status === 'BLOCKED' ? 'BLOCKED' : 'ACTIVE';
    const unansweredAgeMs = c.lastUnansweredUserMessageAt
      ? now.getTime() - new Date(c.lastUnansweredUserMessageAt).getTime()
      : 0;
    const isSupportSuggested24h =
      Boolean(c.supportSuggested24hAt) ||
      (normalizedStatus === 'ACTIVE' &&
        Boolean(c.lastUnansweredUserMessageAt) &&
        unansweredAgeMs >= 24 * 3600 * 1000);

    const isUnansweredByVendor =
      c.lastMessageSenderRole === 'USER' ||
      Boolean(c.lastUnansweredUserMessageAt) ||
      (c.unreadCountVendor || 0) > 0;

    return {
      ...c,
      threadScope: scope,
      status: normalizedStatus,
      contactUnlocked,
      isUnansweredByVendor,
      isSupportSuggested24h,
      company: companyOut,
      user: userOut,
    };
  });

  return isArray ? mapped : mapped[0];
}
