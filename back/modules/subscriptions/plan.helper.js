import prisma from '../../config/db.js';

export const DEFAULT_FALLBACK_PLAN = {
  id: null,
  name: 'Başlanğıc (Starter)',
  monthlyPrice: 0,
  domesticCommission: 10.0,
  foreignCommission: 10.0,
  features: '[]',
};

/**
 * Resolves the active subscription plan for a company consistently across
 * subscription display, checkout/booking commission, and payment orchestration.
 * Never fakes a discounted Pro plan when company.planId is unassigned.
 */
export async function resolveCompanyPlan(company) {
  if (company?.plan) {
    return company.plan;
  }

  if (company?.planId) {
    const byId = await prisma.subscriptionPlan.findUnique({
      where: { id: company.planId },
    });
    if (byId) return byId;
  }

  const starterPlan = await prisma.subscriptionPlan.findFirst({
    where: {
      OR: [
        { id: 'SP-STARTER' },
        { name: { contains: 'Starter' } },
      ],
    },
    orderBy: { monthlyPrice: 'asc' },
  });

  return starterPlan || DEFAULT_FALLBACK_PLAN;
}

export function getCommissionRateForTour(plan, tourType = 'DOMESTIC') {
  if (!plan) return 10.0;
  const raw = tourType === 'DOMESTIC' ? plan.domesticCommission : plan.foreignCommission;
  const rate = Number(raw);
  return Number.isFinite(rate) ? rate : 10.0;
}

/**
 * Unified plan tier, quota, and feature entitlement resolver handling both
 * English and Azerbaijani plan names (Starter/Başlanğıc, Pro/Peşəkar,
 * Business/Biznes/Growth/VIP, Enterprise/Korporativ).
 */
export function getPlanTier(plan) {
  const name = String(plan?.name || '').toLowerCase();
  const price = Number(plan?.monthlyPrice ?? 0);

  if (name.includes('enterprise') || name.includes('korporativ') || price >= 140) {
    return 'ENTERPRISE';
  }
  if (
    name.includes('business') ||
    name.includes('biznes') ||
    name.includes('growth') ||
    name.includes('vip') ||
    (price >= 80 && price < 140)
  ) {
    return 'BUSINESS';
  }
  if (name.includes('pro') || name.includes('peşəkar') || name.includes('pesekar') || (price > 0 && price < 80)) {
    return 'PRO';
  }
  return 'STARTER';
}

export function getPlanQuotas(plan) {
  const tier = getPlanTier(plan);

  let maxTours = 5;
  let maxMembers = 1;
  let maxApiKeys = 0;

  if (tier === 'ENTERPRISE') {
    maxTours = -1;
    maxMembers = -1;
    maxApiKeys = -1;
  } else if (tier === 'BUSINESS') {
    maxTours = 100;
    maxMembers = 15;
    maxApiKeys = 5;
  } else if (tier === 'PRO') {
    maxTours = 30;
    maxMembers = 5;
    maxApiKeys = 2;
  }

  return {
    maxTours: typeof plan?.maxTours === 'number' ? plan.maxTours : maxTours,
    maxMembers: typeof plan?.maxMembers === 'number' ? plan.maxMembers : maxMembers,
    maxApiKeys: typeof plan?.maxApiKeys === 'number' ? plan.maxApiKeys : maxApiKeys,
  };
}

export function getPlanEntitlements(plan) {
  const tier = getPlanTier(plan);
  const quotas = getPlanQuotas(plan);

  return {
    tier,
    quotas,
    adDiscountPercent:
      tier === 'ENTERPRISE' ? 20 : tier === 'BUSINESS' ? 15 : tier === 'PRO' ? 10 : 0,
    canUseTenderBoard: tier !== 'STARTER',
    canUseYieldAnalytics: tier !== 'STARTER',
    canExportManifest: tier !== 'STARTER',
    canExportEQaime: tier === 'BUSINESS' || tier === 'ENTERPRISE',
    canUseTeamRBAC: tier !== 'STARTER',
  };
}
