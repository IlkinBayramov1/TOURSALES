import prisma from '../../config/db.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import ApiError from '../../core/api.error.js';
import { resolveCompanyPlan, getPlanEntitlements } from '../subscriptions/plan.helper.js';

function parseFirstTourImage(imagesField) {
  if (!imagesField) return null;
  if (Array.isArray(imagesField)) return imagesField[0] || null;
  if (typeof imagesField === 'string') {
    try {
      const parsed = JSON.parse(imagesField);
      if (Array.isArray(parsed)) return parsed[0] || null;
      return typeof parsed === 'string' ? parsed : null;
    } catch {
      return imagesField;
    }
  }
  return null;
}

const DEFAULT_AD_PACKAGES = [
  {
    id: 'ADP-7D',
    name: '7 Günlük Standart Vitrin',
    durationDays: 7,
    price: 35.0,
    features: JSON.stringify([
      'Turlar siyahısında "Önə Çıxan" nişanı',
      'Axtarış nəticələrində ön sıralar',
      'Həftəlik baxış və klik analitikası',
      'Bütün mobil və desktop cihazlarda göstərilmə'
    ])
  },
  {
    id: 'ADP-14D',
    name: '14 Günlük VIP Qızıl Nişan',
    durationDays: 14,
    price: 65.0,
    features: JSON.stringify([
      'Qızıl "VIP Sponsor" nişanı',
      'Axtarışda 1-ci sırada prioritet',
      'Yan panel və bənzər turlarda tövsiyə',
      '2 həftəlik ətraflı konversiya hesabatı',
      'Təkanverici xüsusi rəng vurğusu'
    ])
  },
  {
    id: 'ADP-30D',
    name: '30 Günlük Platin Hərtərəfli',
    durationDays: 30,
    price: 120.0,
    features: JSON.stringify([
      'Ana səhifə Hero Banner rotasiyası',
      'Kataloqda ən üst mövqe (1-ci yer)',
      'VIP qızıl çərçivə və vizual vurğu',
      'Müştəri rezervasiya zəmanəti dəstəyi',
      '30 günlük tam ROI & gəlir analitikası'
    ])
  }
];

class AdsService {
  async ensureDefaultPackages() {
    for (const pkg of DEFAULT_AD_PACKAGES) {
      await prisma.adPackage.upsert({
        where: { id: pkg.id },
        update: {},
        create: pkg
      });
    }
  }

  // Reklam paketləri
  async getPackages() {
    let packages = await prisma.adPackage.findMany({
      orderBy: { price: 'asc' }
    });

    if (packages.length === 0) {
      await this.ensureDefaultPackages();
      packages = await prisma.adPackage.findMany({
        orderBy: { price: 'asc' }
      });
    }

    return packages.map((pkg) => {
      let parsedFeatures = [];
      try {
        parsedFeatures = JSON.parse(pkg.features);
      } catch {
        parsedFeatures = [pkg.features];
      }
      return {
        ...pkg,
        price: Number(pkg.price),
        features: parsedFeatures
      };
    });
  }

  async createPackage(data) {
    const id = await generateUniqueId('ADP', 'adPackage');
    return prisma.adPackage.create({
      data: {
        id,
        name: data.name || `${data.durationDays} Günlük Reklam Paketi`,
        durationDays: parseInt(data.durationDays, 10),
        price: parseFloat(data.price),
        features: typeof data.features === 'string' ? data.features : JSON.stringify(data.features || [])
      }
    });
  }

  // Reklam almaq (Vendor / SuperAdmin)
  async purchaseAd(companyId, data, user = null) {
    const { tourId, packageId, position, title, imageUrl, linkUrl, paymentMethod = 'BALANCE' } = data;
    const normalizedMethod = String(paymentMethod || 'BALANCE').toUpperCase();

    let adPackage = await prisma.adPackage.findUnique({ where: { id: packageId } });
    if (!adPackage && DEFAULT_AD_PACKAGES.some((p) => p.id === packageId)) {
      await this.ensureDefaultPackages();
      adPackage = await prisma.adPackage.findUnique({ where: { id: packageId } });
    }
    if (!adPackage) throw ApiError.notFound('Reklam paketi tapılmadı.');

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      include: { plan: true }
    });
    if (!company) throw ApiError.notFound('Şirkət tapılmadı.');

    const plan = await resolveCompanyPlan(company);
    const { adDiscountPercent } = getPlanEntitlements(plan);

    const originalPrice = Number(adPackage.price);
    if (!Number.isFinite(originalPrice) || originalPrice < 0) {
      throw ApiError.badRequest('Reklam paketi qiyməti etibarsızdır.');
    }
    const price = Math.round(originalPrice * (1 - adDiscountPercent / 100) * 100) / 100;

    let tour = null;
    let finalTitle = title;
    let finalImage = imageUrl;
    let finalLink = linkUrl;

    if (tourId) {
      tour = await prisma.tour.findFirst({ where: { id: tourId, deletedAt: null } });
      if (!tour) throw ApiError.notFound('Tur tapılmadı.');
      if (tour.companyId !== companyId) throw ApiError.forbidden('Bu tura yalnız öz sahibi reklam ala bilər.');

      if (!finalTitle) finalTitle = tour.title;
      if (!finalImage) finalImage = parseFirstTourImage(tour.images);
      if (!finalLink) finalLink = `/tours/${tour.id}`;
    }

    if (!finalTitle) {
      throw ApiError.badRequest('Reklam üçün başlıq və ya tur seçilməlidir.');
    }

    const adId = await generateUniqueId('AD', 'ad');
    const startDate = new Date();
    const endDate = new Date();
    endDate.setDate(startDate.getDate() + adPackage.durationDays);

    const isBalancePayment = normalizedMethod === 'BALANCE';
    const isCardPayment = normalizedMethod === 'CARD';
    const isImmediateActivation = isBalancePayment || isCardPayment;
    const initialAdStatus = isImmediateActivation ? 'Active' : 'PendingPayment';
    const cardLast4 = isCardPayment
      ? String(data.cardLast4 || '').replace(/\D/g, '').slice(-4)
      : '';

    // Atomik tranzaksiya (Balans yoxlanışı və çıxılması daxildə atomik icra olunur)
    const ad = await prisma.$transaction(async (tx) => {
      if (isBalancePayment) {
        const balanceUpdate = await tx.company.updateMany({
          where: {
            id: companyId,
            availableBalance: { gte: price }
          },
          data: {
            availableBalance: { decrement: price }
          }
        });

        if (balanceUpdate.count === 0) {
          const freshCompany = await tx.company.findUnique({
            where: { id: companyId },
            select: { availableBalance: true }
          });
          const currentBalance = Number(freshCompany?.availableBalance || 0);
          throw ApiError.badRequest(
            `Platforma balansınızda kifayət qədər vəsait yoxdur. Tələb olunan: ${price} AZN, Mövcud balans: ${currentBalance} AZN.`
          );
        }
      }

      // 2. Tranzaksiya loqu yaradırıq
      const txId = await generateUniqueId('TX', 'transaction');
      const invoiceRef = `INV-AD-${Date.now().toString().slice(-6)}`;
      let paymentDesc = `"${finalTitle}" üçün reklam paketi (${adPackage.name || adPackage.durationDays + ' Gün'}) alışı.`;
      if (isCardPayment) {
        paymentDesc += ` (Ödəniş Metodu: Bank Kartı${cardLast4 ? ` •••• ${cardLast4}` : ''} — Dərhal təsdiqləndi)`;
      } else if (normalizedMethod === 'INVOICE') {
        paymentDesc += ` (Ödəniş Metodu: B2B Faktura #${invoiceRef} - Admin təsdiqi gözlənilir)`;
      }

      await tx.transaction.create({
        data: {
          id: txId,
          companyId,
          type: 'MARKETING_AD',
          amount: price,
          netAmount: isBalancePayment ? -price : 0,
          status: isImmediateActivation ? 'Completed' : 'Pending_Verification',
          description: paymentDesc
        }
      });

      // 3. Reklamı yaradırıq (Balans və Kart ödənişlərində dərhal 'Active', B2B Fakturada 'PendingPayment')
      const createdAd = await tx.ad.create({
        data: {
          id: adId,
          companyId,
          tourId: tourId || null,
          packageId,
          title: finalTitle,
          imageUrl: finalImage || null,
          linkUrl: finalLink || null,
          position: position || 'HERO',
          amountPaid: isImmediateActivation ? price : 0,
          startDate,
          endDate,
          status: initialAdStatus,
          viewCount: 0,
          clicksCount: 0,
          bookingCount: 0
        },
        include: {
          tour: { select: { id: true, title: true, price: true, images: true } },
          package: true
        }
      });

      return createdAd;
    });

    // 4. Audit Log qeydiyyatı
    await prisma.auditLog.create({
      data: {
        id: await generateUniqueId('AUD', 'auditLog'),
        tenantId: companyId,
        entityName: 'Ad',
        entityId: ad.id,
        action: 'PURCHASE_AD',
        performedBy: `${user?.name || 'Rəhbər'} (${(user?.agencyRole || 'OWNER').toUpperCase()})`,
        newValues: JSON.stringify({
          title: finalTitle,
          package: adPackage.name,
          price,
          paymentMethod: normalizedMethod,
          status: initialAdStatus,
          position: position || 'HERO'
        })
      }
    }).catch((err) => console.error('[AuditLog] PURCHASE_AD xətası:', err));

    return {
      ...ad,
      originalPrice,
      discountPercent: adDiscountPercent,
      finalPrice: price
    };
  }

  // Reklamların siyahısı
  async getAds(filters = {}, companyId = null) {
    const { status, position, search } = filters;
    const where = {};

    if (companyId) {
      where.companyId = companyId;
    }
    if (status && status !== 'ALL') {
      where.status = status;
    }
    if (position && position !== 'ALL') {
      where.position = position;
    }
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { tour: { title: { contains: search, mode: 'insensitive' } } }
      ];
    }

    const ads = await prisma.ad.findMany({
      where,
      include: {
        tour: { select: { id: true, title: true, price: true, images: true } },
        package: true,
        company: { select: { name: true } }
      },
      orderBy: { createdAt: 'desc' }
    });

    // Avtomatik Expired yoxlanışı
    const now = new Date();
    return ads.map((ad) => {
      const isExpired = ad.endDate < now;
      let effectiveStatus = ad.status;
      if (isExpired && effectiveStatus === 'Active') {
        effectiveStatus = 'Expired';
      }
      return {
        ...ad,
        status: effectiveStatus,
        clicksCount: ad.clicksCount || 0,
        viewCount: ad.viewCount || 0,
        bookingCount: ad.bookingCount || 0
      };
    });
  }

  // Status dəyişmə (Active <-> Paused; PendingPayment yalnız SuperAdmin təsdiqi ilə aktivləşir)
  async toggleAdStatus(companyId, adId, user = null) {
    const ad = await prisma.ad.findUnique({
      where: { id: adId },
      include: {
        package: true,
        company: { include: { plan: true } }
      }
    });
    if (!ad) throw ApiError.notFound('Reklam tapılmadı.');
    if (companyId && ad.companyId !== companyId) throw ApiError.forbidden('Bu reklamı dəyişməyə icazəniz yoxdur.');

    if (ad.status === 'Expired') {
      throw ApiError.badRequest('Müddəti bitmiş reklamın statusunu dəyişmək mümkün deyil.');
    }

    if (ad.status === 'PendingPayment' && user?.role !== 'SuperAdmin') {
      throw ApiError.badRequest('Ödənişi təsdiqlənməmiş reklam aktivləşdirilə bilməz.');
    }

    const isPendingPaymentActivation = ad.status === 'PendingPayment';
    const newStatus = isPendingPaymentActivation
      ? 'Active'
      : ad.status === 'Active'
        ? 'Paused'
        : 'Active';

    const updated = await prisma.$transaction(async (tx) => {
      let resolvedAmountPaid = Number(ad.amountPaid || 0);

      if (isPendingPaymentActivation) {
        let pendingTx = await tx.transaction.findFirst({
          where: {
            companyId: ad.companyId,
            type: 'MARKETING_AD',
            status: 'Pending_Verification',
            ...(ad.title ? { description: { contains: ad.title, mode: 'insensitive' } } : {})
          },
          orderBy: { createdAt: 'desc' }
        });

        if (!pendingTx) {
          pendingTx = await tx.transaction.findFirst({
            where: {
              companyId: ad.companyId,
              type: 'MARKETING_AD',
              status: 'Pending_Verification'
            },
            orderBy: { createdAt: 'desc' }
          });
        }

        if (pendingTx) {
          resolvedAmountPaid = Number(pendingTx.amount || 0);
          await tx.transaction.update({
            where: { id: pendingTx.id },
            data: {
              status: 'Completed',
              description: `${pendingTx.description || 'Reklam ödənişi'} (Admin təsdiqi: ${user?.email || user?.name || 'SuperAdmin'})`
            }
          });
        } else if (resolvedAmountPaid <= 0 && ad.package) {
          const plan = await resolveCompanyPlan(ad.company);
          const { adDiscountPercent } = getPlanEntitlements(plan);
          resolvedAmountPaid =
            Math.round(Number(ad.package.price || 0) * (1 - adDiscountPercent / 100) * 100) / 100;
        }
      }

      return tx.ad.update({
        where: { id: adId },
        data: {
          status: newStatus,
          ...(isPendingPaymentActivation ? { amountPaid: resolvedAmountPaid } : {})
        },
        include: {
          tour: { select: { id: true, title: true, price: true, images: true } },
          package: true
        }
      });
    });

    await prisma.auditLog.create({
      data: {
        id: await generateUniqueId('AUD', 'auditLog'),
        tenantId: ad.companyId,
        entityName: 'Ad',
        entityId: adId,
        action: 'TOGGLE_AD_STATUS',
        performedBy: `${user?.name || 'Rəhbər'} (${(user?.agencyRole || user?.role || 'OWNER').toUpperCase()})`,
        oldValues: JSON.stringify({ status: ad.status, amountPaid: Number(ad.amountPaid || 0) }),
        newValues: JSON.stringify({ status: newStatus, amountPaid: Number(updated.amountPaid || 0) })
      }
    }).catch((err) => console.error('[AuditLog] TOGGLE_AD_STATUS xətası:', err));

    return updated;
  }

  // Reklamı silmək
  async deleteAd(companyId, adId, user = null) {
    const ad = await prisma.ad.findUnique({ where: { id: adId } });
    if (!ad) throw ApiError.notFound('Reklam tapılmadı.');
    if (companyId && ad.companyId !== companyId) throw ApiError.forbidden('Bu reklamı silməyə icazəniz yoxdur.');

    await prisma.ad.delete({ where: { id: adId } });

    await prisma.auditLog.create({
      data: {
        id: await generateUniqueId('AUD', 'auditLog'),
        tenantId: ad.companyId,
        entityName: 'Ad',
        entityId: adId,
        action: 'DELETE_AD',
        performedBy: `${user?.name || 'Rəhbər'} (${(user?.agencyRole || 'OWNER').toUpperCase()})`,
        oldValues: JSON.stringify({ title: ad.title, amountPaid: ad.amountPaid })
      }
    }).catch((err) => console.error('[AuditLog] DELETE_AD xətası:', err));

    return { success: true, message: 'Reklam uğurla silindi.' };
  }

  // Reklam KPI Hesabatı (Statistika və Analitika)
  async getAdsKPI(companyId = null) {
    const ads = await prisma.ad.findMany({
      where: companyId ? { companyId } : {},
      include: {
        tour: {
          select: {
            title: true,
            price: true,
            bookings: {
              where: { status: 'CONFIRMED' }
            }
          }
        },
        package: true
      }
    });

    let totalImpressions = 0;
    let totalClicks = 0;
    let totalBookings = 0;
    let totalSpent = 0;
    let totalRevenueGenerated = 0;
    let activeAdsCount = 0;

    const detailedAds = ads.map((ad) => {
      const imps = ad.viewCount || 0;
      const clicks = ad.clicksCount || 0;
      const bookings = ad.bookingCount || 0;
      const spent = Number(ad.amountPaid) || 0;

      const tourPrice = Number(ad.tour?.price || 0);
      const revenue = bookings * tourPrice;

      totalImpressions += imps;
      totalClicks += clicks;
      totalBookings += bookings;
      totalSpent += spent;
      totalRevenueGenerated += revenue;

      if (ad.status === 'Active' && new Date(ad.endDate) > new Date()) {
        activeAdsCount++;
      }

      const ctr = imps > 0 ? ((clicks / imps) * 100).toFixed(2) : '0.00';

      return {
        adId: ad.id,
        title: ad.title || ad.tour?.title || 'Ads Campaign',
        tourTitle: ad.tour?.title || null,
        packageName: ad.package?.name || `${ad.package?.durationDays || 0} Günlük Paket`,
        position: ad.position,
        amountPaid: spent,
        startDate: ad.startDate,
        endDate: ad.endDate,
        status: ad.status,
        viewCount: imps,
        clicksCount: clicks,
        ctr: `${ctr}%`,
        bookingCount: bookings,
        revenueGenerated: revenue
      };
    });

    const overallCtr = totalImpressions > 0 ? ((totalClicks / totalImpressions) * 100).toFixed(2) : '0.00';
    const roi = totalSpent > 0 ? (((totalRevenueGenerated - totalSpent) / totalSpent) * 100).toFixed(1) : '0.0';

    return {
      summary: {
        totalImpressions,
        totalClicks,
        avgCtr: `${overallCtr}%`,
        totalBookings,
        totalSpent,
        totalRevenueGenerated,
        roi: `${roi}%`,
        activeAdsCount,
        totalAdsCount: ads.length
      },
      campaigns: detailedAds
    };
  }

  // İctimai müştəri reklamları (Web Portal üçün)
  async getPublicAds(options = {}) {
    const { position, limit = 10 } = options;
    const now = new Date();
    const where = {
      status: 'Active',
      endDate: { gte: now }
    };
    if (position && position !== 'ALL') {
      where.position = position;
    }

    const ads = await prisma.ad.findMany({
      where,
      include: {
        tour: {
          select: {
            id: true,
            title: true,
            price: true,
            images: true,
            type: true,
            destinationCountry: true,
            description: true
          }
        },
        package: {
          select: { name: true, durationDays: true }
        },
        company: {
          select: { id: true, name: true, logoUrl: true, rating: true }
        }
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(50, Math.max(1, parseInt(limit, 10) || 10))
    });

    // İzlənmə sayını (viewCount) asinxron artırırıq
    if (ads.length > 0) {
      const adIds = ads.map((a) => a.id);
      prisma.ad.updateMany({
        where: { id: { in: adIds } },
        data: { viewCount: { increment: 1 } }
      }).catch((err) => console.error('[Ads] View count increment xətası:', err));
    }

    return ads.map((ad) => {
      let parsedImages = [];
      if (ad.tour?.images) {
        try {
          const parsed = typeof ad.tour.images === 'string' ? JSON.parse(ad.tour.images) : ad.tour.images;
          parsedImages = Array.isArray(parsed) ? parsed : (parsed ? [parsed] : []);
        } catch {
          parsedImages = typeof ad.tour.images === 'string' ? [ad.tour.images] : [];
        }
      }

      return {
        id: ad.id,
        title: ad.title || ad.tour?.title || 'Xüsusi Tur Təklifi',
        imageUrl: ad.imageUrl || (parsedImages[0] || null),
        linkUrl: ad.linkUrl || (ad.tour ? `/tours/${ad.tour.id}` : '/tours'),
        position: ad.position,
        companyId: ad.companyId,
        companyName: ad.company?.name || 'Toursales Tərəfdaşı',
        companyLogo: ad.company?.logoUrl || null,
        companyRating: Number(ad.company?.rating) || 0,
        tour: ad.tour ? {
          ...ad.tour,
          price: Number(ad.tour.price) || 0,
          images: parsedImages
        } : null
      };
    });
  }

  // Reklam kliklənməsi qeydiyyatı
  async recordAdClick(adId) {
    const ad = await prisma.ad.findUnique({ where: { id: adId } });
    if (!ad) throw ApiError.notFound('Reklam tapılmadı.');

    return prisma.ad.update({
      where: { id: adId },
      data: { clicksCount: { increment: 1 } },
      select: { id: true, clicksCount: true, linkUrl: true }
    });
  }
}

export const adsService = new AdsService();
export default adsService;
