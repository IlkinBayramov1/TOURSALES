import { adminAxiosClient } from '../../shared/api/adminAxiosClient';
import { ADMIN_ENDPOINTS } from '../../shared/api/adminEndpoints';
import { PlatformFinancialSummary, PayoutRequest, LedgerEntry } from '@toursales/types';

export interface AdminPayoutItem extends PayoutRequest {
  payoutDate?: string;
  createdAt?: string;
}

export const financeAuditApi = {
  getSummary: async (): Promise<PlatformFinancialSummary> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.FINANCE.SUMMARY);
    const raw = res.data?.data ?? res.data ?? {};
    return {
      totalTurnover: Number(raw.totalTurnover ?? 0),
      totalCommissions: Number(raw.totalCommissions ?? 0),
      totalPayouts: Number(raw.totalPayouts ?? 0),
      pendingPayoutsCount: Number(raw.pendingPayoutsCount ?? 0),
      isLedgerBalanced: Boolean(raw.isLedgerBalanced ?? true),
      currency: raw.currency || 'AZN',
    };
  },

  getPayouts: async (): Promise<AdminPayoutItem[]> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.FINANCE.PAYOUTS);
    const raw = res.data?.data ?? res.data;
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : Array.isArray(raw?.payouts) ? raw.payouts : [];
    return list.map((p: any) => ({
      ...p,
      amount: Number(p.amount ?? 0),
      currency: p.currency || 'AZN',
      requestedAt: p.requestedAt || p.payoutDate || p.createdAt,
    }));
  },

  getLedger: async (): Promise<LedgerEntry[]> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.FINANCE.LEDGER);
    const raw = res.data?.data ?? res.data;
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : Array.isArray(raw?.entries) ? raw.entries : [];
    return list.map((l: any) => ({
      ...l,
      debit: Number(l.debit ?? 0),
      credit: Number(l.credit ?? 0),
      currency: l.currency || 'AZN',
    }));
  },

  approvePayout: async (id: string): Promise<void> => {
    await adminAxiosClient.post(ADMIN_ENDPOINTS.FINANCE.APPROVE_PAYOUT(id));
  },

  rejectPayout: async (id: string, reason: string): Promise<void> => {
    await adminAxiosClient.post(ADMIN_ENDPOINTS.FINANCE.REJECT_PAYOUT(id), { reason });
  },
};
