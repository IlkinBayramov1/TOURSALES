import prisma from '../../config/db.js';
import { generateExcel } from '../../utils/excel-generator.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import { ApiError } from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';
import {
  resolveCompanyPlan,
  getPlanQuotas,
  getPlanEntitlements,
  DEFAULT_SUBSCRIPTION_PLANS,
  calculatePlanFinancials,
  generateFeaturesFromPlanRules
} from './plan.helper.js';

const parsePlanFeatures = (features) => {
  if (Array.isArray(features)) return features;
  if (typeof features === 'string') {
    try {
      const parsed = JSON.parse(features);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

const formatPlan = (plan) => {
  const name = plan.name || '';
  const domestic = Number(plan.domesticCommission || 0);
  const foreign = Number(plan.foreignCommission || 0);
  const quotas = getPlanQuotas(plan);
  const entitlements = getPlanEntitlements(plan);
  const financials = calculatePlanFinancials(plan);

  return {
    id: plan.id,
    name,
    monthlyPrice: Number(plan.monthlyPrice || 0),
    currency: 'AZN',
    domesticCommission: domestic,
    foreignCommission: foreign,
    commissionRate: domestic,
    maxTours: quotas.maxTours,
    maxMembers: quotas.maxMembers,
    maxPromos: quotas.maxPromos,
    maxApiKeys: quotas.maxApiKeys,
    adDiscountPercent: entitlements.adDiscountPercent,
    yearlyDiscountPercent: entitlements.yearlyDiscountPercent,
    canUseTeamRBAC: entitlements.canUseTeamRBAC,
    canUsePromos: entitlements.canUsePromos,
    canUseTenderBoard: entitlements.canUseTenderBoard,
    canUseYieldAnalytics: entitlements.canUseYieldAnalytics,
    canExportManifest: entitlements.canExportManifest,
    canExportEQaime: entitlements.canExportEQaime,
    isPopular:
      typeof plan.isPopular === 'boolean'
        ? plan.isPopular
        : name.includes('Pro') || name.includes('Peşəkar'),
    features: parsePlanFeatures(plan.features),
    entitlements,
    financials,
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt
  };
};

const parseSafeFloat = (val, fallback = undefined) => {
  if (val === undefined || val === null || val === '') return fallback;
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
};

const parseQuotaInt = (val, label, fallback = undefined) => {
  if (val === undefined || val === null || val === '') return fallback;
  const num = Number(val);
  if (!Number.isInteger(num) || num < -1) {
    throw ApiError.badRequest(`${label} -1 (limitsiz) və ya 0-dan böyük/bərabər tam ədəd olmalıdır.`);
  }
  return num;
};

const parsePercentInt = (val, label, fallback = undefined) => {
  if (val === undefined || val === null || val === '') return fallback;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    throw ApiError.badRequest(`${label} 0 ilə 100 arasında olmalıdır.`);
  }
  return Math.round(num);
};

const parseOptionalBool = (val, fallback = undefined) => {
  if (val === undefined || val === null) return fallback;
  return Boolean(val);
};

class SubscriptionsService {
  async ensureDefaultPlans() {
    for (const p of DEFAULT_SUBSCRIPTION_PLANS) {
      await prisma.subscriptionPlan.upsert({
        where: { id: p.id },
        update: {},
        create: p
      });
    }
  }

  async getAllPlans() {
    let plans = await prisma.subscriptionPlan.findMany({
      orderBy: { monthlyPrice: 'asc' }
    });
    if (plans.length === 0) {
      await this.ensureDefaultPlans();
      plans = await prisma.subscriptionPlan.findMany({
        orderBy: { monthlyPrice: 'asc' }
      });
    }
    return plans.map(formatPlan);
  }

  async createPlan(data) {
    if (!data?.name || !String(data.name).trim()) {
      throw ApiError.badRequest('Plan adı daxil edilməlidir.');
    }

    const monthlyPrice = parseSafeFloat(data.monthlyPrice, 0);
    const commissionRateFallback = parseSafeFloat(data.commissionRate, 5);
    const domesticCommission = parseSafeFloat(data.domesticCommission, commissionRateFallback);
    const foreignCommission = parseSafeFloat(data.foreignCommission, domesticCommission);

    if (monthlyPrice < 0 || domesticCommission < 0 || foreignCommission < 0) {
      throw ApiError.badRequest('Qiymət və komissiya faizləri mənfi ola bilməz.');
    }
    if (domesticCommission > 100 || foreignCommission > 100) {
      throw ApiError.badRequest('Komissiya faizi 100%-dən böyük ola bilməz.');
    }

    const maxTours = parseQuotaInt(data.maxTours, 'Aktiv tur limiti', 5);
    const maxMembers = parseQuotaInt(data.maxMembers, 'İşçi hesabı limiti', 1);
    const maxPromos = parseQuotaInt(data.maxPromos, 'Promokod limiti', 2);
    const maxApiKeys = parseQuotaInt(data.maxApiKeys, 'API açar limiti', 0);
    const adDiscountPercent = parsePercentInt(data.adDiscountPercent, 'Reklam endirimi', 0);
    const yearlyDiscountPercent = parsePercentInt(data.yearlyDiscountPercent, 'İllik endirim', 20);

    const canUsePromos = parseOptionalBool(data.canUsePromos, maxPromos !== 0);
    const canUseTeamRBAC = parseOptionalBool(data.canUseTeamRBAC, maxMembers === -1 || maxMembers > 1);
    const canUseTenderBoard = parseOptionalBool(data.canUseTenderBoard, false);
    const canUseYieldAnalytics = parseOptionalBool(data.canUseYieldAnalytics, false);
    const canExportManifest = parseOptionalBool(data.canExportManifest, false);
    const canExportEQaime = parseOptionalBool(data.canExportEQaime, false);
    const isPopular = parseOptionalBool(data.isPopular, false);

    const ruleSnapshot = {
      monthlyPrice,
      domesticCommission,
      foreignCommission,
      maxTours,
      maxMembers,
      maxPromos,
      maxApiKeys,
      adDiscountPercent,
      yearlyDiscountPercent,
      canUseTeamRBAC,
      canUsePromos,
      canUseTenderBoard,
      canUseYieldAnalytics,
      canExportManifest,
      canExportEQaime,
      isPopular
    };

    const rawFeatures = Array.isArray(data.features)
      ? data.features.map((f) => String(f).trim()).filter(Boolean)
      : [];
    const features = rawFeatures.length > 0 ? rawFeatures : generateFeaturesFromPlanRules(ruleSnapshot);

    const id = await generateUniqueId('SP', 'subscriptionPlan');
    const created = await prisma.subscriptionPlan.create({
      data: {
        id,
        name: String(data.name).trim(),
        ...ruleSnapshot,
        features: JSON.stringify(features)
      }
    });
    return formatPlan(created);
  }

  async updatePlan(id, data) {
    const existing = await prisma.subscriptionPlan.findUnique({ where: { id } });
    if (!existing) throw ApiError.notFound('Abunəlik planı tapılmadı.');

    const updateData = {};
    if (data.name !== undefined && String(data.name).trim()) {
      updateData.name = String(data.name).trim();
    }

    const monthlyPrice = parseSafeFloat(data.monthlyPrice);
    if (monthlyPrice !== undefined) {
      if (monthlyPrice < 0) throw ApiError.badRequest('Aylıq qiymət mənfi ola bilməz.');
      updateData.monthlyPrice = monthlyPrice;
    }

    const commissionRate = parseSafeFloat(data.commissionRate);
    const domesticCommission = parseSafeFloat(data.domesticCommission, commissionRate);
    const foreignCommission = parseSafeFloat(data.foreignCommission, commissionRate);

    if (domesticCommission !== undefined) {
      if (domesticCommission < 0 || domesticCommission > 100) {
        throw ApiError.badRequest('Daxili komissiya faizi 0-100 arasında olmalıdır.');
      }
      updateData.domesticCommission = domesticCommission;
    }
    if (foreignCommission !== undefined) {
      if (foreignCommission < 0 || foreignCommission > 100) {
        throw ApiError.badRequest('Xarici tur komissiya faizi 0-100 arasında olmalıdır.');
      }
      updateData.foreignCommission = foreignCommission;
    }

    const maxTours = parseQuotaInt(data.maxTours, 'Aktiv tur limiti');
    if (maxTours !== undefined) updateData.maxTours = maxTours;

    const maxMembers = parseQuotaInt(data.maxMembers, 'İşçi hesabı limiti');
    if (maxMembers !== undefined) updateData.maxMembers = maxMembers;

    const maxPromos = parseQuotaInt(data.maxPromos, 'Promokod limiti');
    if (maxPromos !== undefined) updateData.maxPromos = maxPromos;

    const maxApiKeys = parseQuotaInt(data.maxApiKeys, 'API açar limiti');
    if (maxApiKeys !== undefined) updateData.maxApiKeys = maxApiKeys;

    const adDiscountPercent = parsePercentInt(data.adDiscountPercent, 'Reklam endirimi');
    if (adDiscountPercent !== undefined) updateData.adDiscountPercent = adDiscountPercent;

    const yearlyDiscountPercent = parsePercentInt(data.yearlyDiscountPercent, 'İllik endirim');
    if (yearlyDiscountPercent !== undefined) updateData.yearlyDiscountPercent = yearlyDiscountPercent;

    if (data.canUseTeamRBAC !== undefined) updateData.canUseTeamRBAC = Boolean(data.canUseTeamRBAC);
    if (data.canUsePromos !== undefined) updateData.canUsePromos = Boolean(data.canUsePromos);
    if (data.canUseTenderBoard !== undefined) updateData.canUseTenderBoard = Boolean(data.canUseTenderBoard);
    if (data.canUseYieldAnalytics !== undefined) updateData.canUseYieldAnalytics = Boolean(data.canUseYieldAnalytics);
    if (data.canExportManifest !== undefined) updateData.canExportManifest = Boolean(data.canExportManifest);
    if (data.canExportEQaime !== undefined) updateData.canExportEQaime = Boolean(data.canExportEQaime);
    if (data.isPopular !== undefined) updateData.isPopular = Boolean(data.isPopular);

    if (data.features !== undefined) {
      const cleaned = Array.isArray(data.features)
        ? data.features.map((f) => String(f).trim()).filter(Boolean)
        : [];
      updateData.features = JSON.stringify(
        cleaned.length > 0 ? cleaned : generateFeaturesFromPlanRules({ ...existing, ...updateData })
      );
    }

    const updated = await prisma.subscriptionPlan.update({
      where: { id },
      data: updateData
    });
    return formatPlan(updated);
  }

  async deletePlan(id) {
    const existing = await prisma.subscriptionPlan.findUnique({ where: { id } });
    if (!existing) throw ApiError.notFound('Abunəlik planı tapılmadı.');

    const [activeCompaniesCount, paymentsCount] = await Promise.all([
      prisma.company.count({ where: { planId: id, deletedAt: null } }),
      prisma.subscriptionPayment.count({ where: { planId: id } })
    ]);

    if (activeCompaniesCount > 0) {
      throw ApiError.badRequest(
        `Bu abunəlik planı hazırda ${activeCompaniesCount} aktiv şirkət tərəfindən istifadə olunur və silinə bilməz.`
      );
    }
    if (paymentsCount > 0) {
      throw ApiError.badRequest(
        'Bu abunəlik planı üzrə mövcud ödəniş tarixçəsi olduğu üçün silinə bilməz.'
      );
    }

    await prisma.subscriptionPlan.delete({ where: { id } });
    return { id, deleted: true };
  }

  async getSubscribers() {
    const companies = await prisma.company.findMany({
      where: {
        planId: { not: null },
        deletedAt: null
      },
      include: {
        plan: true,
        payments: {
          orderBy: { dueDate: 'desc' }
        }
      }
    });

    return companies.map((c) => {
      const lastPayment = c.payments[0] || null;
      let delayStatus = 'Gecikmə yoxdur';
      if (lastPayment && lastPayment.status !== 'Paid' && new Date() > new Date(lastPayment.dueDate)) {
        delayStatus = 'Borclu/Gecikib';
      }

      return {
        companyId: c.id,
        companyName: c.name,
        planName: c.plan ? c.plan.name : 'Bilinmir',
        status: c.status,
        delayStatus,
        nextPaymentDate: lastPayment ? lastPayment.dueDate : null,
        payments: c.payments
      };
    });
  }

  async exportSubscribersToExcel() {
    const subscribers = await this.getSubscribers();

    const columns = [
      { header: 'Şirkət ID', key: 'companyId', width: 15 },
      { header: 'Şirkət Adı', key: 'companyName', width: 25 },
      { header: 'İstifadə Etdiyi Plan', key: 'planName', width: 20 },
      { header: 'Hesab Statusu', key: 'status', width: 15 },
      { header: 'Gecikmə/Borc', key: 'delayStatus', width: 20 },
      { header: 'Növbəti Ödəniş Tarixi', key: 'nextPaymentDate', width: 20 }
    ];

    const formattedData = subscribers.map((s) => ({
      companyId: s.companyId,
      companyName: s.companyName,
      planName: s.planName,
      status: s.status,
      delayStatus: s.delayStatus,
      nextPaymentDate: s.nextPaymentDate ? s.nextPaymentDate.toISOString().split('T')[0] : 'Təyin edilməyib'
    }));

    return generateExcel(formattedData, columns, 'Abunəçilər');
  }

  // --- VENDOR SUBSCRIPTION METHODS ---

  async getCurrentSubscription(companyId) {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      include: { plan: true }
    });

    if (!company || company.deletedAt) throw ApiError.notFound('Şirkət tapılmadı.');

    const [activeToursCount, activeMembersCount, activePromosCount, activeApiKeysCount] = await Promise.all([
      prisma.tour.count({ where: { companyId, status: 'Active', deletedAt: null } }),
      prisma.user.count({ where: { companyId, deletedAt: null } }),
      prisma.campaign.count({ where: { companyId, status: 'Active', endDate: { gte: new Date() } } }),
      prisma.apiKey.count({ where: { companyId, status: 'Active' } })
    ]);

    const plan = await resolveCompanyPlan(company);

    const parsedFeatures = parsePlanFeatures(plan?.features);
    const planName = plan.name || 'Başlanğıc (Starter)';
    const { maxTours, maxMembers, maxPromos, maxApiKeys } = getPlanQuotas(plan);
    const entitlements = getPlanEntitlements(plan);

    const now = new Date();
    let daysLeft = 0;
    if (company.nextBillingDate) {
      const diffTime = new Date(company.nextBillingDate).getTime() - now.getTime();
      daysLeft = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
    }

    return {
      companyId: company.id,
      companyName: company.name,
      planId: plan.id || null,
      planName,
      monthlyPrice: Number(plan.monthlyPrice ?? 0),
      domesticCommission: Number(plan.domesticCommission ?? 10.0),
      foreignCommission: Number(plan.foreignCommission ?? 10.0),
      commissionRate: Number(plan.domesticCommission ?? 10.0),
      features: parsedFeatures,
      entitlements,
      financials: calculatePlanFinancials(plan),
      maxTours,
      activeToursCount,
      maxMembers,
      activeMembersCount,
      maxPromos,
      activePromosCount,
      maxApiKeys,
      activeApiKeysCount,
      daysLeft,
      billingCycle: company.billingCycle || 'MONTHLY',
      autoRenewSubscription: company.autoRenewSubscription ?? true,
      nextBillingDate: company.nextBillingDate || null,
      availableBalance: Number(company.availableBalance || 0)
    };
  }

  async getBillingHistory(companyId) {
    const payments = await prisma.subscriptionPayment.findMany({
      where: { companyId },
      include: { plan: true },
      orderBy: { paymentDate: 'desc' }
    });

    return payments.map((p) => ({
      id: p.id,
      invoiceNumber: `INV-${p.id.replace('SPY-', '')}`,
      planId: p.planId,
      planName: p.plan?.name || 'Abunəlik Planı',
      amount: Number(p.amount),
      currency: 'AZN',
      paymentDate: p.paymentDate,
      dueDate: p.dueDate,
      status: p.status,
      paymentMethod: p.paymentMethod || (p.status === 'Pending' ? 'BANK_TRANSFER' : 'BALANCE'),
      billingCycle: p.billingCycle || 'MONTHLY',
      period: p.billingCycle === 'YEARLY' ? '1 İl' : '1 Ay'
    }));
  }

  async getInvoiceDetails(companyId, paymentId) {
    const payment = await prisma.subscriptionPayment.findFirst({
      where: { id: paymentId, companyId },
      include: { plan: true, company: true }
    });

    if (!payment) throw ApiError.notFound('Faktura tapılmadı.');

    const company = payment.company;
    const plan = payment.plan;
    const amount = Number(payment.amount);

    return {
      invoiceNumber: `INV-${payment.id.replace('SPY-', '')}`,
      id: payment.id,
      issueDate: payment.paymentDate,
      dueDate: payment.dueDate,
      status: payment.status,
      currency: 'AZN',
      seller: {
        name: process.env.PLATFORM_LEGAL_NAME || 'TOURSALES MMC',
        voen: process.env.PLATFORM_VOEN || 'Təyin edilməyib',
        address: process.env.PLATFORM_ADDRESS || 'Bakı, Azərbaycan',
        email: process.env.PLATFORM_BILLING_EMAIL || 'billing@toursales.az',
        phone: process.env.SUPPORT_PHONE || 'Təyin edilməyib',
        iban: process.env.PLATFORM_IBAN || 'Təyin edilməyib'
      },
      customer: {
        id: company.id,
        name: company.name,
        voen: company.voen || 'VÖEN qeyd olunmayıb',
        address: company.address || 'Ünvan qeyd olunmayıb',
        email: company.email || '—',
        phone: company.phoneNumber || '—',
        iban: company.iban || '—'
      },
      items: [
        {
          description: `${plan?.name || 'Abunəlik Planı'} xidməti üzrə lisenziya haqqı`,
          period: payment.billingCycle === 'YEARLY' ? '1 İl' : '1 Ay',
          quantity: 1,
          unitPrice: amount,
          total: amount
        }
      ],
      subtotal: amount,
      tax: 0.0,
      total: amount,
      paymentMethod: payment.paymentMethod || (payment.status === 'Pending' ? 'BANK_TRANSFER' : 'BALANCE'),
      billingCycle: payment.billingCycle || 'MONTHLY'
    };
  }

  async toggleAutoRenewal(companyId, autoRenew) {
    const updated = await prisma.company.update({
      where: { id: companyId },
      data: { autoRenewSubscription: Boolean(autoRenew) }
    });
    return {
      success: true,
      autoRenewSubscription: updated.autoRenewSubscription,
      message: updated.autoRenewSubscription
        ? 'Abunəliyin avtomatik yenilənməsi aktivləşdirildi.'
        : 'Abunəliyin avtomatik yenilənməsi dayandırıldı.'
    };
  }

  async changePlan(companyId, payload, actorRole = ROLES.VENDOR) {
    const planId = typeof payload === 'string' ? payload : payload.planId;
    const billingCycle = (payload?.billingCycle || 'MONTHLY').toUpperCase(); // 'MONTHLY' | 'YEARLY'
    const paymentMethod = (
      payload?.paymentMethod || (payload?.payFromBalance === false ? 'CARD' : 'BALANCE')
    ).toUpperCase(); // 'BALANCE' | 'CARD' | 'BANK_TRANSFER'
    const isSuperAdmin = actorRole === ROLES.SUPERADMIN;

    if (!['MONTHLY', 'YEARLY'].includes(billingCycle)) {
      throw ApiError.badRequest('Keçərsiz ödəniş dövrü.');
    }

    if (!['BALANCE', 'CARD', 'BANK_TRANSFER'].includes(paymentMethod)) {
      throw ApiError.badRequest('Keçərsiz ödəniş üsulu.');
    }

    const plan = await prisma.subscriptionPlan.findUnique({ where: { id: planId } });
    if (!plan) throw ApiError.notFound('Abunəlik planı tapılmadı.');

    // 1. Ağıllı Downgrade Guard (Aktiv turlar, komanda üzvləri, promokodlar və API açarları limiti yoxlanışı)
    const targetQuotas = getPlanQuotas(plan);
    const targetEntitlements = getPlanEntitlements(plan);
    const [activeToursCount, activeMembersCount, activePromosCount, activeApiKeysCount] = await Promise.all([
      targetQuotas.maxTours !== -1
        ? prisma.tour.count({ where: { companyId, status: 'Active', deletedAt: null } })
        : Promise.resolve(0),
      targetQuotas.maxMembers !== -1
        ? prisma.user.count({ where: { companyId, deletedAt: null } })
        : Promise.resolve(0),
      targetQuotas.maxPromos !== -1
        ? prisma.campaign.count({ where: { companyId, status: 'Active', endDate: { gte: new Date() } } })
        : Promise.resolve(0),
      targetQuotas.maxApiKeys !== -1
        ? prisma.apiKey.count({ where: { companyId, status: 'Active' } })
        : Promise.resolve(0)
    ]);

    if (targetQuotas.maxTours !== -1 && activeToursCount > targetQuotas.maxTours) {
      throw ApiError.badRequest(
        `Planı '${plan.name}' səviyyəsinə endirə bilməzsiniz. Sizin hazırda ${activeToursCount} aktiv turunuz var, lakin bu plan yalnız maksimum ${targetQuotas.maxTours} aktiv tura icazə verir. Zəhmət olmasa, əvvəlcə ən azı ${activeToursCount - targetQuotas.maxTours} turu arxivləşdirin və ya deaktiv edin.`
      );
    }

    if (targetQuotas.maxMembers !== -1 && activeMembersCount > targetQuotas.maxMembers) {
      throw ApiError.badRequest(
        `Planı '${plan.name}' səviyyəsinə endirə bilməzsiniz. Sizin hazırda ${activeMembersCount} komanda üzvünüz var, lakin bu plan yalnız maksimum ${targetQuotas.maxMembers} komanda üzvünə icazə verir. Zəhmət olmasa, əvvəlcə ən azı ${activeMembersCount - targetQuotas.maxMembers} üzvü deaktiv edin.`
      );
    }

    if (targetQuotas.maxPromos !== -1 && activePromosCount > targetQuotas.maxPromos) {
      throw ApiError.badRequest(
        `Planı '${plan.name}' səviyyəsinə endirə bilməzsiniz. Sizin hazırda ${activePromosCount} aktiv promokodunuz var, lakin bu plan yalnız maksimum ${targetQuotas.maxPromos} aktiv promokoda icazə verir. Zəhmət olmasa, əvvəlcə artıq promokodları dayandırın.`
      );
    }

    if (targetQuotas.maxApiKeys !== -1 && activeApiKeysCount > targetQuotas.maxApiKeys) {
      throw ApiError.badRequest(
        `Planı '${plan.name}' səviyyəsinə endirə bilməzsiniz. Sizin hazırda ${activeApiKeysCount} aktiv API açarınız var, lakin bu plan yalnız maksimum ${targetQuotas.maxApiKeys} aktiv API açarına icazə verir. Zəhmət olmasa, əvvəlcə ən azı ${activeApiKeysCount - targetQuotas.maxApiKeys} API açarını deaktiv edin.`
      );
    }

    // 2. Qiymət hesablanması
    const monthlyPrice = Number(plan.monthlyPrice || 0);
    const yearlyDiscountFactor = 1 - (targetEntitlements.yearlyDiscountPercent ?? 20) / 100;
    let chargeAmount = 0;
    if (monthlyPrice > 0) {
      chargeAmount = billingCycle === 'YEARLY' ? Math.round(monthlyPrice * 12 * yearlyDiscountFactor) : monthlyPrice;
    }

    const nextBillingDate = new Date();
    if (billingCycle === 'YEARLY') {
      nextBillingDate.setFullYear(nextBillingDate.getFullYear() + 1);
    } else {
      nextBillingDate.setDate(nextBillingDate.getDate() + 30);
    }

    const paymentId = await generateUniqueId('SPY', 'subscriptionPayment');
    const txId = await generateUniqueId('TX', 'transaction');

    // 3. Atomik İcra ($transaction daxilində balans yoxlaması və plan aktivasiyası)
    const result = await prisma.$transaction(async (tx) => {
      const company = await tx.company.findUnique({
        where: { id: companyId },
        include: { plan: true }
      });
      if (!company || company.deletedAt) throw ApiError.notFound('Şirkət tapılmadı.');

      let updatedCompany = company;
      let paymentStatus = 'Paid';

      if (chargeAmount === 0) {
        // Pulsuz plan (Starter) - dərhal aktivləşir
        updatedCompany = await tx.company.update({
          where: { id: companyId },
          data: { planId, billingCycle, nextBillingDate },
          include: { plan: true }
        });
      } else if (paymentMethod === 'BALANCE') {
        // Atomik balans yoxlaması və çıxılması (race condition qoruması)
        const deducted = await tx.company.updateMany({
          where: {
            id: companyId,
            deletedAt: null,
            availableBalance: { gte: chargeAmount }
          },
          data: {
            availableBalance: { decrement: chargeAmount },
            planId,
            billingCycle,
            nextBillingDate
          }
        });

        if (deducted.count === 0) {
          const currentBalance = Number(company.availableBalance || 0);
          throw ApiError.badRequest(
            `Platforma balansınızda kifayət qədər vəsait yoxdur. Tələb olunan: ${chargeAmount} AZN, Mövcud balans: ${currentBalance.toFixed(2)} AZN. Zəhmət olmasa, balansınızı artırın və ya faktura ilə ödəniş edin.`
          );
        }

        updatedCompany = await tx.company.findUnique({
          where: { id: companyId },
          include: { plan: true }
        });

        await tx.transaction.create({
          data: {
            id: txId,
            companyId,
            type: 'SUBSCRIPTION',
            amount: chargeAmount,
            commission: 0,
            netAmount: -chargeAmount,
            status: 'Completed',
            description: `${plan.name} abunəlik haqqı (Balansdan ödəniş, ${billingCycle === 'YEARLY' ? 'İllik -20%' : 'Aylıq'})`
          }
        });
      } else if (isSuperAdmin) {
        // Yalnız SuperAdmin ödənişli planı birbaşa aktivləşdirə bilər
        updatedCompany = await tx.company.update({
          where: { id: companyId },
          data: { planId, billingCycle, nextBillingDate },
          include: { plan: true }
        });

        await tx.transaction.create({
          data: {
            id: txId,
            companyId,
            type: 'SUBSCRIPTION',
            amount: chargeAmount,
            commission: 0,
            netAmount: 0,
            status: 'Completed',
            description: `${plan.name} abunəlik haqqı (SuperAdmin aktivasiyası, ${paymentMethod})`
          }
        });
      } else {
        // CARD və ya BANK_TRANSFER: ödəniş təsdiqi olmadan plan dərhal yüksəldilmir!
        // Pending statuslu abunəlik fakturası yaradılır.
        paymentStatus = 'Pending';

        await tx.transaction.create({
          data: {
            id: txId,
            companyId,
            type: 'SUBSCRIPTION',
            amount: chargeAmount,
            commission: 0,
            netAmount: 0,
            status: 'Pending',
            description: `${plan.name} abunəlik fakturası (${paymentMethod === 'CARD' ? 'Onlayn Kart' : 'Bank Köçürməsi'}, ${billingCycle === 'YEARLY' ? 'İllik -20%' : 'Aylıq'}) - Ödəniş təsdiqi gözlənilir`
          }
        });
      }

      await tx.subscriptionPayment.create({
        data: {
          id: paymentId,
          companyId,
          planId,
          amount: chargeAmount,
          paymentMethod,
          billingCycle,
          status: paymentStatus,
          paymentDate: new Date(),
          dueDate: nextBillingDate
        }
      });

      return {
        updatedCompany,
        paymentId,
        paymentStatus,
        chargeAmount
      };
    });

    const isPending = result.paymentStatus === 'Pending';
    const successMsg = isPending
      ? `'${plan.name}' planı üçün #${result.paymentId} nömrəli ödəniş fakturası yaradıldı. Ödəniş təsdiq edildikdən sonra abunəlik planınız aktivləşdiriləcəkdir.`
      : `Abunəlik planınız uğurla '${plan.name}' (${billingCycle === 'YEARLY' ? 'İllik' : 'Aylıq'}) olaraq aktivləşdirildi.`;

    return {
      success: true,
      message: successMsg,
      paymentId: result.paymentId,
      status: result.paymentStatus,
      paymentMethod,
      planActivated: !isPending,
      company: result.updatedCompany
    };
  }

  // --- AUTOMATED CRON RENEWALS ---
  async processSubscriptionAutoRenewals() {
    const now = new Date();
    const dueCompanies = await prisma.company.findMany({
      where: {
        planId: { not: null },
        autoRenewSubscription: true,
        nextBillingDate: { lte: now },
        deletedAt: null
      },
      include: {
        plan: true
      }
    });

    const results = {
      totalDue: dueCompanies.length,
      renewed: 0,
      failedDueToBalance: 0,
      freeExtended: 0,
      errors: 0
    };

    for (const company of dueCompanies) {
      try {
        const plan = company.plan;
        if (!plan) continue;

        const billingCycle = (company.billingCycle || 'MONTHLY').toUpperCase() === 'YEARLY' ? 'YEARLY' : 'MONTHLY';
        const monthlyPrice = Number(plan.monthlyPrice || 0);
        const chargeAmount = billingCycle === 'YEARLY'
          ? Math.round(monthlyPrice * 12 * 0.8)
          : monthlyPrice;
        const nextDate = new Date(Math.max(now.getTime(), new Date(company.nextBillingDate || now).getTime()));
        nextDate.setDate(nextDate.getDate() + (billingCycle === 'YEARLY' ? 365 : 30));

        if (chargeAmount === 0) {
          await prisma.company.update({
            where: { id: company.id },
            data: { nextBillingDate: nextDate }
          });
          results.freeExtended++;
          continue;
        }

        const txId = await generateUniqueId('TX', 'transaction');
        const paymentId = await generateUniqueId('SPY', 'subscriptionPayment');

        const outcome = await prisma.$transaction(async (tx) => {
          // Atomik balans yoxlaması və çıxılması
          const deducted = await tx.company.updateMany({
            where: {
              id: company.id,
              deletedAt: null,
              autoRenewSubscription: true,
              availableBalance: { gte: chargeAmount }
            },
            data: {
              availableBalance: { decrement: chargeAmount },
              nextBillingDate: nextDate
            }
          });

          if (deducted.count > 0) {
            await tx.transaction.create({
              data: {
                id: txId,
                companyId: company.id,
                type: 'SUBSCRIPTION',
                amount: chargeAmount,
                commission: 0,
                netAmount: -chargeAmount,
                status: 'Completed',
                description: `${plan.name} abunəlik haqqı (Avtomatik ${billingCycle === 'YEARLY' ? 'illik' : 'aylıq'} yenilənmə)`
              }
            });

            await tx.subscriptionPayment.create({
              data: {
                id: paymentId,
                companyId: company.id,
                planId: plan.id,
                amount: chargeAmount,
                paymentMethod: 'BALANCE',
                billingCycle,
                status: 'Paid',
                paymentDate: new Date(),
                dueDate: nextDate
              }
            });
            return 'RENEWED';
          }

          // Balans kifayət deyil: Overdue qeydi yaradılır və sonsuz gündəlik dövrün qarşısını almaq üçün autoRenewSubscription deaktiv edilir
          await tx.company.update({
            where: { id: company.id },
            data: {
              autoRenewSubscription: false
            }
          });

          await tx.subscriptionPayment.create({
            data: {
              id: paymentId,
              companyId: company.id,
              planId: plan.id,
              amount: chargeAmount,
              paymentMethod: 'BALANCE',
              billingCycle,
              status: 'Overdue',
              paymentDate: new Date(),
              dueDate: company.nextBillingDate || now
            }
          });
          return 'OVERDUE';
        });

        if (outcome === 'RENEWED') {
          results.renewed++;
        } else {
          results.failedDueToBalance++;
        }
      } catch (err) {
        results.errors++;
        console.error(`[Auto-Renew Error] Şirkət ${company.id}:`, err);
      }
    }

    return results;
  }

  async confirmPendingPayment(paymentId, adminUser) {
    const payment = await prisma.subscriptionPayment.findUnique({
      where: { id: paymentId },
      include: { plan: true, company: true }
    });

    if (!payment) {
      throw ApiError.notFound('Abunəlik ödənişi tapılmadı.');
    }

    if (!['Pending', 'Overdue'].includes(payment.status)) {
      throw ApiError.badRequest('Yalnız gözləmədə və ya gecikmiş statuslu ödənişlər təsdiqlənə bilər.');
    }

    const billingCycle = (payment.billingCycle || 'MONTHLY').toUpperCase() === 'YEARLY' ? 'YEARLY' : 'MONTHLY';
    const nextBillingDate = new Date();
    nextBillingDate.setDate(nextBillingDate.getDate() + (billingCycle === 'YEARLY' ? 365 : 30));

    const result = await prisma.$transaction(async (tx) => {
      const updatedPayment = await tx.subscriptionPayment.update({
        where: { id: paymentId },
        data: {
          status: 'Paid',
          paymentDate: new Date(),
          dueDate: nextBillingDate
        }
      });

      const updatedCompany = await tx.company.update({
        where: { id: payment.companyId },
        data: {
          planId: payment.planId,
          billingCycle,
          nextBillingDate
        },
        include: { plan: true }
      });

      const existingPendingTx = await tx.transaction.findFirst({
        where: {
          companyId: payment.companyId,
          type: 'SUBSCRIPTION',
          amount: payment.amount,
          status: 'Pending'
        },
        orderBy: { createdAt: 'desc' }
      });

      if (existingPendingTx) {
        await tx.transaction.update({
          where: { id: existingPendingTx.id },
          data: {
            status: 'Completed',
            description: `${payment.plan?.name || 'Abunəlik Planı'} abunəlik haqqı (${paymentId}, Admin təsdiqi: ${adminUser?.email || adminUser?.id || 'SuperAdmin'})`
          }
        });
      } else {
        const existingCompletedTx = await tx.transaction.findFirst({
          where: {
            companyId: payment.companyId,
            type: 'SUBSCRIPTION',
            amount: payment.amount,
            status: 'Completed',
            description: { contains: paymentId }
          }
        });

        if (!existingCompletedTx) {
          const txId = await generateUniqueId('TX', 'transaction');
          await tx.transaction.create({
            data: {
              id: txId,
              companyId: payment.companyId,
              type: 'SUBSCRIPTION',
              amount: Number(payment.amount),
              commission: 0,
              netAmount: 0,
              status: 'Completed',
              description: `${payment.plan?.name || 'Abunəlik Planı'} abunəlik haqqı (${paymentId}, Admin təsdiqi: ${adminUser?.email || adminUser?.id || 'SuperAdmin'})`
            }
          });
        }
      }

      return { payment: updatedPayment, company: updatedCompany };
    });

    return {
      success: true,
      paymentId: result.payment.id,
      status: result.payment.status,
      billingCycle,
      nextBillingDate,
      company: result.company
    };
  }
}

export const subscriptionsService = new SubscriptionsService();
export default subscriptionsService;
