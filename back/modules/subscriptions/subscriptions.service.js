import prisma from '../../config/db.js';
import { generateExcel } from '../../utils/excel-generator.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import { ApiError } from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';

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
  return {
    id: plan.id,
    name,
    monthlyPrice: Number(plan.monthlyPrice || 0),
    currency: 'AZN',
    domesticCommission: domestic,
    foreignCommission: foreign,
    commissionRate: domestic,
    maxTours: name.includes('Starter') ? 5 : name.includes('Pro') ? 50 : -1,
    isPopular: name.includes('Pro') || name.includes('Peşəkar'),
    features: parsePlanFeatures(plan.features),
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt
  };
};

const parseSafeFloat = (val, fallback = undefined) => {
  if (val === undefined || val === null || val === '') return fallback;
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
};

class SubscriptionsService {
  async getAllPlans() {
    const plans = await prisma.subscriptionPlan.findMany({
      orderBy: { monthlyPrice: 'asc' }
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

    const id = await generateUniqueId('SP', 'subscriptionPlan');
    const created = await prisma.subscriptionPlan.create({
      data: {
        id,
        name: String(data.name).trim(),
        monthlyPrice,
        domesticCommission,
        foreignCommission,
        features: JSON.stringify(Array.isArray(data.features) ? data.features : [])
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
      if (domesticCommission < 0) throw ApiError.badRequest('Komissiya faizi mənfi ola bilməz.');
      updateData.domesticCommission = domesticCommission;
    }
    if (foreignCommission !== undefined) {
      if (foreignCommission < 0) throw ApiError.badRequest('Xarici tur komissiya faizi mənfi ola bilməz.');
      updateData.foreignCommission = foreignCommission;
    }

    if (data.features !== undefined) {
      updateData.features = JSON.stringify(Array.isArray(data.features) ? data.features : []);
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

    const [activeToursCount, activeMembersCount, activeApiKeysCount] = await Promise.all([
      prisma.tour.count({ where: { companyId, deletedAt: null } }),
      prisma.user.count({ where: { companyId, deletedAt: null } }),
      prisma.apiKey.count({ where: { companyId, status: 'Active' } })
    ]);

    let plan = company.plan;
    if (!plan) {
      plan =
        (await prisma.subscriptionPlan.findFirst({ where: { name: { contains: 'Pro' } } })) ||
        (await prisma.subscriptionPlan.findFirst());
    }

    const parsedFeatures = parsePlanFeatures(plan?.features);
    const planName = plan ? plan.name : 'Peşəkar (Pro)';
    const maxTours = planName.includes('Starter') ? 5 : planName.includes('Pro') ? 50 : -1;
    const maxMembers = planName.includes('Starter') ? 1 : planName.includes('Pro') ? 5 : -1;
    const maxApiKeys = planName.includes('Starter') ? 0 : planName.includes('Pro') ? 2 : -1;

    const now = new Date();
    let daysLeft = 0;
    if (company.nextBillingDate) {
      const diffTime = new Date(company.nextBillingDate).getTime() - now.getTime();
      daysLeft = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
    }

    return {
      companyId: company.id,
      companyName: company.name,
      planId: plan ? plan.id : null,
      planName,
      monthlyPrice: plan ? Number(plan.monthlyPrice) : 49,
      domesticCommission: plan ? Number(plan.domesticCommission) : 5.0,
      foreignCommission: plan ? Number(plan.foreignCommission) : 7.0,
      commissionRate: plan ? Number(plan.domesticCommission) : 5.0,
      features: parsedFeatures,
      maxTours,
      activeToursCount,
      maxMembers,
      activeMembersCount,
      maxApiKeys,
      activeApiKeysCount,
      daysLeft,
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
      paymentMethod: p.status === 'Pending' ? 'Ödəniş gözlənilir' : 'Platforma Hesablaşma Balansı'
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
          period: '1 Ay',
          quantity: 1,
          unitPrice: amount,
          total: amount
        }
      ],
      subtotal: amount,
      tax: 0.0,
      total: amount,
      paymentMethod: payment.status === 'Pending' ? 'Bank Köçürməsi / Onlayn Ödəniş Gözlənilir' : 'Platforma Hesablaşma Balansı'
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

    if (!['BALANCE', 'CARD', 'BANK_TRANSFER'].includes(paymentMethod)) {
      throw ApiError.badRequest('Keçərsiz ödəniş üsulu.');
    }

    const plan = await prisma.subscriptionPlan.findUnique({ where: { id: planId } });
    if (!plan) throw ApiError.notFound('Abunəlik planı tapılmadı.');

    // 1. Ağıllı Downgrade Guard (Aktiv turlar limiti yoxlanışı)
    const targetMaxTours = plan.name?.includes('Starter') ? 5 : plan.name?.includes('Pro') ? 50 : -1;
    if (targetMaxTours !== -1) {
      const activeToursCount = await prisma.tour.count({
        where: { companyId, status: 'Active', deletedAt: null }
      });
      if (activeToursCount > targetMaxTours) {
        throw ApiError.badRequest(
          `Planı '${plan.name}' səviyyəsinə endirə bilməzsiniz. Sizin hazırda ${activeToursCount} aktiv turunuz var, lakin bu plan yalnız maksimum ${targetMaxTours} aktiv tura icazə verir. Zəhmət olmasa, əvvəlcə ən azı ${activeToursCount - targetMaxTours} turu arxivləşdirin və ya deaktiv edin.`
        );
      }
    }

    // 2. Qiymət hesablanması
    const monthlyPrice = Number(plan.monthlyPrice || 0);
    let chargeAmount = 0;
    if (monthlyPrice > 0) {
      chargeAmount = billingCycle === 'YEARLY' ? Math.round(monthlyPrice * 12 * 0.8) : monthlyPrice;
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
          data: { planId, nextBillingDate },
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
          data: { planId, nextBillingDate },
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

        const monthlyPrice = Number(plan.monthlyPrice || 0);
        const nextDate = new Date(Math.max(now.getTime(), new Date(company.nextBillingDate || now).getTime()));
        nextDate.setDate(nextDate.getDate() + 30);

        if (monthlyPrice === 0) {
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
              availableBalance: { gte: monthlyPrice }
            },
            data: {
              availableBalance: { decrement: monthlyPrice },
              nextBillingDate: nextDate
            }
          });

          if (deducted.count > 0) {
            await tx.transaction.create({
              data: {
                id: txId,
                companyId: company.id,
                type: 'SUBSCRIPTION',
                amount: monthlyPrice,
                commission: 0,
                netAmount: -monthlyPrice,
                status: 'Completed',
                description: `${plan.name} abunəlik haqqı (Avtomatik aylıq yenilənmə)`
              }
            });

            await tx.subscriptionPayment.create({
              data: {
                id: paymentId,
                companyId: company.id,
                planId: plan.id,
                amount: monthlyPrice,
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
              amount: monthlyPrice,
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
}

export const subscriptionsService = new SubscriptionsService();
export default subscriptionsService;
