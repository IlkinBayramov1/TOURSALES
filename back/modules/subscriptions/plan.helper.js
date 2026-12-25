import prisma from '../../config/db.js';

export const DEFAULT_FALLBACK_PLAN = {
  id: null,
  name: 'Başlanğıc (Starter)',
  description: 'Yeni başlayan tur agentlikləri üçün əsas başlanğıc paketi.',
  monthlyPrice: 0,
  domesticCommission: 8.0,
  foreignCommission: 10.0,
  maxTours: 5,
  maxMembers: 1,
  maxPromos: 2,
  maxApiKeys: 0,
  adDiscountPercent: 0,
  yearlyDiscountPercent: 20,
  canUseTeamRBAC: false,
  canUsePromos: true,
  canUseTenderBoard: false,
  canUseYieldAnalytics: false,
  canExportManifest: false,
  canExportEQaime: false,
  allowInstantPayout: false,
  isPopular: false,
  isActive: true,
  sortOrder: 0,
  features: '[]',
};

export const DEFAULT_SUBSCRIPTION_PLANS = [
  {
    id: 'SP-STARTER',
    name: 'Başlanğıc (Starter)',
    description: 'Yeni başlayan tur agentlikləri üçün əsas başlanğıc paketi.',
    monthlyPrice: 0.0,
    domesticCommission: 8.0,
    foreignCommission: 10.0,
    maxTours: 5,
    maxMembers: 1,
    maxPromos: 2,
    maxApiKeys: 0,
    adDiscountPercent: 0,
    yearlyDiscountPercent: 20,
    canUseTeamRBAC: false,
    canUsePromos: true,
    canUseTenderBoard: false,
    canUseYieldAnalytics: false,
    canExportManifest: false,
    canExportEQaime: false,
    allowInstantPayout: false,
    isPopular: false,
    isActive: true,
    sortOrder: 0,
    features: JSON.stringify([
      '5 aktiv tur elanı',
      '1 işçi hesabı (Yalnız rəhbər)',
      '2 aktiv promokod',
      '8% daxili, 10% xarici komissiya',
      'Standart bilet satışı & QR vauçer',
      'E-poçt dəstəyi',
    ]),
  },
  {
    id: 'SP-PRO',
    name: 'Peşəkar (Pro)',
    description: 'Böyüyən turizm agentlikləri üçün komanda və analitika paketi.',
    monthlyPrice: 49.0,
    domesticCommission: 5.0,
    foreignCommission: 7.0,
    maxTours: 30,
    maxMembers: 5,
    maxPromos: 10,
    maxApiKeys: 2,
    adDiscountPercent: 10,
    yearlyDiscountPercent: 20,
    canUseTeamRBAC: true,
    canUsePromos: true,
    canUseTenderBoard: true,
    canUseYieldAnalytics: true,
    canExportManifest: true,
    canExportEQaime: false,
    allowInstantPayout: false,
    isPopular: true,
    isActive: true,
    sortOrder: 1,
    features: JSON.stringify([
      '30 aktiv tur elanı',
      '5 işçi hesabı & RBAC rol bölgüsü',
      '10 aktiv promokod',
      '5% daxili, 7% xarici komissiya',
      'Tender Masası & Dinamik Yield Qiymətqoyma',
      'Manifest & Sərnişin siyahısı Excel ixracı',
      'Reklam kampaniyalarında 10% endirim',
      '2 API Açar inteqrasiyası',
    ]),
  },
  {
    id: 'SP-BUSINESS',
    name: 'Biznes (Business)',
    description: 'Peşəkar agentliklər üçün e-Qaimə və yüksək satış limitləri.',
    monthlyPrice: 99.0,
    domesticCommission: 4.0,
    foreignCommission: 6.0,
    maxTours: 100,
    maxMembers: 15,
    maxPromos: 30,
    maxApiKeys: 5,
    adDiscountPercent: 15,
    yearlyDiscountPercent: 20,
    canUseTeamRBAC: true,
    canUsePromos: true,
    canUseTenderBoard: true,
    canUseYieldAnalytics: true,
    canExportManifest: true,
    canExportEQaime: true,
    allowInstantPayout: true,
    isPopular: false,
    isActive: true,
    sortOrder: 2,
    features: JSON.stringify([
      '100 aktiv tur elanı',
      '15 işçi hesabı & RBAC rol bölgüsü',
      '30 aktiv promokod',
      '4% daxili, 6% xarici komissiya',
      'Avtomatlaşdırılmış e-Qaimə XML ixracı',
      'Reklam kampaniyalarında 15% endirim',
      '5 API Açar inteqrasiyası',
      '24/7 Prioritetli dəstək',
    ]),
  },
  {
    id: 'SP-ENTERPRISE',
    name: 'Korporativ (Enterprise)',
    description: 'Böyük tur operatorları üçün limitsiz imkanlar və fərdi xidmət.',
    monthlyPrice: 149.0,
    domesticCommission: 2.5,
    foreignCommission: 4.0,
    maxTours: -1,
    maxMembers: -1,
    maxPromos: -1,
    maxApiKeys: -1,
    adDiscountPercent: 20,
    yearlyDiscountPercent: 20,
    canUseTeamRBAC: true,
    canUsePromos: true,
    canUseTenderBoard: true,
    canUseYieldAnalytics: true,
    canExportManifest: true,
    canExportEQaime: true,
    allowInstantPayout: true,
    isPopular: false,
    isActive: true,
    sortOrder: 3,
    features: JSON.stringify([
      'Limitsiz aktiv tur elanları',
      'Limitsiz işçi hesabı & RBAC rol bölgüsü',
      'Limitsiz aktiv promokodlar',
      '2.5% daxili, 4% xarici komissiya',
      'Avtomatlaşdırılmış e-Qaimə XML ixracı',
      'Reklam kampaniyalarında 20% endirim',
      'Limitsiz API Açar & Fərdi menecer dəstəyi',
    ]),
  },
];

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
        { name: { contains: 'Starter', mode: 'insensitive' } },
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

  let fallbackTours = 5;
  let fallbackMembers = 1;
  let fallbackPromos = 2;
  let fallbackApiKeys = 0;

  if (tier === 'ENTERPRISE') {
    fallbackTours = -1;
    fallbackMembers = -1;
    fallbackPromos = -1;
    fallbackApiKeys = -1;
  } else if (tier === 'BUSINESS') {
    fallbackTours = 100;
    fallbackMembers = 15;
    fallbackPromos = 30;
    fallbackApiKeys = 5;
  } else if (tier === 'PRO') {
    fallbackTours = 30;
    fallbackMembers = 5;
    fallbackPromos = 10;
    fallbackApiKeys = 2;
  }

  const defaultSortOrder =
    tier === 'ENTERPRISE' ? 3 : tier === 'BUSINESS' ? 2 : tier === 'PRO' ? 1 : 0;

  return {
    maxTours: typeof plan?.maxTours === 'number' ? plan.maxTours : fallbackTours,
    maxMembers: typeof plan?.maxMembers === 'number' ? plan.maxMembers : fallbackMembers,
    maxPromos: typeof plan?.maxPromos === 'number' ? plan.maxPromos : fallbackPromos,
    maxApiKeys: typeof plan?.maxApiKeys === 'number' ? plan.maxApiKeys : fallbackApiKeys,
    allowInstantPayout:
      typeof plan?.allowInstantPayout === 'boolean'
        ? plan.allowInstantPayout
        : tier === 'BUSINESS' || tier === 'ENTERPRISE',
    isActive: typeof plan?.isActive === 'boolean' ? plan.isActive : true,
    sortOrder: Number.isFinite(Number(plan?.sortOrder)) ? Number(plan.sortOrder) : defaultSortOrder,
    description: plan?.description ?? '',
  };
}

export function getPlanEntitlements(plan) {
  const tier = getPlanTier(plan);
  const quotas = getPlanQuotas(plan);

  const fallbackAdDiscount =
    tier === 'ENTERPRISE' ? 20 : tier === 'BUSINESS' ? 15 : tier === 'PRO' ? 10 : 0;

  return {
    tier,
    quotas,
    adDiscountPercent:
      typeof plan?.adDiscountPercent === 'number' ? plan.adDiscountPercent : fallbackAdDiscount,
    yearlyDiscountPercent:
      typeof plan?.yearlyDiscountPercent === 'number' ? plan.yearlyDiscountPercent : 20,
    canUseTeamRBAC:
      typeof plan?.canUseTeamRBAC === 'boolean' ? plan.canUseTeamRBAC : tier !== 'STARTER',
    canUsePromos:
      typeof plan?.canUsePromos === 'boolean' ? plan.canUsePromos : true,
    canUseTenderBoard:
      typeof plan?.canUseTenderBoard === 'boolean' ? plan.canUseTenderBoard : tier !== 'STARTER',
    canUseYieldAnalytics:
      typeof plan?.canUseYieldAnalytics === 'boolean' ? plan.canUseYieldAnalytics : tier !== 'STARTER',
    canExportManifest:
      typeof plan?.canExportManifest === 'boolean' ? plan.canExportManifest : tier !== 'STARTER',
    canExportEQaime:
      typeof plan?.canExportEQaime === 'boolean'
        ? plan.canExportEQaime
        : tier === 'BUSINESS' || tier === 'ENTERPRISE',
    allowInstantPayout: quotas.allowInstantPayout,
    isActive: quotas.isActive,
    sortOrder: quotas.sortOrder,
    description: quotas.description,
  };
}

export function calculatePlanFinancials(plan, sampleTicketAmount = 100) {
  const monthlyPrice = Number(plan?.monthlyPrice ?? 0);
  const yearlyDiscountPercent =
    typeof plan?.yearlyDiscountPercent === 'number' ? plan.yearlyDiscountPercent : 20;
  const yearlyPrice =
    monthlyPrice > 0
      ? Math.round(monthlyPrice * 12 * (1 - yearlyDiscountPercent / 100) * 100) / 100
      : 0;
  const domesticRate = Number(plan?.domesticCommission ?? 10);
  const foreignRate = Number(plan?.foreignCommission ?? domesticRate);
  const amount = Math.max(0, Number(sampleTicketAmount) || 0);

  const domesticCommission = Math.round(amount * (domesticRate / 100) * 100) / 100;
  const foreignCommission = Math.round(amount * (foreignRate / 100) * 100) / 100;

  return {
    monthlyPrice,
    yearlyDiscountPercent,
    yearlyPrice,
    sampleTicketAmount: amount,
    domesticCommissionRate: domesticRate,
    foreignCommissionRate: foreignRate,
    domesticSampleCommission: domesticCommission,
    domesticSampleNet: Math.round((amount - domesticCommission) * 100) / 100,
    foreignSampleCommission: foreignCommission,
    foreignSampleNet: Math.round((amount - foreignCommission) * 100) / 100,
  };
}

export function generateFeaturesFromPlanRules(plan) {
  const quotas = getPlanQuotas(plan);
  const ent = getPlanEntitlements(plan);
  const dom = Number(plan?.domesticCommission ?? 0);
  const forRate = Number(plan?.foreignCommission ?? dom);

  const items = [
    quotas.maxTours === -1 ? 'Limitsiz aktiv tur elanları' : `${quotas.maxTours} aktiv tur elanı`,
    quotas.maxMembers === -1
      ? 'Limitsiz işçi hesabı & RBAC'
      : quotas.maxMembers <= 1 && !ent.canUseTeamRBAC
        ? '1 hesab (Yalnız rəhbər)'
        : `${quotas.maxMembers} işçi hesabı${ent.canUseTeamRBAC ? ' & RBAC rol bölgüsü' : ''}`,
    !ent.canUsePromos || quotas.maxPromos === 0
      ? 'Promokod yaratma bağlıdır'
      : quotas.maxPromos === -1
        ? 'Limitsiz aktiv promokodlar'
        : `${quotas.maxPromos} aktiv promokod`,
    `${dom}% daxili, ${forRate}% xarici komissiya`,
  ];

  if (ent.canUseTenderBoard) items.push('Fərdi Tur Tender Masasına çıxış');
  if (ent.canUseYieldAnalytics) items.push('Dərin Analitika & Dinamik Yield Qiymətqoyma');
  if (ent.canExportManifest) items.push('Sərnişin Manifesti Excel/PDF ixracı');
  if (ent.canExportEQaime) items.push('Avtomatlaşdırılmış e-Qaimə XML ixracı');
  if (ent.allowInstantPayout) items.push('Anlıq bank çıxarışı (Instant Payout) dəstəyi');
  if (ent.adDiscountPercent > 0) items.push(`Reklam kampaniyalarında ${ent.adDiscountPercent}% endirim`);
  if (quotas.maxApiKeys === -1) items.push('Limitsiz API Açar inteqrasiyası');
  else if (quotas.maxApiKeys > 0) items.push(`${quotas.maxApiKeys} API Açar inteqrasiyası`);

  return items;
}
