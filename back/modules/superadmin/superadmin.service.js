import prisma from '../../config/db.js';
import ApiError from '../../core/api.error.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import { toursService } from '../tours/tours.service.js';
import seatService, { parseVendorHoldSeats, computeOccupiedSeatsCount } from '../tours/seat.service.js';
import { attachUsersToBookings } from '../bookings/bookings.service.js';
import { OCCUPYING_BOOKING_STATUSES } from '../../config/vehicles.js';

const SALES_TYPES = ['TICKET_SALE', 'TICKET_SALE_DEPOSIT', 'TICKET_SALE_BALANCE', 'HOTEL_SALE', 'CUSTOM_TOUR_SALE'];
const ALLOWED_CUSTOM_TOUR_STATUSES = [
  'OPEN_FOR_BIDS',
  'BIDS_REVIEW',
  'ACCEPTED',
  'PAID_CONFIRMED',
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
];

const safeJsonArray = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

class SuperAdminService {
  async getDashboardStats() {
    const now = new Date();
    const currentYear = now.getFullYear();
    const startDate = new Date(`${currentYear}-01-01T00:00:00.000Z`);
    const endDate = new Date(`${currentYear}-12-31T23:59:59.999Z`);
    const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1, 0, 0, 0, 0);

    // Bütün statistik sorğuları paralel icra edirik
    const [
      companyStatuses,
      totalCustomers,
      totalActiveTours,
      totalBookings,
      ticketSaleAggregate,
      refundRows,
      subscriptionPaymentSum,
      pendingPayoutSum,
      pendingPayoutsCount,
      pendingCompaniesCount,
      transactions,
      refundsThisYear,
      subPayments,
      recentSixMonthTx,
      recentSixMonthRefunds,
      bookingsByCompany
    ] = await Promise.all([
      prisma.company.groupBy({
        by: ['status'],
        where: { deletedAt: null },
        _count: { id: true }
      }),
      prisma.user.count({
        where: { role: 'User', deletedAt: null }
      }),
      prisma.tour.count({
        where: { status: 'Active', deletedAt: null }
      }),
      prisma.booking.count({
        where: { deletedAt: null }
      }),
      prisma.transaction.aggregate({
        where: {
          type: { in: SALES_TYPES },
          status: 'Completed'
        },
        _sum: { commission: true, amount: true }
      }),
      prisma.transaction.findMany({
        where: {
          type: 'REFUND',
          status: 'Completed'
        },
        select: {
          amount: true,
          commission: true
        }
      }),
      prisma.subscriptionPayment.aggregate({
        where: { status: 'Paid' },
        _sum: { amount: true }
      }),
      prisma.payout.aggregate({
        where: { status: 'Pending' },
        _sum: { amount: true }
      }),
      prisma.payout.count({
        where: { status: 'Pending' }
      }),
      prisma.company.count({
        where: { status: 'Pending', deletedAt: null }
      }),
      prisma.transaction.findMany({
        where: {
          type: { in: SALES_TYPES },
          status: 'Completed',
          createdAt: { gte: startDate, lte: endDate }
        },
        select: {
          commission: true,
          amount: true,
          createdAt: true
        }
      }),
      prisma.transaction.findMany({
        where: {
          type: 'REFUND',
          status: 'Completed',
          createdAt: { gte: startDate, lte: endDate }
        },
        select: {
          commission: true,
          amount: true,
          createdAt: true
        }
      }),
      prisma.subscriptionPayment.findMany({
        where: {
          status: 'Paid',
          paymentDate: { gte: startDate, lte: endDate }
        },
        select: {
          amount: true,
          paymentDate: true
        }
      }),
      prisma.transaction.findMany({
        where: {
          type: { in: SALES_TYPES },
          status: 'Completed',
          createdAt: { gte: sixMonthsAgo }
        },
        select: {
          amount: true,
          commission: true,
          createdAt: true
        }
      }),
      prisma.transaction.findMany({
        where: {
          type: 'REFUND',
          status: 'Completed',
          createdAt: { gte: sixMonthsAgo }
        },
        select: {
          amount: true,
          commission: true,
          createdAt: true
        }
      }),
      prisma.booking.groupBy({
        by: ['companyId'],
        where: { deletedAt: null, status: { not: 'CANCELLED' } },
        _count: { id: true },
        _sum: { totalAmount: true },
        orderBy: { _count: { id: 'desc' } },
        take: 5
      })
    ]);

    const companyStats = {
      Active: 0,
      Pending: 0,
      Suspended: 0,
      Total: 0
    };

    companyStatuses.forEach((statusGroup) => {
      if (statusGroup.status === 'Active') companyStats.Active = statusGroup._count.id;
      if (statusGroup.status === 'Pending') companyStats.Pending = statusGroup._count.id;
      if (statusGroup.status === 'Suspended') companyStats.Suspended = statusGroup._count.id;
      companyStats.Total += statusGroup._count.id;
    });

    const grossSales = Number(ticketSaleAggregate._sum.amount || 0);
    const totalRefunds = refundRows.reduce((sum, r) => sum + Math.abs(Number(r.amount || 0)), 0);
    const totalRefundCommissions = refundRows.reduce((sum, r) => sum + Math.abs(Number(r.commission || 0)), 0);
    const totalTurnover = Math.max(0, Number((grossSales - totalRefunds).toFixed(2)));
    const totalCommissionsEarned = Math.max(
      0,
      Number((Number(ticketSaleAggregate._sum.commission || 0) - totalRefundCommissions).toFixed(2))
    );
    const totalSubscriptionsEarned = Number(Number(subscriptionPaymentSum._sum.amount || 0).toFixed(2));
    const totalPendingPayoutAmount = Number(Number(pendingPayoutSum._sum.amount || 0).toFixed(2));

    const monthsAz = [
      'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'İyun',
      'İyul', 'Avqust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr'
    ];
    const shortMonthsAz = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'İyn', 'İyl', 'Avq', 'Sen', 'Okt', 'Noy', 'Dek'];

    const monthlyRevenue = Array(12).fill(0).map((_, i) => ({
      month: monthsAz[i],
      commissionRevenue: 0,
      subscriptionRevenue: 0,
      totalRevenue: 0
    }));

    transactions.forEach((tx) => {
      const monthIndex = new Date(tx.createdAt).getMonth();
      const comm = Number(tx.commission || 0);
      monthlyRevenue[monthIndex].commissionRevenue = Number((monthlyRevenue[monthIndex].commissionRevenue + comm).toFixed(2));
      monthlyRevenue[monthIndex].totalRevenue = Number((monthlyRevenue[monthIndex].totalRevenue + comm).toFixed(2));
    });

    refundsThisYear.forEach((rf) => {
      const monthIndex = new Date(rf.createdAt).getMonth();
      const comm = Math.abs(Number(rf.commission || 0));
      monthlyRevenue[monthIndex].commissionRevenue = Math.max(
        0,
        Number((monthlyRevenue[monthIndex].commissionRevenue - comm).toFixed(2))
      );
      monthlyRevenue[monthIndex].totalRevenue = Math.max(
        0,
        Number((monthlyRevenue[monthIndex].totalRevenue - comm).toFixed(2))
      );
    });

    subPayments.forEach((sp) => {
      const monthIndex = new Date(sp.paymentDate).getMonth();
      const amt = Number(sp.amount || 0);
      monthlyRevenue[monthIndex].subscriptionRevenue = Number((monthlyRevenue[monthIndex].subscriptionRevenue + amt).toFixed(2));
      monthlyRevenue[monthIndex].totalRevenue = Number((monthlyRevenue[monthIndex].totalRevenue + amt).toFixed(2));
    });

    // Son 6 ay üzrə GMV və Komissiya seriyası
    const monthlySeries = [];
    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const m = d.getMonth();
      const y = d.getFullYear();
      const inMonth = recentSixMonthTx.filter((t) => {
        const dt = new Date(t.createdAt);
        return dt.getMonth() === m && dt.getFullYear() === y;
      });
      const refundsInMonth = recentSixMonthRefunds.filter((r) => {
        const dt = new Date(r.createdAt);
        return dt.getMonth() === m && dt.getFullYear() === y;
      });
      const grossGmv = inMonth.reduce((sum, t) => sum + Number(t.amount || 0), 0);
      const refundGmv = refundsInMonth.reduce((sum, r) => sum + Math.abs(Number(r.amount || 0)), 0);
      const grossComm = inMonth.reduce((sum, t) => sum + Number(t.commission || 0), 0);
      const refundComm = refundsInMonth.reduce((sum, r) => sum + Math.abs(Number(r.commission || 0)), 0);

      const gmv = Math.max(0, Number((grossGmv - refundGmv).toFixed(2)));
      const commission = Math.max(0, Number((grossComm - refundComm).toFixed(2)));
      monthlySeries.push({
        month: `${shortMonthsAz[m]} ${y}`,
        label: shortMonthsAz[m],
        gmv,
        commission
      });
    }

    // Top 5 Tur Operatoru (real sifariş sayına görə)
    const topCompanyIds = bookingsByCompany.map((b) => b.companyId).filter(Boolean);
    const topCompanyRows = topCompanyIds.length > 0
      ? await prisma.company.findMany({
          where: { id: { in: topCompanyIds }, deletedAt: null },
          select: { id: true, name: true, status: true, logoUrl: true }
        })
      : [];
    const companyMap = new Map(topCompanyRows.map((c) => [c.id, c]));

    const topOperators = bookingsByCompany.map((row) => {
      const comp = companyMap.get(row.companyId);
      return {
        id: row.companyId,
        name: comp?.name || 'Naməlum Operator',
        status: comp?.status || 'Active',
        logoUrl: comp?.logoUrl || null,
        bookingCount: row._count.id,
        totalVolume: Number(Number(row._sum.totalAmount || 0).toFixed(2))
      };
    });

    return {
      companyStats,
      totalCustomers,
      totalActiveTours,
      totalBookings,
      totalTurnover,
      totalCommission: totalCommissionsEarned,
      pendingCompaniesCount,
      pendingPayoutsCount,
      pendingPayoutsAmount: totalPendingPayoutAmount,
      financeSummary: {
        totalCommissionsEarned,
        totalSubscriptionsEarned,
        totalPendingPayoutAmount,
        totalPlatformEarnings: Number((totalCommissionsEarned + totalSubscriptionsEarned).toFixed(2))
      },
      pendingRequests: {
        pendingPayoutsCount,
        pendingCompaniesCount
      },
      monthlyRevenue,
      monthlySeries,
      topOperators
    };
  }

  async getAuditLogs(filters = {}) {
    const { entity, action, search, page = 1, limit = 50 } = filters;
    const take = Math.min(200, Math.max(1, Number(limit) || 50));
    const currentPage = Math.max(1, Number(page) || 1);
    const skip = (currentPage - 1) * take;

    const where = {};
    if (entity) where.entityName = String(entity).trim();
    if (action) where.action = String(action).trim();
    if (search) {
      const q = String(search).trim();
      where.OR = [
        { entityName: { contains: q, mode: 'insensitive' } },
        { entityId: { contains: q, mode: 'insensitive' } },
        { performedBy: { contains: q, mode: 'insensitive' } },
        { action: { contains: q, mode: 'insensitive' } }
      ];
    }

    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take
      }),
      prisma.auditLog.count({ where })
    ]);

    return {
      items,
      pagination: {
        page: currentPage,
        limit: take,
        total,
        totalPages: Math.max(1, Math.ceil(total / take))
      }
    };
  }

  async getCustomTours(query = {}) {
    const { status, type, search, page = 1, limit = 20 } = query;
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const currentPage = Math.max(1, Number(page) || 1);
    const skip = (currentPage - 1) * take;

    const where = {};
    if (status && status !== 'ALL') where.status = String(status).trim();
    if (type && type !== 'ALL') where.type = String(type).trim();
    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { requestNumber: { contains: q, mode: 'insensitive' } },
        { title: { contains: q, mode: 'insensitive' } },
        { destinations: { contains: q, mode: 'insensitive' } },
        { user: { name: { contains: q, mode: 'insensitive' } } },
        { user: { email: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const [rows, total] = await Promise.all([
      prisma.customTourRequest.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              phoneNumber: true,
              status: true,
            },
          },
          bids: {
            include: {
              company: {
                select: { id: true, name: true, logoUrl: true, rating: true },
              },
            },
            orderBy: { createdAt: 'desc' },
          },
          booking: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      prisma.customTourRequest.count({ where }),
    ]);

    const items = rows.map((r) => {
      const acceptedBidRaw =
        r.bids.find((b) => b.id === r.acceptedBidId || b.status === 'ACCEPTED') || null;
      return {
        ...r,
        destinations: safeJsonArray(r.destinations),
        attractions: safeJsonArray(r.attractions),
        budgetMin: r.budgetMin !== null && r.budgetMin !== undefined ? Number(r.budgetMin) : null,
        budgetMax: r.budgetMax !== null && r.budgetMax !== undefined ? Number(r.budgetMax) : null,
        bidsCount: r.bidsCount ?? r.bids.length,
        acceptedBid: acceptedBidRaw
          ? {
              ...acceptedBidRaw,
              offeredPrice: Number(acceptedBidRaw.offeredPrice),
              pricePerPerson: Number(acceptedBidRaw.pricePerPerson),
              includedServices: safeJsonArray(acceptedBidRaw.includedServices),
              excludedServices: safeJsonArray(acceptedBidRaw.excludedServices),
            }
          : null,
        booking: r.booking
          ? {
              ...r.booking,
              totalAmount: Number(r.booking.totalAmount),
              paidAmount: Number(r.booking.paidAmount),
              balanceAmount: Number(r.booking.balanceAmount),
            }
          : null,
      };
    });

    return {
      items,
      pagination: {
        page: currentPage,
        limit: take,
        total,
        totalPages: Math.max(1, Math.ceil(total / take)),
      },
    };
  }

  async getCustomTourById(id) {
    const request = await prisma.customTourRequest.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phoneNumber: true,
            status: true,
            loyaltyPoints: true,
          },
        },
        bids: {
          include: {
            company: {
              select: {
                id: true,
                name: true,
                logoUrl: true,
                email: true,
                phoneNumber: true,
                rating: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        booking: true,
      },
    });

    if (!request) {
      throw ApiError.notFound('Fərdi tur sorğusu tapılmadı.');
    }

    const conversationsRaw = await prisma.conversation.findMany({
      where: { contextCustomTourRequestId: id },
      include: {
        user: { select: { id: true, name: true, email: true, phoneNumber: true } },
        company: { select: { id: true, name: true, logoUrl: true } },
        _count: { select: { messages: true } },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { lastMessageAt: 'desc' },
    });

    const conversations = conversationsRaw.map((c) => ({
      ...c,
      messagesCount: c._count?.messages ?? 0,
      lastMessage: c.messages?.[0] || null,
    }));

    return {
      ...request,
      destinations: safeJsonArray(request.destinations),
      attractions: safeJsonArray(request.attractions),
      budgetMin:
        request.budgetMin !== null && request.budgetMin !== undefined
          ? Number(request.budgetMin)
          : null,
      budgetMax:
        request.budgetMax !== null && request.budgetMax !== undefined
          ? Number(request.budgetMax)
          : null,
      bids: request.bids.map((b) => ({
        ...b,
        offeredPrice: Number(b.offeredPrice),
        pricePerPerson: Number(b.pricePerPerson),
        includedServices: safeJsonArray(b.includedServices),
        excludedServices: safeJsonArray(b.excludedServices),
      })),
      booking: request.booking
        ? {
            ...request.booking,
            totalAmount: Number(request.booking.totalAmount),
            paidAmount: Number(request.booking.paidAmount),
            balanceAmount: Number(request.booking.balanceAmount),
          }
        : null,
      conversations,
    };
  }

  async updateCustomTourStatus(id, status, reason, adminId) {
    const normalizedStatus = String(status || '').trim().toUpperCase();
    if (!ALLOWED_CUSTOM_TOUR_STATUSES.includes(normalizedStatus)) {
      throw ApiError.badRequest('Keçərsiz fərdi tur statusu.');
    }

    const existing = await prisma.customTourRequest.findUnique({
      where: { id },
    });

    if (!existing) {
      throw ApiError.notFound('Fərdi tur sorğusu tapılmadı.');
    }

    const updated = await prisma.customTourRequest.update({
      where: { id },
      data: { status: normalizedStatus },
    });

    await prisma.auditLog.create({
      data: {
        id: await generateUniqueId('AUD', 'auditLog'),
        tenantId: null,
        entityName: 'CustomTourRequest',
        entityId: id,
        action: 'UPDATE_CUSTOM_TOUR_STATUS',
        performedBy: adminId || 'SuperAdmin',
        oldValues: JSON.stringify({ status: existing.status }),
        newValues: JSON.stringify({ status: normalizedStatus, reason: reason || null }),
      },
    }).catch((err) => console.error('[AuditLog] CustomTourRequest status update error:', err));

    return updated;
  }

  async getConversations(query = {}) {
    const {
      contextType,
      status,
      companyId,
      contextCustomTourRequestId,
      search,
      page = 1,
      limit = 20,
    } = query;
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const currentPage = Math.max(1, Number(page) || 1);
    const skip = (currentPage - 1) * take;

    const where = {};
    if (contextType && contextType !== 'ALL') where.contextType = String(contextType).trim();
    if (status && status !== 'ALL') {
      if (status === 'HAS_TICKET') {
        where.sourceTickets = { some: {} };
      } else {
        where.status = String(status).trim().toUpperCase();
      }
    }
    if (companyId) where.companyId = String(companyId).trim();
    if (contextCustomTourRequestId) {
      where.contextCustomTourRequestId = String(contextCustomTourRequestId).trim();
    }
    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { id: { contains: q, mode: 'insensitive' } },
        { lastMessageText: { contains: q, mode: 'insensitive' } },
        { user: { name: { contains: q, mode: 'insensitive' } } },
        { user: { email: { contains: q, mode: 'insensitive' } } },
        { company: { name: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.conversation.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, email: true, phoneNumber: true } },
          company: { select: { id: true, name: true, logoUrl: true } },
          sourceTickets: {
            select: { id: true, ticketNumber: true, status: true, subject: true },
            orderBy: { createdAt: 'desc' },
            take: 3,
          },
          _count: { select: { messages: true, sourceTickets: true } },
        },
        orderBy: { lastMessageAt: 'desc' },
        skip,
        take,
      }),
      prisma.conversation.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page: currentPage,
        limit: take,
        total,
        totalPages: Math.max(1, Math.ceil(total / take)),
      },
    };
  }

  async getTourById(id) {
    const tour = await prisma.tour.findFirst({
      where: { id, deletedAt: null },
      include: {
        regions: { orderBy: { sortOrder: 'asc' } },
        reviews: { select: { rating: true } },
        company: {
          select: {
            id: true,
            name: true,
            legalName: true,
            logoUrl: true,
            rating: true,
            phoneNumber: true,
            email: true,
            city: true,
            voen: true,
            status: true,
          },
        },
        guide: {
          select: { id: true, name: true, email: true, phoneNumber: true, agencyRole: true },
        },
        bookings: {
          where: { deletedAt: null },
          include: {
            transactions: { orderBy: { createdAt: 'desc' } },
          },
          orderBy: { bookingDate: 'desc' },
        },
      },
    });

    if (!tour) {
      throw ApiError.notFound('Tur tapılmadı.');
    }

    const confirmedBookings = tour.bookings.filter(
      (b) => String(b.status || '').toUpperCase() === 'CONFIRMED'
    );
    const occupyingStatusSet = new Set(OCCUPYING_BOOKING_STATUSES);
    const occupyingBookings = tour.bookings.filter((b) =>
      occupyingStatusSet.has(String(b.status || '').toUpperCase())
    );
    const soldSeats = computeOccupiedSeatsCount(occupyingBookings);
    const dynamicPrice = toursService.calculateDynamicPrice(tour, soldSeats);
    const formattedTour = toursService._formatTourForClient(
      { ...tour, bookings: occupyingBookings },
      soldSeats,
      dynamicPrice
    );

    const [enrichedBookings, seatMatrix] = await Promise.all([
      attachUsersToBookings(tour.bookings),
      seatService.getSeatMatrix(id),
    ]);

    const seatPassengerMap = new Map();
    const manifest = [];
    const activeStatuses = new Set(OCCUPYING_BOOKING_STATUSES);

    for (const b of enrichedBookings) {
      const bStatus = String(b.status || '').toUpperCase();
      for (const p of b.passengers || []) {
        if (activeStatuses.has(bStatus)) {
          seatPassengerMap.set(Number(p.seatNumber), {
            bookingId: b.id,
            bookingStatus: b.status,
            paymentStatus: b.paymentStatus,
            fullName: p.fullName,
            phone: p.phone,
            finCode: p.finCode,
            isCheckedIn: p.isCheckedIn,
          });
        }
        manifest.push({
          seatNumber: p.seatNumber,
          fullName: p.fullName,
          phone: p.phone,
          finCode: p.finCode,
          isCheckedIn: p.isCheckedIn,
          bookingId: b.id,
          bookingStatus: b.status,
          paymentStatus: b.paymentStatus,
          userId: b.user?.id || null,
          isVendorHold: false,
        });
      }
    }

    const holds = parseVendorHoldSeats(tour.vendorHoldSeats);
    for (const h of holds) {
      manifest.push({
        seatNumber: h.seatNumber,
        fullName: `Xidməti Yer (${h.reason || 'Agentlik'})`,
        phone: '',
        finCode: '',
        isCheckedIn: false,
        bookingId: null,
        bookingStatus: 'VENDOR_HOLD',
        paymentStatus: null,
        userId: null,
        isVendorHold: true,
        holdReason: h.reason || 'Xidməti Yer',
      });
    }

    manifest.sort((a, b) => Number(a.seatNumber || 0) - Number(b.seatNumber || 0));

    const enrichedSeatRows = seatMatrix
      ? (seatMatrix.seats || seatMatrix.matrix || []).map((s) => {
          const occupant = seatPassengerMap.get(s.seatNumber);
          return occupant ? { ...s, occupant } : s;
        })
      : [];

    const enrichedSeatMatrix = seatMatrix
      ? {
          ...seatMatrix,
          seatLayout: seatMatrix.seatLayout || formattedTour.seatLayout,
          vehicleLabel: seatMatrix.vehicleLabel || formattedTour.vehicleLabel,
          vendorHoldSeats: holds,
          seats: enrichedSeatRows,
          matrix: enrichedSeatRows,
        }
      : null;

    const totalRevenue = confirmedBookings.reduce((sum, b) => sum + Number(b.totalAmount || 0), 0);
    const paidTotal = tour.bookings
      .filter((b) => String(b.status || '').toUpperCase() !== 'CANCELLED')
      .reduce((sum, b) => sum + Number(b.paidAmount || 0), 0);
    const remainingTotal = tour.bookings
      .filter((b) => String(b.status || '').toUpperCase() !== 'CANCELLED')
      .reduce(
        (sum, b) =>
          sum +
          Number(
            b.remainingAmount !== null && b.remainingAmount !== undefined
              ? b.remainingAmount
              : Math.max(0, Number(b.totalAmount || 0) - Number(b.paidAmount || 0))
          ),
        0
      );
    const confirmedPassengers = enrichedBookings
      .filter((b) => String(b.status || '').toUpperCase() === 'CONFIRMED')
      .flatMap((b) => b.passengers || []);

    return {
      tour: {
        ...formattedTour,
        company: tour.company || formattedTour.company,
      },
      bookings: enrichedBookings,
      manifest,
      seatMatrix: enrichedSeatMatrix,
      stats: {
        totalBookingsCount: enrichedBookings.length,
        confirmedCount: confirmedBookings.length,
        partialCount: enrichedBookings.filter(
          (b) => b.paymentStatus === 'PARTIALLY_PAID' || b.status === 'PARTIALLY_PAID'
        ).length,
        pendingCount: enrichedBookings.filter((b) => b.status === 'PENDING').length,
        cancelledCount: enrichedBookings.filter((b) => b.status === 'CANCELLED').length,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        paidTotal: Math.round(paidTotal * 100) / 100,
        remainingTotal: Math.round(remainingTotal * 100) / 100,
        checkedInPassengers: confirmedPassengers.filter((p) => p.isCheckedIn).length,
        totalConfirmedPassengers: confirmedPassengers.length,
      },
    };
  }

  async getBookingById(id) {
    const booking = await prisma.booking.findFirst({
      where: { id, deletedAt: null },
      include: {
        tour: {
          include: {
            guide: {
              select: { id: true, name: true, email: true, phoneNumber: true },
            },
          },
        },
        company: {
          select: {
            id: true,
            name: true,
            legalName: true,
            logoUrl: true,
            phoneNumber: true,
            email: true,
            voen: true,
          },
        },
        transactions: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (!booking) {
      throw ApiError.notFound('Rezervasiya tapılmadı.');
    }

    const [enriched] = await attachUsersToBookings([booking]);
    return enriched;
  }
}

export const superAdminService = new SuperAdminService();
export default superAdminService;
