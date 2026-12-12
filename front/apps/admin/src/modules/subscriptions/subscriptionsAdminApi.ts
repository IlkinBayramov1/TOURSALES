import { adminAxiosClient } from '../../shared/api/adminAxiosClient';
import { ADMIN_ENDPOINTS } from '../../shared/api/adminEndpoints';
import { SubscriptionPlan } from '@toursales/types';

export interface AdminPlanPayload {
  name: string;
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
  isPopular: boolean;
  features: string[];
}

export interface AdminPlanItem extends SubscriptionPlan {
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
  isPopular: boolean;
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
    isPopular: Boolean(raw?.isPopular),
    features,
  };
}

export const subscriptionsAdminApi = {
  getPlans: async (): Promise<AdminPlanItem[]> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.SUBSCRIPTIONS.PLANS);
    const raw = res.data?.data ?? res.data;
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.plans) ? raw.plans : [];
    return list.map(normalizePlan);
  },

  createPlan: async (plan: AdminPlanPayload): Promise<AdminPlanItem> => {
    const res = await adminAxiosClient.post(ADMIN_ENDPOINTS.SUBSCRIPTIONS.PLANS, plan);
    return normalizePlan(res.data?.data ?? res.data);
  },

  updatePlan: async (id: string, plan: Partial<AdminPlanPayload>): Promise<AdminPlanItem> => {
    const res = await adminAxiosClient.put(ADMIN_ENDPOINTS.SUBSCRIPTIONS.PLAN_DETAIL(id), plan);
    return normalizePlan(res.data?.data ?? res.data);
  },

  deletePlan: async (id: string): Promise<void> => {
    await adminAxiosClient.delete(ADMIN_ENDPOINTS.SUBSCRIPTIONS.PLAN_DETAIL(id));
  },
};
