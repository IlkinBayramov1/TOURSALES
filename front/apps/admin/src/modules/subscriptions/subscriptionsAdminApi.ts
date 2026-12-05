import { adminAxiosClient } from '../../shared/api/adminAxiosClient';
import { ADMIN_ENDPOINTS } from '../../shared/api/adminEndpoints';
import { SubscriptionPlan } from '@toursales/types';

export interface AdminPlanPayload {
  name: string;
  monthlyPrice: number;
  domesticCommission: number;
  foreignCommission: number;
  features: string[];
}

export interface AdminPlanItem extends SubscriptionPlan {
  domesticCommission: number;
  foreignCommission: number;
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
  return {
    ...raw,
    monthlyPrice: Number(raw?.monthlyPrice ?? 0),
    domesticCommission: domestic,
    foreignCommission: foreign,
    commissionRate: domestic,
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
