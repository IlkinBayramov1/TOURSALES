import { adminAxiosClient } from '../../shared/api/adminAxiosClient';
import { ADMIN_ENDPOINTS } from '../../shared/api/adminEndpoints';
import { SubscriptionPlan } from '@toursales/types';

export interface AdminPlanPayload {
  name: string;
  description?: string;
  monthlyPrice: number;
  domesticCommission: number;
  foreignCommission: number;
  maxTours: number;
  maxMembers: number;
  maxPromos: number;
  maxApiKeys: number;
  adDiscountPercent: number;
  yearlyDiscountPercent: number;
  canUseTeamRBAC: boolean;
  canUsePromos: boolean;
  canUseTenderBoard: boolean;
  canUseYieldAnalytics: boolean;
  canExportManifest: boolean;
  canExportEQaime: boolean;
  allowInstantPayout: boolean;
  isPopular: boolean;
  isActive?: boolean;
  sortOrder?: number;
  autoSyncFeatures?: boolean;
  features: string[];
}

export interface AdminPlanItem extends SubscriptionPlan {
  description?: string | null;
  domesticCommission: number;
  foreignCommission: number;
  maxMembers: number;
  maxPromos: number;
  maxApiKeys: number;
  adDiscountPercent: number;
  yearlyDiscountPercent: number;
  canUseTeamRBAC: boolean;
  canUsePromos: boolean;
  canUseTenderBoard: boolean;
  canUseYieldAnalytics: boolean;
  canExportManifest: boolean;
  canExportEQaime: boolean;
  allowInstantPayout: boolean;
  isPopular: boolean;
  isActive: boolean;
  sortOrder: number;
  activeSubscribersCount: number;
  autoSyncFeatures?: boolean;
}

export type SubscriptionInvoiceType = 'SUBSCRIPTION' | 'WALLET_TOPUP';
export type SubscriptionInvoiceStatus = 'Pending' | 'Paid' | 'Rejected' | 'Overdue' | 'Cancelled' | string;

export interface AdminSubscriptionInvoice {
  id: string;
  invoiceNumber: string;
  companyId: string;
  companyName: string;
  companyVoen?: string | null;
  companyEmail?: string | null;
  type: SubscriptionInvoiceType | string;
  planId?: string | null;
  planName?: string | null;
  amount: number;
  currency: string;
  paymentMethod: string;
  billingCycle: string;
  proofUrl?: string | null;
  paymentReference?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  rejectedReason?: string | null;
  paymentDate: string;
  dueDate?: string | null;
  status: SubscriptionInvoiceStatus;
}

export interface AdminInvoicesCounts {
  pending: number;
  paid: number;
  rejected: number;
  total: number;
}

export interface AdminInvoicesResponse {
  invoices: AdminSubscriptionInvoice[];
  counts: AdminInvoicesCounts;
}

export interface GetAdminInvoicesParams {
  status?: string;
  type?: string;
  search?: string;
  companyId?: string;
}

export interface AdminSubscriberItem {
  companyId: string;
  companyName: string;
  voen?: string | null;
  email?: string | null;
  status: string;
  planId: string | null;
  planName: string;
  billingCycle: string;
  nextBillingDate?: string | null;
  autoRenewSubscription?: boolean;
  availableBalance: number;
  frozenBalance: number;
  pendingInvoicesCount: number;
  delayStatus?: string;
}

export interface AssignCompanyPlanPayload {
  companyId: string;
  planId: string | null;
  billingCycle: 'MONTHLY' | 'YEARLY';
  reason?: string;
}

function normalizePlan(raw: any): AdminPlanItem {
  let features: string[] = [];
  if (Array.isArray(raw?.features)) {
    features = raw.features.map(String);
  } else if (typeof raw?.features === 'string') {
    try {
      const parsed = JSON.parse(raw.features);
      if (Array.isArray(parsed)) features = parsed.map(String);
    } catch {
      features = raw.features.split('\n').map((s: string) => s.trim()).filter(Boolean);
    }
  }
  const domestic = Number(raw?.domesticCommission ?? raw?.commissionRate ?? 0);
  const foreign = Number(raw?.foreignCommission ?? domestic);
  const ent = raw?.entitlements || {};
  const quotas = ent?.quotas || {};

  return {
    ...raw,
    description: raw?.description ?? null,
    monthlyPrice: Number(raw?.monthlyPrice ?? 0),
    domesticCommission: domestic,
    foreignCommission: foreign,
    commissionRate: domestic,
    maxTours: Number(raw?.maxTours ?? quotas.maxTours ?? 5),
    maxMembers: Number(raw?.maxMembers ?? quotas.maxMembers ?? 1),
    maxPromos: Number(raw?.maxPromos ?? quotas.maxPromos ?? 2),
    maxApiKeys: Number(raw?.maxApiKeys ?? quotas.maxApiKeys ?? 0),
    adDiscountPercent: Number(raw?.adDiscountPercent ?? ent.adDiscountPercent ?? 0),
    yearlyDiscountPercent: Number(raw?.yearlyDiscountPercent ?? ent.yearlyDiscountPercent ?? 20),
    canUseTeamRBAC: Boolean(raw?.canUseTeamRBAC ?? ent.canUseTeamRBAC ?? false),
    canUsePromos: Boolean(raw?.canUsePromos ?? ent.canUsePromos ?? true),
    canUseTenderBoard: Boolean(raw?.canUseTenderBoard ?? ent.canUseTenderBoard ?? false),
    canUseYieldAnalytics: Boolean(raw?.canUseYieldAnalytics ?? ent.canUseYieldAnalytics ?? false),
    canExportManifest: Boolean(raw?.canExportManifest ?? ent.canExportManifest ?? false),
    canExportEQaime: Boolean(raw?.canExportEQaime ?? ent.canExportEQaime ?? false),
    allowInstantPayout: Boolean(raw?.allowInstantPayout ?? ent.allowInstantPayout ?? false),
    isPopular: Boolean(raw?.isPopular),
    isActive: raw?.isActive !== undefined ? Boolean(raw.isActive) : true,
    sortOrder: Number(raw?.sortOrder ?? 0),
    activeSubscribersCount: Number(raw?.activeSubscribersCount ?? raw?._count?.companies ?? 0),
    autoSyncFeatures: raw?.autoSyncFeatures !== undefined ? Boolean(raw.autoSyncFeatures) : undefined,
    features,
  };
}

function normalizeInvoice(raw: any): AdminSubscriptionInvoice {
  const id = String(raw?.id || '');
  return {
    id,
    invoiceNumber: raw?.invoiceNumber || (id ? `INV-${id.replace('SPY-', '')}` : '—'),
    companyId: String(raw?.companyId || raw?.company?.id || ''),
    companyName: raw?.companyName || raw?.company?.name || 'Naməlum Şirkət',
    companyVoen: raw?.companyVoen ?? raw?.company?.voen ?? null,
    companyEmail: raw?.companyEmail ?? raw?.company?.email ?? null,
    type: raw?.type || 'SUBSCRIPTION',
    planId: raw?.planId ?? raw?.plan?.id ?? null,
    planName: raw?.planName ?? raw?.plan?.name ?? null,
    amount: Number(raw?.amount ?? 0),
    currency: raw?.currency || 'AZN',
    paymentMethod: raw?.paymentMethod || 'BANK_TRANSFER',
    billingCycle: raw?.billingCycle || 'MONTHLY',
    proofUrl: raw?.proofUrl ?? null,
    paymentReference: raw?.paymentReference ?? null,
    approvedBy: raw?.approvedBy ?? null,
    approvedAt: raw?.approvedAt ?? null,
    rejectedReason: raw?.rejectedReason ?? null,
    paymentDate: raw?.paymentDate || raw?.createdAt || new Date().toISOString(),
    dueDate: raw?.dueDate ?? null,
    status: raw?.status || 'Pending',
  };
}

function normalizeSubscriber(raw: any): AdminSubscriberItem {
  return {
    companyId: String(raw?.companyId || raw?.id || ''),
    companyName: raw?.companyName || raw?.name || 'Naməlum Şirkət',
    voen: raw?.voen ?? null,
    email: raw?.email ?? null,
    status: raw?.status || 'Active',
    planId: raw?.planId ?? null,
    planName: raw?.planName || raw?.plan?.name || 'Starter (Pulsuz)',
    billingCycle: raw?.billingCycle || 'MONTHLY',
    nextBillingDate: raw?.nextBillingDate ?? raw?.nextPaymentDate ?? null,
    autoRenewSubscription: raw?.autoRenewSubscription,
    availableBalance: Number(raw?.availableBalance ?? 0),
    frozenBalance: Number(raw?.frozenBalance ?? 0),
    pendingInvoicesCount: Number(raw?.pendingInvoicesCount ?? 0),
    delayStatus: raw?.delayStatus,
  };
}

export const subscriptionsAdminApi = {
  getPlans: async (includeArchived = true): Promise<AdminPlanItem[]> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.SUBSCRIPTIONS.PLANS, {
      params: { includeArchived },
    });
    const raw = res.data?.data ?? res.data;
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.plans) ? raw.plans : [];
    return list
      .map(normalizePlan)
      .sort((a: AdminPlanItem, b: AdminPlanItem) => a.sortOrder - b.sortOrder || a.monthlyPrice - b.monthlyPrice);
  },

  createPlan: async (plan: AdminPlanPayload): Promise<AdminPlanItem> => {
    const res = await adminAxiosClient.post(ADMIN_ENDPOINTS.SUBSCRIPTIONS.PLANS, plan);
    return normalizePlan(res.data?.data ?? res.data);
  },

  updatePlan: async (id: string, plan: Partial<AdminPlanPayload>): Promise<AdminPlanItem> => {
    const res = await adminAxiosClient.put(ADMIN_ENDPOINTS.SUBSCRIPTIONS.PLAN_DETAIL(id), plan);
    return normalizePlan(res.data?.data ?? res.data);
  },

  togglePlanActive: async (id: string, isActive: boolean): Promise<AdminPlanItem> => {
    const res = await adminAxiosClient.patch(ADMIN_ENDPOINTS.SUBSCRIPTIONS.TOGGLE_PLAN_ACTIVE(id), { isActive });
    return normalizePlan(res.data?.data ?? res.data);
  },

  deletePlan: async (id: string): Promise<void> => {
    await adminAxiosClient.delete(ADMIN_ENDPOINTS.SUBSCRIPTIONS.PLAN_DETAIL(id));
  },

  getInvoices: async (params?: GetAdminInvoicesParams): Promise<AdminInvoicesResponse> => {
    const queryParams: Record<string, string> = {};
    if (params?.status && params.status !== 'ALL') queryParams.status = params.status;
    if (params?.type && params.type !== 'ALL') queryParams.type = params.type;
    if (params?.search?.trim()) queryParams.search = params.search.trim();
    if (params?.companyId) queryParams.companyId = params.companyId;

    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.SUBSCRIPTIONS.INVOICES, {
      params: queryParams,
    });
    const raw = res.data?.data ?? res.data ?? {};
    const rawInvoices = Array.isArray(raw)
      ? raw
      : Array.isArray(raw?.invoices)
        ? raw.invoices
        : [];
    const invoices = rawInvoices.map(normalizeInvoice);
    const rawCounts = raw?.counts || {};
    const counts: AdminInvoicesCounts = {
      pending: Number(rawCounts.pending ?? invoices.filter((i: AdminSubscriptionInvoice) => i.status === 'Pending').length),
      paid: Number(rawCounts.paid ?? invoices.filter((i: AdminSubscriptionInvoice) => i.status === 'Paid').length),
      rejected: Number(rawCounts.rejected ?? invoices.filter((i: AdminSubscriptionInvoice) => i.status === 'Rejected').length),
      total: Number(rawCounts.total ?? invoices.length),
    };
    return { invoices, counts };
  },

  confirmInvoice: async (paymentId: string): Promise<{ success: boolean; paymentId: string; status: string }> => {
    const res = await adminAxiosClient.post(ADMIN_ENDPOINTS.SUBSCRIPTIONS.CONFIRM_PAYMENT(paymentId));
    return res.data?.data ?? res.data;
  },

  rejectInvoice: async (
    paymentId: string,
    reason: string
  ): Promise<{ success: boolean; paymentId: string; status: string; rejectedReason?: string }> => {
    const res = await adminAxiosClient.post(ADMIN_ENDPOINTS.SUBSCRIPTIONS.REJECT_PAYMENT(paymentId), { reason });
    return res.data?.data ?? res.data;
  },

  getSubscribers: async (): Promise<AdminSubscriberItem[]> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.SUBSCRIPTIONS.SUBSCRIBERS);
    const raw = res.data?.data ?? res.data;
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.subscribers) ? raw.subscribers : [];
    return list.map(normalizeSubscriber);
  },

  assignCompanyPlan: async (payload: AssignCompanyPlanPayload): Promise<any> => {
    const res = await adminAxiosClient.post(ADMIN_ENDPOINTS.SUBSCRIPTIONS.ASSIGN_PLAN, payload);
    return res.data?.data ?? res.data;
  },
};
