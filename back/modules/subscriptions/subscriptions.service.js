import { Prisma } from '@prisma/client';
import prisma from '../../config/db.js';
import { generateExcel } from '../../utils/excel-generator.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import { ApiError } from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';
import { ledgerService } from '../finance/ledger.service.js';
import { notificationsService } from '../notifications/notifications.service.js';
import {
  resolveCompanyPlan,
  getPlanQuotas,
  getPlanEntitlements,
  DEFAULT_SUBSCRIPTION_PLANS,
  calculatePlanFinancials,
  generateFeaturesFromPlanRules
} from './plan.helper.js';

const generateDistinctLedgerId = async (prefix, modelName, usedIds = new Set()) => {
  let id = await generateUniqueId(prefix, modelName);
  while (usedIds.has(id)) {
    id = await generateUniqueId(prefix, modelName);
  }
  usedIds.add(id);
  return id;
};

const formatActorLabel = (actor) => {
  if (!actor) return 'SuperAdmin';
  const identity = actor.name || actor.email || actor.id || 'Admin';
  const role = actor.role || 'SuperAdmin';
  return `${identity} (${role})`;
};

const buildInvoiceNumber = (payment) => {
  if (payment?.invoiceNumber) return payment.invoiceNumber;
  const rawId = String(payment?.id || '').replace(/^SPY-/, '');
  return `INV-${rawId}`;
};

const notifyCompanyBillingEvent = async (companyId, { type, title, message }) => {
  try {
    if (!companyId) return;
    notificationsService.emitToRooms([`company:${companyId}`], 'notification', {
      type: type || 'BILLING',
      title,
      message,
      createdAt: new Date()
    });

    const recipients = await prisma.user.findMany({
      where: {
        companyId,
        deletedAt: null,
        role: ROLES.VENDOR,
        agencyRole: { in: ['OWNER', 'ACCOUNTANT'] }
      },
      select: { id: true, email: true }
    });

    if (recipients.length > 0) {
      await Promise.all(
        recipients.map((u) =>
          notificationsService.send({
            userId: u.id,
            email: u.email,
            type: type || 'BILLING',
            title,
            message
          })
        )
      );
    } else {
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { email: true }
      });
      if (company?.email) {
        await notificationsService.send({
          email: company.email,
          type: type || 'BILLING',
          title,
          message
        });
      }
    }
  } catch (err) {
    console.warn('[Subscriptions Notification Error]:', err?.message || err);
  }
};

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
    description: plan.description ?? '',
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
    allowInstantPayout: entitlements.allowInstantPayout,
    isActive: typeof plan.isActive === 'boolean' ? plan.isActive : true,
    sortOrder: Number.isFinite(Number(plan.sortOrder)) ? Number(plan.sortOrder) : 0,
    isPopular:
      typeof plan.isPopular === 'boolean'
        ? plan.isPopular
        : name.includes('Pro') || name.includes('Peşəkar'),
    features: parsePlanFeatures(plan.features),
    ...(plan._count?.companies !== undefined
      ? { activeSubscribersCount: plan._count.companies }
      : {}),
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
    const existingPlans = await prisma.subscriptionPlan.findMany({
      where: { id: { in: DEFAULT_SUBSCRIPTION_PLANS.map((p) => p.id) } },
      select: { id: true, description: true, sortOrder: true }
    });
    const existingMap = new Map(existingPlans.map((p) => [p.id, p]));

    for (const p of DEFAULT_SUBSCRIPTION_PLANS) {
      const existing = existingMap.get(p.id);
      if (!existing) {
        await prisma.subscriptionPlan.create({ data: p });
      } else {
        const patch = {};
        if ((existing.description === null || existing.description === '') && p.description) {
          patch.description = p.description;
        }
        if (existing.sortOrder === null || existing.sortOrder === undefined) {
          patch.sortOrder = p.sortOrder;
        }
        if (Object.keys(patch).length > 0) {
          await prisma.subscriptionPlan.update({
            where: { id: p.id },
            data: patch
          });
        }
      }
    }
  }

  async getAllPlans(options = {}) {
    const { includeArchived = false } = options;
    const totalCount = await prisma.subscriptionPlan.count();
    if (totalCount === 0) {
      await this.ensureDefaultPlans();
    }

    const plans = await prisma.subscriptionPlan.findMany({
      where: includeArchived ? {} : { isActive: true },
      include: {
        _count: {
          select: {
            companies: { where: { deletedAt: null } }
          }
        }
      },
      orderBy: [{ sortOrder: 'asc' }, { monthlyPrice: 'asc' }]
    });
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
    const allowInstantPayout = parseOptionalBool(data.allowInstantPayout, false);
    const isPopular = parseOptionalBool(data.isPopular, false);
    const isActive = parseOptionalBool(data.isActive, true);
    const sortOrderRaw = parseSafeFloat(data.sortOrder, 0);
    const sortOrder = Number.isInteger(sortOrderRaw) ? sortOrderRaw : Math.round(sortOrderRaw);
    const description =
      data.description !== undefined ? String(data.description || '').trim() || null : null;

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
      allowInstantPayout,
      isPopular,
      isActive,
      sortOrder,
      description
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
    if (data.description !== undefined) {
      updateData.description = String(data.description || '').trim() || null;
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
    if (data.allowInstantPayout !== undefined) updateData.allowInstantPayout = Boolean(data.allowInstantPayout);
    if (data.isPopular !== undefined) updateData.isPopular = Boolean(data.isPopular);
    if (data.isActive !== undefined) updateData.isActive = Boolean(data.isActive);
    if (data.sortOrder !== undefined) {
      const sortOrderVal = parseSafeFloat(data.sortOrder);
      if (sortOrderVal !== undefined) {
        updateData.sortOrder = Math.round(sortOrderVal);
      }
    }

    const numericRuleKeys = ['monthlyPrice', 'domesticCommission', 'foreignCommission'];
    const scalarRuleKeys = [
      'maxTours',
      'maxMembers',
      'maxPromos',
      'maxApiKeys',
      'adDiscountPercent',
      'yearlyDiscountPercent',
      'canUseTeamRBAC',
      'canUsePromos',
      'canUseTenderBoard',
      'canUseYieldAnalytics',
      'canExportManifest',
      'canExportEQaime',
      'allowInstantPayout'
    ];
    const rulesChanged =
      numericRuleKeys.some(
        (k) => updateData[k] !== undefined && Number(updateData[k]) !== Number(existing[k])
      ) ||
      scalarRuleKeys.some(
        (k) => updateData[k] !== undefined && updateData[k] !== existing[k]
      );

    const mergedRuleSnapshot = { ...existing, ...updateData };
    const existingFeatures = parsePlanFeatures(existing.features);

    if (data.autoSyncFeatures === true) {
      updateData.features = JSON.stringify(generateFeaturesFromPlanRules(mergedRuleSnapshot));
    } else if (data.features !== undefined) {
      const cleaned = Array.isArray(data.features)
        ? data.features.map((f) => String(f).trim()).filter(Boolean)
        : [];
      const featuresModifiedByCaller = JSON.stringify(cleaned) !== JSON.stringify(existingFeatures);

      if (cleaned.length === 0 || (rulesChanged && data.autoSyncFeatures !== false && !featuresModifiedByCaller)) {
        updateData.features = JSON.stringify(generateFeaturesFromPlanRules(mergedRuleSnapshot));
      } else {
        updateData.features = JSON.stringify(cleaned);
      }
    } else if (rulesChanged && data.autoSyncFeatures !== false) {
      updateData.features = JSON.stringify(generateFeaturesFromPlanRules(mergedRuleSnapshot));
    }

    const updated = await prisma.subscriptionPlan.update({
      where: { id },
      data: updateData,
      include: {
        _count: {
          select: {
            companies: { where: { deletedAt: null } }
          }
        }
      }
    });
    return formatPlan(updated);
  }

  async togglePlanActive(id, isActive) {
    const existing = await prisma.subscriptionPlan.findUnique({ where: { id } });
    if (!existing) throw ApiError.notFound('Abunəlik planı tapılmadı.');

    const targetActive = isActive !== undefined ? Boolean(isActive) : !existing.isActive;
    const updated = await prisma.subscriptionPlan.update({
      where: { id },
      data: { isActive: targetActive },
      include: {
        _count: {
          select: {
            companies: { where: { deletedAt: null } }
          }
        }
      }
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
        deletedAt: null
      },
      include: {
        plan: true,
        payments: {
          orderBy: { paymentDate: 'desc' }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return companies.map((c) => {
      const lastPayment = c.payments[0] || null;
      const pendingInvoicesCount = c.payments.filter(
        (p) => p.status === 'Pending' || p.status === 'Overdue'
      ).length;
      let delayStatus = 'Gecikmə yoxdur';
      if (
        lastPayment &&
        ['Pending', 'Overdue'].includes(lastPayment.status) &&
        new Date() > new Date(lastPayment.dueDate)
      ) {
        delayStatus = 'Borclu/Gecikib';
      }

      return {
        companyId: c.id,
        companyName: c.name,
        email: c.email || null,
        planId: c.planId || null,
        planName: c.plan ? c.plan.name : 'Başlanğıc (Starter)',
        status: c.status,
        availableBalance: Number(c.availableBalance || 0),
        billingCycle: c.billingCycle || 'MONTHLY',
        nextBillingDate: c.nextBillingDate || null,
        pendingInvoicesCount,
        delayStatus,
        nextPaymentDate: c.nextBillingDate || (lastPayment ? lastPayment.dueDate : null),
        payments: c.payments.map((p) => ({
          ...p,
          amount: Number(p.amount || 0),
          invoiceNumber: buildInvoiceNumber(p)
        }))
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

    return payments.map((p) => {
      const isWalletTopup = p.type === 'WALLET_TOPUP';
      return {
        id: p.id,
        type: p.type || 'SUBSCRIPTION',
        invoiceNumber: buildInvoiceNumber(p),
        planId: p.planId,
        planName: isWalletTopup ? 'Balans Artımı (Top-up)' : (p.plan?.name || 'Abunəlik Planı'),
        amount: Number(p.amount),
        currency: 'AZN',
        paymentDate: p.paymentDate,
        dueDate: p.dueDate,
        status: p.status,
        paymentMethod: p.paymentMethod || (p.status === 'Pending' ? 'BANK_TRANSFER' : 'BALANCE'),
        billingCycle: p.billingCycle || 'MONTHLY',
        period: isWalletTopup ? 'Birdəfəlik' : (p.billingCycle === 'YEARLY' ? '1 İl' : '1 Ay'),
        proofUrl: p.proofUrl || null,
        paymentReference: p.paymentReference || null,
        approvedBy: p.approvedBy || null,
        approvedAt: p.approvedAt || null,
        rejectedReason: p.rejectedReason || null
      };
    });
  }

  async getInvoiceDetails(companyId, paymentId) {
    const payment = await prisma.subscriptionPayment.findFirst({
      where: companyId ? { id: paymentId, companyId } : { id: paymentId },
      include: { plan: true, company: true }
    });

    if (!payment) throw ApiError.notFound('Faktura tapılmadı.');

    const company = payment.company;
    const plan = payment.plan;
    const amount = Number(payment.amount);
    const isWalletTopup = payment.type === 'WALLET_TOPUP';

    return {
      invoiceNumber: buildInvoiceNumber(payment),
      id: payment.id,
      type: payment.type || 'SUBSCRIPTION',
      issueDate: payment.paymentDate,
      dueDate: payment.dueDate,
      status: payment.status,
      currency: 'AZN',
      proofUrl: payment.proofUrl || null,
      paymentReference: payment.paymentReference || null,
      approvedBy: payment.approvedBy || null,
      approvedAt: payment.approvedAt || null,
      rejectedReason: payment.rejectedReason || null,
      seller: {
        name: process.env.PLATFORM_LEGAL_NAME || 'TOURSALES MMC',
        voen: process.env.PLATFORM_VOEN || '1405987121',
        address: process.env.PLATFORM_ADDRESS || 'Bakı, Azərbaycan',
        email: process.env.PLATFORM_BILLING_EMAIL || 'billing@toursales.az',
        phone: process.env.SUPPORT_PHONE || 'Təyin edilməyib',
        iban: process.env.PLATFORM_BANK_IBAN || process.env.PLATFORM_IBAN || 'Təyin edilməyib'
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
          description: isWalletTopup
            ? 'Platforma Vendor Balansının Artırılması (Wallet Top-up)'
            : `${plan?.name || 'Abunəlik Planı'} xidməti üzrə lisenziya haqqı`,
          period: isWalletTopup ? 'Birdəfəlik' : (payment.billingCycle === 'YEARLY' ? '1 İl' : '1 Ay'),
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
    if (!isSuperAdmin && plan.isActive === false) {
      throw ApiError.badRequest('Bu abunəlik planı hazırda arxivləşdirilib və seçilə bilməz.');
    }

    let cardLast4 = payload?.cardLast4 ? String(payload.cardLast4).replace(/\D/g, '') : null;
    if (paymentMethod === 'CARD') {
      if (payload?.cardNumber) {
        const digits = String(payload.cardNumber).replace(/\D/g, '');
        if (digits.length < 12 || digits.length > 19) {
          throw ApiError.badRequest('Kart nömrəsi düzgün formatda deyil.');
        }
        cardLast4 = digits.slice(-4);
      } else if (cardLast4 && cardLast4.length !== 4) {
        throw ApiError.badRequest('Kartın son 4 rəqəmi düzgün formatda deyil.');
      }
    }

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
    const yearlyDiscountPercent = targetEntitlements.yearlyDiscountPercent ?? 20;
    const yearlyDiscountFactor = 1 - yearlyDiscountPercent / 100;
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
    const invoiceNumber = `INV-${paymentId.replace('SPY-', '')}`;
    const txId = await generateUniqueId('TX', 'transaction');
    const cycleLabel = billingCycle === 'YEARLY' ? `İllik -${yearlyDiscountPercent}%` : 'Aylıq';
    const paymentReference =
      payload?.paymentReference
        ? String(payload.paymentReference).trim()
        : paymentMethod === 'CARD' && cardLast4
          ? `CARD-****${cardLast4}`
          : null;
    const proofUrl = payload?.proofUrl ? String(payload.proofUrl).trim() : null;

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
            description: `${plan.name} abunəlik haqqı (Balansdan ödəniş, ${cycleLabel}, ${invoiceNumber}, ${paymentId})`
          }
        });
      } else if (paymentMethod === 'CARD') {
        // Onlayn Bank Kartı ilə ödəniş: dərhal aktivləşir (xarici kart ödənişi olduğu üçün platforma balansından çıxılmır)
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
            description: `${plan.name} abunəlik haqqı (Onlayn Kart${cardLast4 ? ` *${cardLast4}` : ''}, ${cycleLabel}, ${invoiceNumber}, ${paymentId})`
          }
        });
      } else if (isSuperAdmin && paymentMethod !== 'BANK_TRANSFER') {
        // SuperAdmin birbaşa aktivləşdirməsi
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
            description: `${plan.name} abunəlik haqqı (SuperAdmin aktivasiyası, ${paymentMethod}, ${invoiceNumber}, ${paymentId})`
          }
        });
      } else {
        // BANK_TRANSFER: ödəniş təsdiqi olmadan plan dərhal yüksəldilmir; Pending faktura yaradılır.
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
            description: `${plan.name} abunəlik fakturası (Bank Köçürməsi, ${cycleLabel}, ${invoiceNumber}, ${paymentId}) - Ödəniş təsdiqi gözlənilir`
          }
        });
      }

      await tx.subscriptionPayment.create({
        data: {
          id: paymentId,
          companyId,
          type: 'SUBSCRIPTION',
          planId,
          amount: chargeAmount,
          paymentMethod,
          billingCycle,
          invoiceNumber,
          proofUrl,
          paymentReference,
          status: paymentStatus,
          paymentDate: new Date(),
          dueDate: nextBillingDate
        }
      });

      return {
        updatedCompany,
        paymentId,
        invoiceNumber,
        paymentStatus,
        chargeAmount
      };
    });

    const isPending = result.paymentStatus === 'Pending';
    const successMsg = isPending
      ? `'${plan.name}' planı üçün #${result.invoiceNumber} nömrəli ödəniş fakturası yaradıldı. Ödəniş təsdiq edildikdən sonra abunəlik planınız aktivləşdiriləcəkdir.`
      : `Abunəlik planınız uğurla '${plan.name}' (${billingCycle === 'YEARLY' ? 'İllik' : 'Aylıq'}) olaraq aktivləşdirildi.`;

    return {
      success: true,
      message: successMsg,
      paymentId: result.paymentId,
      invoiceNumber: result.invoiceNumber,
      status: result.paymentStatus,
      paymentMethod,
      planActivated: !isPending,
      company: result.updatedCompany
    };
  }

  // --- VENDOR INVOICE PROOF & CANCEL ---
  async uploadPaymentProof(companyId, paymentId, payload = {}, actorUser = null) {
    const payment = await prisma.subscriptionPayment.findFirst({
      where: companyId ? { id: paymentId, companyId } : { id: paymentId }
    });
    if (!payment) {
      throw ApiError.notFound('Ödəniş fakturası tapılmadı.');
    }

    if (!['Pending', 'Overdue'].includes(payment.status)) {
      throw ApiError.badRequest('Yalnız gözləmədə və ya gecikmiş fakturalar üçün ödəniş qəbzi yüklənə bilər.');
    }

    const proofUrl = payload?.proofUrl !== undefined ? String(payload.proofUrl || '').trim() : undefined;
    const paymentReference =
      payload?.paymentReference !== undefined ? String(payload.paymentReference || '').trim() : undefined;

    if (!proofUrl && !paymentReference) {
      throw ApiError.badRequest('Ödəniş qəbzi linki (proofUrl) və ya ödəniş istinad nömrəsi daxil edilməlidir.');
    }

    const updateData = {};
    if (proofUrl !== undefined) updateData.proofUrl = proofUrl || null;
    if (paymentReference !== undefined) updateData.paymentReference = paymentReference || null;

    const updated = await prisma.subscriptionPayment.update({
      where: { id: paymentId },
      data: updateData
    });

    await prisma.auditLog
      .create({
        data: {
          id: await generateUniqueId('AUD', 'auditLog'),
          tenantId: payment.companyId,
          entityName: 'SubscriptionPayment',
          entityId: paymentId,
          action: 'UPLOAD_PAYMENT_PROOF',
          performedBy: formatActorLabel(actorUser),
          newValues: JSON.stringify(updateData)
        }
      })
      .catch((err) => console.warn('[AuditLog] UPLOAD_PAYMENT_PROOF xətası:', err?.message));

    return {
      success: true,
      paymentId: updated.id,
      invoiceNumber: buildInvoiceNumber(updated),
      status: updated.status,
      proofUrl: updated.proofUrl,
      paymentReference: updated.paymentReference,
      message: 'Ödəniş təsdiq sənədi uğurla yükləndi və admin yoxlanışına göndərildi.'
    };
  }

  async cancelPendingPayment(companyId, paymentId, actorUser = null) {
    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.subscriptionPayment.findFirst({
        where: companyId ? { id: paymentId, companyId } : { id: paymentId }
      });
      if (!payment) {
        throw ApiError.notFound('Faktura tapılmadı.');
      }

      const transition = await tx.subscriptionPayment.updateMany({
        where: {
          id: paymentId,
          status: { in: ['Pending', 'Overdue'] }
        },
        data: { status: 'Cancelled' }
      });

      if (transition.count === 0) {
        throw ApiError.badRequest('Yalnız gözləmədə olan fakturalar ləğv edilə bilər.');
      }

      let relatedTx = await tx.transaction.findFirst({
        where: {
          companyId: payment.companyId,
          status: 'Pending',
          description: { contains: paymentId, mode: 'insensitive' }
        },
        orderBy: { createdAt: 'desc' }
      });

      if (!relatedTx) {
        relatedTx = await tx.transaction.findFirst({
          where: {
            companyId: payment.companyId,
            type: payment.type === 'WALLET_TOPUP' ? 'WALLET_TOPUP' : 'SUBSCRIPTION',
            amount: payment.amount,
            status: 'Pending'
          },
          orderBy: { createdAt: 'desc' }
        });
      }

      if (relatedTx) {
        await tx.transaction.update({
          where: { id: relatedTx.id },
          data: { status: 'Cancelled' }
        });
      }

      return payment;
    });

    await prisma.auditLog
      .create({
        data: {
          id: await generateUniqueId('AUD', 'auditLog'),
          tenantId: result.companyId,
          entityName: 'SubscriptionPayment',
          entityId: paymentId,
          action: 'CANCEL_PAYMENT',
          performedBy: formatActorLabel(actorUser),
          oldValues: JSON.stringify({ status: result.status }),
          newValues: JSON.stringify({ status: 'Cancelled' })
        }
      })
      .catch((err) => console.warn('[AuditLog] CANCEL_PAYMENT xətası:', err?.message));

    return {
      success: true,
      paymentId,
      invoiceNumber: buildInvoiceNumber(result),
      status: 'Cancelled',
      message: 'Faktura ləğv edildi.'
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
        const planEntitlements = getPlanEntitlements(plan);
        const yearlyDiscountPercent = planEntitlements.yearlyDiscountPercent ?? 20;
        const yearlyFactor = 1 - yearlyDiscountPercent / 100;
        const chargeAmount = billingCycle === 'YEARLY'
          ? Math.round(monthlyPrice * 12 * yearlyFactor)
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
        const invoiceNumber = `INV-${paymentId.replace('SPY-', '')}`;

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
                description: `${plan.name} abunəlik haqqı (Avtomatik ${billingCycle === 'YEARLY' ? 'illik' : 'aylıq'} yenilənmə, ${invoiceNumber}, ${paymentId})`
              }
            });

            await tx.subscriptionPayment.create({
              data: {
                id: paymentId,
                companyId: company.id,
                type: 'SUBSCRIPTION',
                planId: plan.id,
                amount: chargeAmount,
                paymentMethod: 'BALANCE',
                billingCycle,
                invoiceNumber,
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
              type: 'SUBSCRIPTION',
              planId: plan.id,
              amount: chargeAmount,
              paymentMethod: 'BALANCE',
              billingCycle,
              invoiceNumber,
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

  // --- SUPERADMIN INVOICE QUEUE, CONFIRM, REJECT & DIRECT PLAN ASSIGNMENT ---
  async getAdminInvoices(filters = {}) {
    const { status, type, companyId, search } = filters;
    const where = {};

    if (status && String(status).toUpperCase() !== 'ALL') {
      const normalizedStatus = String(status).trim();
      const map = {
        PENDING: 'Pending',
        PAID: 'Paid',
        REJECTED: 'Rejected',
        OVERDUE: 'Overdue',
        CANCELLED: 'Cancelled'
      };
      where.status = map[normalizedStatus.toUpperCase()] || normalizedStatus;
    }

    if (type && String(type).toUpperCase() !== 'ALL') {
      where.type = String(type).trim().toUpperCase();
    }

    if (companyId) {
      where.companyId = String(companyId).trim();
    }

    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { id: { contains: q, mode: 'insensitive' } },
        { invoiceNumber: { contains: q, mode: 'insensitive' } },
        { paymentReference: { contains: q, mode: 'insensitive' } },
        { company: { name: { contains: q, mode: 'insensitive' } } },
        { plan: { name: { contains: q, mode: 'insensitive' } } }
      ];
    }

    const [payments, groupedCounts] = await Promise.all([
      prisma.subscriptionPayment.findMany({
        where,
        include: {
          company: { select: { id: true, name: true, email: true, voen: true } },
          plan: { select: { id: true, name: true } }
        },
        orderBy: { paymentDate: 'desc' }
      }),
      prisma.subscriptionPayment.groupBy({
        by: ['status'],
        _count: { id: true }
      })
    ]);

    const counts = { pending: 0, paid: 0, rejected: 0, total: 0 };
    for (const row of groupedCounts) {
      const c = row._count.id || 0;
      counts.total += c;
      if (row.status === 'Pending' || row.status === 'Overdue') counts.pending += c;
      else if (row.status === 'Paid') counts.paid += c;
      else if (row.status === 'Rejected') counts.rejected += c;
    }

    const invoices = payments.map((p) => {
      const isWalletTopup = p.type === 'WALLET_TOPUP';
      return {
        id: p.id,
        invoiceNumber: buildInvoiceNumber(p),
        type: p.type || 'SUBSCRIPTION',
        companyId: p.companyId,
        companyName: p.company?.name || 'Bilinməyən Şirkət',
        companyEmail: p.company?.email || null,
        companyVoen: p.company?.voen || null,
        planId: p.planId || null,
        planName: isWalletTopup ? 'Balans Artımı (Top-up)' : (p.plan?.name || 'Abunəlik Planı'),
        amount: Number(p.amount || 0),
        currency: 'AZN',
        paymentMethod: p.paymentMethod || 'BANK_TRANSFER',
        billingCycle: p.billingCycle || 'MONTHLY',
        status: p.status,
        proofUrl: p.proofUrl || null,
        paymentReference: p.paymentReference || null,
        approvedBy: p.approvedBy || null,
        approvedAt: p.approvedAt || null,
        rejectedReason: p.rejectedReason || null,
        paymentDate: p.paymentDate,
        dueDate: p.dueDate
      };
    });

    return { invoices, counts };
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

    const now = new Date();
    const adminLabel = formatActorLabel(adminUser);
    const isWalletTopup = payment.type === 'WALLET_TOPUP';
    const amountNum = Number(payment.amount || 0);
    const invoiceNumber = buildInvoiceNumber(payment);

    const billingCycle = (payment.billingCycle || 'MONTHLY').toUpperCase() === 'YEARLY' ? 'YEARLY' : 'MONTHLY';
    const nextBillingDate = new Date();
    nextBillingDate.setDate(nextBillingDate.getDate() + (billingCycle === 'YEARLY' ? 365 : 30));

    const result = await prisma.$transaction(async (tx) => {
      const transition = await tx.subscriptionPayment.updateMany({
        where: {
          id: paymentId,
          status: { in: ['Pending', 'Overdue'] }
        },
        data: {
          status: 'Paid',
          approvedBy: adminLabel,
          approvedAt: now,
          paymentDate: now,
          ...(isWalletTopup ? {} : { dueDate: nextBillingDate })
        }
      });

      if (transition.count === 0) {
        throw ApiError.badRequest('Bu ödəniş artıq emal edilib.');
      }

      const updatedPayment = await tx.subscriptionPayment.findUnique({
        where: { id: paymentId },
        include: { plan: true }
      });

      let updatedCompany;
      if (isWalletTopup) {
        updatedCompany = await tx.company.update({
          where: { id: payment.companyId },
          data: {
            availableBalance: { increment: amountNum }
          },
          include: { plan: true }
        });

        let existingPendingTx = await tx.transaction.findFirst({
          where: {
            companyId: payment.companyId,
            type: 'WALLET_TOPUP',
            status: 'Pending',
            description: { contains: paymentId, mode: 'insensitive' }
          },
          orderBy: { createdAt: 'desc' }
        });

        if (!existingPendingTx) {
          existingPendingTx = await tx.transaction.findFirst({
            where: {
              companyId: payment.companyId,
              type: 'WALLET_TOPUP',
              amount: payment.amount,
              status: 'Pending'
            },
            orderBy: { createdAt: 'desc' }
          });
        }

        if (existingPendingTx) {
          await tx.transaction.update({
            where: { id: existingPendingTx.id },
            data: {
              status: 'Completed',
              netAmount: amountNum,
              description: `Balans artımı təsdiqləndi (${invoiceNumber}, ${paymentId}, Admin təsdiqi: ${adminLabel})`
            }
          });
        } else {
          const txId = await generateUniqueId('TX', 'transaction');
          await tx.transaction.create({
            data: {
              id: txId,
              companyId: payment.companyId,
              type: 'WALLET_TOPUP',
              amount: amountNum,
              commission: 0,
              netAmount: amountNum,
              status: 'Completed',
              description: `Balans artımı təsdiqləndi (${invoiceNumber}, ${paymentId}, Admin təsdiqi: ${adminLabel})`
            }
          });
        }

        if (amountNum > 0) {
          const accounts = await ledgerService.getOrCreateCompanyAccounts(payment.companyId, tx);
          const assetAccount = accounts.find((a) => a.type === 'ASSET');
          const liabilityAccount = accounts.find((a) => a.type === 'LIABILITY');
          if (assetAccount && liabilityAccount) {
            const usedIds = new Set();
            const journalId = await generateDistinctLedgerId('JRN', 'ledgerEntry', usedIds);
            const debitId = await generateDistinctLedgerId('LE', 'ledgerEntry', usedIds);
            const creditId = await generateDistinctLedgerId('LE', 'ledgerEntry', usedIds);
            const amtDec = new Prisma.Decimal(amountNum.toFixed(4));
            const zero = new Prisma.Decimal('0.0000');

            await tx.ledgerEntry.create({
              data: {
                id: debitId,
                journalId,
                accountId: assetAccount.id,
                entryType: 'DEBIT',
                debit: amtDec,
                credit: zero,
                currency: 'AZN',
                referenceType: 'WALLET_TOPUP',
                referenceId: paymentId,
                description: `Vendor balans artımı bank təsdiqi (Asset): ${amtDec.toFixed(2)} AZN (${invoiceNumber})`
              }
            });
            await tx.ledgerEntry.create({
              data: {
                id: creditId,
                journalId,
                accountId: liabilityAccount.id,
                entryType: 'CREDIT',
                debit: zero,
                credit: amtDec,
                currency: 'AZN',
                referenceType: 'WALLET_TOPUP',
                referenceId: paymentId,
                description: `Vendor əlçatan balans artırıldı (Liability): ${amtDec.toFixed(2)} AZN (${invoiceNumber})`
              }
            });
          }
        }
      } else {
        updatedCompany = await tx.company.update({
          where: { id: payment.companyId },
          data: {
            planId: payment.planId,
            billingCycle,
            nextBillingDate
          },
          include: { plan: true }
        });

        let existingPendingTx = await tx.transaction.findFirst({
          where: {
            companyId: payment.companyId,
            type: 'SUBSCRIPTION',
            status: 'Pending',
            description: { contains: paymentId, mode: 'insensitive' }
          },
          orderBy: { createdAt: 'desc' }
        });

        if (!existingPendingTx) {
          existingPendingTx = await tx.transaction.findFirst({
            where: {
              companyId: payment.companyId,
              type: 'SUBSCRIPTION',
              amount: payment.amount,
              status: 'Pending'
            },
            orderBy: { createdAt: 'desc' }
          });
        }

        if (existingPendingTx) {
          await tx.transaction.update({
            where: { id: existingPendingTx.id },
            data: {
              status: 'Completed',
              description: `${payment.plan?.name || 'Abunəlik Planı'} abunəlik haqqı (${invoiceNumber}, ${paymentId}, Admin təsdiqi: ${adminLabel})`
            }
          });
        } else {
          const existingCompletedTx = await tx.transaction.findFirst({
            where: {
              companyId: payment.companyId,
              type: 'SUBSCRIPTION',
              amount: payment.amount,
              status: 'Completed',
              description: { contains: paymentId, mode: 'insensitive' }
            }
          });

          if (!existingCompletedTx) {
            const txId = await generateUniqueId('TX', 'transaction');
            await tx.transaction.create({
              data: {
                id: txId,
                companyId: payment.companyId,
                type: 'SUBSCRIPTION',
                amount: amountNum,
                commission: 0,
                netAmount: 0,
                status: 'Completed',
                description: `${payment.plan?.name || 'Abunəlik Planı'} abunəlik haqqı (${invoiceNumber}, ${paymentId}, Admin təsdiqi: ${adminLabel})`
              }
            });
          }
        }
      }

      await tx.auditLog.create({
        data: {
          id: await generateUniqueId('AUD', 'auditLog'),
          tenantId: payment.companyId,
          entityName: 'SubscriptionPayment',
          entityId: paymentId,
          action: 'CONFIRM_PAYMENT',
          performedBy: adminLabel,
          oldValues: JSON.stringify({ status: payment.status }),
          newValues: JSON.stringify({
            status: 'Paid',
            type: payment.type,
            amount: amountNum,
            invoiceNumber,
            ...(isWalletTopup
              ? { availableBalance: Number(updatedCompany.availableBalance || 0) }
              : { planId: payment.planId, billingCycle })
          })
        }
      });

      return { payment: updatedPayment, company: updatedCompany };
    });

    await notifyCompanyBillingEvent(payment.companyId, {
      type: isWalletTopup ? 'WALLET_TOPUP_APPROVED' : 'SUBSCRIPTION_APPROVED',
      title: isWalletTopup ? 'Balans artımı təsdiqləndi' : 'Abunəlik fakturası təsdiqləndi',
      message: isWalletTopup
        ? `#${invoiceNumber} nömrəli ${amountNum.toFixed(2)} AZN balans artımı təsdiqləndi və balansınıza əlavə edildi.`
        : `#${invoiceNumber} nömrəli ödəniş təsdiqləndi və '${payment.plan?.name || 'Abunəlik'}' planınız aktivləşdirildi.`
    });

    return {
      success: true,
      paymentId: result.payment.id,
      invoiceNumber,
      type: result.payment.type,
      status: result.payment.status,
      approvedBy: result.payment.approvedBy,
      approvedAt: result.payment.approvedAt,
      billingCycle: isWalletTopup ? null : billingCycle,
      nextBillingDate: isWalletTopup ? null : nextBillingDate,
      availableBalance: Number(result.company.availableBalance || 0),
      company: result.company
    };
  }

  async rejectPendingPayment(paymentId, reason, adminUser) {
    const payment = await prisma.subscriptionPayment.findUnique({
      where: { id: paymentId },
      include: { plan: true, company: true }
    });

    if (!payment) {
      throw ApiError.notFound('Faktura tapılmadı.');
    }

    if (!['Pending', 'Overdue'].includes(payment.status)) {
      throw ApiError.badRequest('Yalnız gözləmədə və ya gecikmiş statuslu fakturalar rədd edilə bilər.');
    }

    const cleanReason = String(reason || '').trim() || 'Admin tərəfindən rədd edildi';
    const adminLabel = formatActorLabel(adminUser);
    const now = new Date();
    const invoiceNumber = buildInvoiceNumber(payment);

    const updated = await prisma.$transaction(async (tx) => {
      const transition = await tx.subscriptionPayment.updateMany({
        where: {
          id: paymentId,
          status: { in: ['Pending', 'Overdue'] }
        },
        data: {
          status: 'Rejected',
          rejectedReason: cleanReason,
          approvedBy: adminLabel,
          approvedAt: now
        }
      });

      if (transition.count === 0) {
        throw ApiError.badRequest('Bu faktura artıq emal edilib.');
      }

      let relatedTx = await tx.transaction.findFirst({
        where: {
          companyId: payment.companyId,
          status: 'Pending',
          description: { contains: paymentId, mode: 'insensitive' }
        },
        orderBy: { createdAt: 'desc' }
      });

      if (!relatedTx) {
        relatedTx = await tx.transaction.findFirst({
          where: {
            companyId: payment.companyId,
            type: payment.type === 'WALLET_TOPUP' ? 'WALLET_TOPUP' : 'SUBSCRIPTION',
            amount: payment.amount,
            status: 'Pending'
          },
          orderBy: { createdAt: 'desc' }
        });
      }

      if (relatedTx) {
        await tx.transaction.update({
          where: { id: relatedTx.id },
          data: {
            status: 'Rejected',
            description: `${relatedTx.description || ''} | Rədd səbəbi: ${cleanReason}`.trim()
          }
        });
      }

      await tx.auditLog.create({
        data: {
          id: await generateUniqueId('AUD', 'auditLog'),
          tenantId: payment.companyId,
          entityName: 'SubscriptionPayment',
          entityId: paymentId,
          action: 'REJECT_PAYMENT',
          performedBy: adminLabel,
          oldValues: JSON.stringify({ status: payment.status }),
          newValues: JSON.stringify({ status: 'Rejected', rejectedReason: cleanReason, invoiceNumber })
        }
      });

      return tx.subscriptionPayment.findUnique({ where: { id: paymentId } });
    });

    await notifyCompanyBillingEvent(payment.companyId, {
      type: 'INVOICE_REJECTED',
      title: 'Ödəniş fakturası rədd edildi',
      message: `#${invoiceNumber} nömrəli ödəniş rədd edildi. Səbəb: ${cleanReason}`
    });

    return {
      success: true,
      paymentId: updated.id,
      invoiceNumber,
      status: updated.status,
      rejectedReason: updated.rejectedReason,
      approvedBy: updated.approvedBy,
      approvedAt: updated.approvedAt,
      message: 'Faktura rədd edildi.'
    };
  }

  async assignCompanyPlan({ companyId, planId, billingCycle = 'MONTHLY', reason } = {}, adminUser) {
    if (!companyId || !planId) {
      throw ApiError.badRequest('Şirkət ID və Plan ID tələb olunur.');
    }

    const normalizedCycle = String(billingCycle || 'MONTHLY').toUpperCase();
    if (!['MONTHLY', 'YEARLY'].includes(normalizedCycle)) {
      throw ApiError.badRequest('Keçərsiz ödəniş dövrü.');
    }

    const [company, plan] = await Promise.all([
      prisma.company.findUnique({ where: { id: companyId }, include: { plan: true } }),
      prisma.subscriptionPlan.findUnique({ where: { id: planId } })
    ]);

    if (!company || company.deletedAt) throw ApiError.notFound('Şirkət tapılmadı.');
    if (!plan) throw ApiError.notFound('Abunəlik planı tapılmadı.');

    const nextBillingDate = new Date();
    if (normalizedCycle === 'YEARLY') {
      nextBillingDate.setFullYear(nextBillingDate.getFullYear() + 1);
    } else {
      nextBillingDate.setDate(nextBillingDate.getDate() + 30);
    }

    const adminLabel = formatActorLabel(adminUser);

    const updatedCompany = await prisma.$transaction(async (tx) => {
      const updated = await tx.company.update({
        where: { id: companyId },
        data: {
          planId,
          billingCycle: normalizedCycle,
          nextBillingDate
        },
        include: { plan: true }
      });

      await tx.auditLog.create({
        data: {
          id: await generateUniqueId('AUD', 'auditLog'),
          tenantId: companyId,
          entityName: 'Company',
          entityId: companyId,
          action: 'ASSIGN_SUBSCRIPTION_PLAN',
          performedBy: adminLabel,
          oldValues: JSON.stringify({
            planId: company.planId,
            planName: company.plan?.name || null,
            billingCycle: company.billingCycle
          }),
          newValues: JSON.stringify({
            planId: plan.id,
            planName: plan.name,
            billingCycle: normalizedCycle,
            reason: reason ? String(reason).trim() : null
          })
        }
      });

      return updated;
    });

    await notifyCompanyBillingEvent(companyId, {
      type: 'SUBSCRIPTION_ASSIGNED',
      title: 'Abunəlik planı yeniləndi',
      message: `Platforma administratoru şirkətinizin abunəlik planını '${plan.name}' (${normalizedCycle === 'YEARLY' ? 'İllik' : 'Aylıq'}) olaraq təyin etdi.`
    });

    return {
      success: true,
      message: `Şirkətə '${plan.name}' planı uğurla təyin edildi.`,
      company: updatedCompany
    };
  }
}

export const subscriptionsService = new SubscriptionsService();
export default subscriptionsService;
