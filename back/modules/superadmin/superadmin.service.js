import prisma from '../../config/db.js';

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
      subscriptionPaymentSum,
      pendingPayoutSum,
      pendingPayoutsCount,
      pendingCompaniesCount,
      transactions,
      subPayments,
      recentSixMonthTx,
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
          type: 'TICKET_SALE',
          status: 'Completed'
        },
        _sum: { commission: true, amount: true }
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
          type: 'TICKET_SALE',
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
          type: 'TICKET_SALE',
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

    const totalTurnover = Number(Number(ticketSaleAggregate._sum.amount || 0).toFixed(2));
    const totalCommissionsEarned = Number(Number(ticketSaleAggregate._sum.commission || 0).toFixed(2));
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
      const gmv = Number(inMonth.reduce((sum, t) => sum + Number(t.amount || 0), 0).toFixed(2));
      const commission = Number(inMonth.reduce((sum, t) => sum + Number(t.commission || 0), 0).toFixed(2));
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
        { entityName: { contains: q } },
        { entityId: { contains: q } },
        { performedBy: { contains: q } },
        { action: { contains: q } }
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
}

export const superAdminService = new SuperAdminService();
export default superAdminService;
