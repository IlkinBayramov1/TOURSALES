import { adminAxiosClient } from '../../shared/api/adminAxiosClient';
import { ADMIN_ENDPOINTS } from '../../shared/api/adminEndpoints';

export interface MonthlyRevenuePoint {
  month: string;
  totalRevenue: number;
  commissionRevenue: number;
  subscriptionRevenue: number;
}

export interface TopOperatorItem {
  id: string;
  name: string;
  status: string;
  commissionRate?: number;
  toursCount?: number;
  email?: string;
}

export interface AdminStats {
  totalPlatformEarnings: number;
  totalCommissions: number;
  totalSubscriptionsEarned: number;
  activeCompanies: number;
  totalCompanies: number;
  pendingVerifications: number;
  totalTours: number;
  totalCustomers: number;
  pendingPayoutsCount: number;
  pendingPayoutsAmount: number;
  monthlySeries: MonthlyRevenuePoint[];
  topOperators: TopOperatorItem[];
  currency: string;
}

export const adminDashboardApi = {
  getStats: async (): Promise<AdminStats> => {
    const [dashRes, compRes] = await Promise.all([
      adminAxiosClient.get(ADMIN_ENDPOINTS.DASHBOARD.STATS),
      adminAxiosClient.get(ADMIN_ENDPOINTS.COMPANIES.LIST, { params: { limit: 5 } }).catch(() => null),
    ]);

    const raw = dashRes.data?.data || dashRes.data || {};
    const compRaw = compRes?.data?.data || compRes?.data || [];
    const companiesList: any[] = Array.isArray(compRaw)
      ? compRaw
      : Array.isArray(compRaw?.companies)
      ? compRaw.companies
      : [];

    const monthlySeries: MonthlyRevenuePoint[] = Array.isArray(raw.monthlyRevenue)
      ? raw.monthlyRevenue.map((m: any) => ({
          month: String(m.month || ''),
          totalRevenue: Number(m.totalRevenue ?? 0),
          commissionRevenue: Number(m.commissionRevenue ?? 0),
          subscriptionRevenue: Number(m.subscriptionRevenue ?? 0),
        }))
      : [];

    const topOperators: TopOperatorItem[] = Array.isArray(raw.topOperators)
      ? raw.topOperators
      : companiesList.slice(0, 5).map((c: any) => ({
          id: c.id,
          name: c.name,
          status: c.status || 'Pending',
          commissionRate: Number(c.commissionRate ?? 10),
          toursCount: Number(c._count?.tours ?? c.toursCount ?? 0),
          email: c.email,
        }));

    return {
      totalPlatformEarnings: Number(raw.financeSummary?.totalPlatformEarnings ?? 0),
      totalCommissions: Number(raw.financeSummary?.totalCommissionsEarned ?? 0),
      totalSubscriptionsEarned: Number(raw.financeSummary?.totalSubscriptionsEarned ?? 0),
      activeCompanies: Number(raw.companyStats?.Active ?? 0),
      totalCompanies: Number(raw.companyStats?.Total ?? 0),
      pendingVerifications: Number(raw.pendingRequests?.pendingCompaniesCount ?? 0),
      totalTours: Number(raw.totalActiveTours ?? 0),
      totalCustomers: Number(raw.totalCustomers ?? 0),
      pendingPayoutsCount: Number(raw.pendingRequests?.pendingPayoutsCount ?? 0),
      pendingPayoutsAmount: Number(raw.financeSummary?.totalPendingPayoutAmount ?? 0),
      monthlySeries,
      topOperators,
      currency: 'AZN',
    };
  },
};
