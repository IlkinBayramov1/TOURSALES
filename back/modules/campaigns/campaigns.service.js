import prisma from '../../config/db.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import ApiError from '../../core/api.error.js';
import { resolveCompanyPlan, getPlanEntitlements, getPlanQuotas } from '../subscriptions/plan.helper.js';

class CampaignsService {
  async getAll(filters = {}, companyId = null) {
    const { status, type } = filters;

    const where = {};
    if (companyId) {
      if (filters.companyOnly === 'true' || filters.companyOnly === true) {
        where.companyId = companyId;
      } else {
        where.OR = [
          { companyId },
          { companyId: null }
        ];
      }
    }
    if (status) {
      where.status = status;
    }
    if (type) {
      where.type = type;
    }

    const campaigns = await prisma.campaign.findMany({
      where,
      include: {
        company: { select: { name: true } },
        _count: { select: { usages: true } }
      },
      orderBy: { createdAt: 'desc' }
    });

    return this._hydrateRealCampaignUsageCounts(campaigns, true);
  }

  async _hydrateRealCampaignUsageCounts(campaigns, applyEffectiveStatus = false) {
    if (!Array.isArray(campaigns) || campaigns.length === 0) return [];

    const promoCodes = campaigns
      .map((c) => String(c.promoCode || '').trim().toUpperCase())
      .filter(Boolean);

    const confirmedBookings = promoCodes.length > 0
      ? await prisma.booking.findMany({
          where: {
            promoCode: { in: promoCodes },
            status: { in: ['CONFIRMED', 'COMPLETED'] },
            deletedAt: null
          },
          select: { promoCode: true, companyId: true }
        })
      : [];

    const bookingCountByCompanyCode = new Map();
    const bookingCountGlobalByCode = new Map();
    for (const b of confirmedBookings) {
      const code = String(b.promoCode || '').trim().toUpperCase();
      if (!code) continue;
      bookingCountGlobalByCode.set(code, (bookingCountGlobalByCode.get(code) || 0) + 1);
      if (b.companyId) {
        const compKey = `${b.companyId}:${code}`;
        bookingCountByCompanyCode.set(compKey, (bookingCountByCompanyCode.get(compKey) || 0) + 1);
      }
    }

    const now = new Date();
    const driftUpdates = [];
    const hydrated = campaigns.map((c) => {
      const code = String(c.promoCode || '').trim().toUpperCase();
      const confirmedForCampaign = c.companyId
        ? (bookingCountByCompanyCode.get(`${c.companyId}:${code}`) || 0)
        : (bookingCountGlobalByCode.get(code) || 0);
      const relationCount = c._count?.usages ?? (Array.isArray(c.usages) ? c.usages.length : 0);
      const realUsedCount = Math.max(Number(c.usedCount || 0), confirmedForCampaign, relationCount);

      if (realUsedCount > Number(c.usedCount || 0)) {
        driftUpdates.push(
          prisma.campaign.update({
            where: { id: c.id },
            data: { usedCount: realUsedCount }
          }).catch(() => {})
        );
      }

      if (!applyEffectiveStatus) {
        return { ...c, usedCount: realUsedCount };
      }

      const isExpired = c.endDate < now;
      let effectiveStatus = c.status;
      if (isExpired && effectiveStatus === 'Active') {
        effectiveStatus = 'Expired';
      }
      return {
        ...c,
        usedCount: realUsedCount,
        status: effectiveStatus
      };
    });

    if (driftUpdates.length > 0) {
      await Promise.allSettled(driftUpdates);
    }

    return hydrated;
  }

  async recordPromoUsageInTx(tx, { promoCode, userId = null }) {
    const normalizedCode = String(promoCode || '').trim().toUpperCase();
    if (!normalizedCode) return null;

    const campaign = await tx.campaign.findUnique({
      where: { promoCode: normalizedCode }
    });
    if (!campaign) return null;

    const updated = await tx.campaign.update({
      where: { id: campaign.id },
      data: { usedCount: { increment: 1 } }
    });

    if (userId) {
      const existingUsage = await tx.campaignUsage.findFirst({
        where: { campaignId: campaign.id, userId }
      });
      if (!existingUsage) {
        const cuId = await generateUniqueId('CPU', 'campaignUsage');
        await tx.campaignUsage.create({
          data: {
            id: cuId,
            campaignId: campaign.id,
            userId
          }
        });
      }
    }

    return updated;
  }

  async revertPromoUsageInTx(tx, { promoCode }) {
    const normalizedCode = String(promoCode || '').trim().toUpperCase();
    if (!normalizedCode) return null;

    const campaign = await tx.campaign.findUnique({
      where: { promoCode: normalizedCode },
      select: { id: true, usedCount: true }
    });
    if (!campaign || Number(campaign.usedCount || 0) <= 0) return null;

    return tx.campaign.update({
      where: { id: campaign.id },
      data: { usedCount: { decrement: 1 } }
    });
  }

  async getById(id, companyId = null) {
    const campaign = await prisma.campaign.findUnique({
      where: { id },
      include: { company: { select: { id: true, name: true } } }
    });
    if (!campaign) return null;
    if (companyId && campaign.companyId && campaign.companyId !== companyId) {
      throw ApiError.forbidden('Bu kampaniyaya baxmaq üçün icazəniz yoxdur.');
    }
    return campaign;
  }

  async create(data, companyId = null, user = null) {
    if (companyId) {
      const company = await prisma.company.findFirst({
        where: { id: companyId, deletedAt: null },
        include: { plan: true }
      });

      if (company) {
        const plan = await resolveCompanyPlan(company);
        const { canUsePromos } = getPlanEntitlements(plan);
        const { maxPromos } = getPlanQuotas(plan);
        const planName = plan?.name || 'Hazırkı planınız';

        if (!canUsePromos || maxPromos === 0) {
          throw ApiError.forbidden(
            `'${planName}' planı ilə promokod yaratmaq mümkün deyil. Bu imkanı açmaq üçün abunəlik planınızı yüksəldin.`
          );
        }

        if (maxPromos !== -1) {
          const activePromosCount = await prisma.campaign.count({
            where: {
              companyId,
              status: 'Active',
              endDate: { gte: new Date() }
            }
          });

          if (activePromosCount >= maxPromos) {
            throw ApiError.badRequest(
              `Abunəlik planınızın aktiv promokod limiti (${maxPromos} ədəd) dolmuşdur. Yeni promokod yaratmaq üçün köhnələri deaktiv edin və ya planınızı yüksəldin.`
            );
          }
        }
      }
    }

    const promoCodeUpper = data.promoCode.trim().toUpperCase();

    // Promokod unikallığı yoxlanışı
    const existing = await prisma.campaign.findUnique({
      where: { promoCode: promoCodeUpper }
    });
    if (existing) {
      throw ApiError.conflict('Bu promokod artıq mövcuddur. Zəhmət olmasa, başqa bir kod seçin.');
    }

    const id = await generateUniqueId('CP', 'campaign');

    const createdCampaign = await prisma.campaign.create({
      data: {
        id,
        companyId,
        type: data.type || 'DISCOUNT',
        promoCode: promoCodeUpper,
        discountType: data.discountType || 'PERCENTAGE',
        discountValue: parseFloat(data.discountValue),
        usageLimit: parseInt(data.usageLimit || 0, 10),
        startDate: new Date(data.startDate),
        endDate: new Date(data.endDate),
        description: data.description || null,
        status: 'Active'
      }
    });

    // Audit Log qeydiyyatı
    if (companyId) {
      await prisma.auditLog.create({
        data: {
          id: await generateUniqueId('AUD', 'auditLog'),
          tenantId: companyId,
          entityName: 'Campaign',
          entityId: createdCampaign.id,
          action: 'CREATE_PROMO',
          performedBy: `${user?.name || 'Rəhbər'} (${(user?.agencyRole || 'OWNER').toUpperCase()})`,
          newValues: JSON.stringify({
            promoCode: createdCampaign.promoCode,
            discountType: createdCampaign.discountType,
            discountValue: createdCampaign.discountValue,
            usageLimit: createdCampaign.usageLimit
          })
        }
      }).catch((err) => console.error('[AuditLog] CREATE_PROMO xətası:', err));
    }

    return createdCampaign;
  }

  // Kampaniya (promokod) statusunun dəyişdirilməsi (Active <-> Paused)
  async toggleStatus(id, companyId = null, user = null) {
    const campaign = await prisma.campaign.findUnique({ where: { id } });
    if (!campaign) throw ApiError.notFound('Kampaniya tapılmadı.');
    if (companyId && campaign.companyId !== companyId) {
      throw ApiError.forbidden('Bu kampaniyanı dəyişməyə icazəniz yoxdur.');
    }

    const now = new Date();
    if (campaign.endDate < now) {
      throw ApiError.badRequest('Müddəti bitmiş kampaniyanın statusunu dəyişmək mümkün deyil.');
    }

    const newStatus = campaign.status === 'Active' ? 'Paused' : 'Active';
    const updated = await prisma.campaign.update({
      where: { id },
      data: { status: newStatus }
    });

    // Audit Log qeydiyyatı
    const tenantTarget = campaign.companyId || companyId;
    if (tenantTarget) {
      await prisma.auditLog.create({
        data: {
          id: await generateUniqueId('AUD', 'auditLog'),
          tenantId: tenantTarget,
          entityName: 'Campaign',
          entityId: campaign.id,
          action: 'TOGGLE_PROMO_STATUS',
          performedBy: `${user?.name || 'Rəhbər'} (${(user?.agencyRole || 'OWNER').toUpperCase()})`,
          oldValues: JSON.stringify({ status: campaign.status }),
          newValues: JSON.stringify({ status: newStatus })
        }
      }).catch((err) => console.error('[AuditLog] TOGGLE_PROMO_STATUS xətası:', err));
    }

    return updated;
  }

  async delete(id, companyId = null, user = null) {
    const campaign = await prisma.campaign.findUnique({ where: { id } });
    if (!campaign) return false;
    if (companyId && campaign.companyId !== companyId) return false;

    await prisma.campaign.delete({ where: { id } });

    // Audit Log qeydiyyatı
    const tenantTarget = campaign.companyId || companyId;
    if (tenantTarget) {
      await prisma.auditLog.create({
        data: {
          id: await generateUniqueId('AUD', 'auditLog'),
          tenantId: tenantTarget,
          entityName: 'Campaign',
          entityId: campaign.id,
          action: 'DELETE_PROMO',
          performedBy: `${user?.name || 'Rəhbər'} (${(user?.agencyRole || 'OWNER').toUpperCase()})`,
          oldValues: JSON.stringify({ promoCode: campaign.promoCode, discountValue: campaign.discountValue })
        }
      }).catch((err) => console.error('[AuditLog] DELETE_PROMO xətası:', err));
    }

    return true;
  }

  // Promokod yoxlanılması (validation) və dəqiq endirim hesablanması
  async validatePromoCode(promoCode, userId = null, bookingAmount = null, tourId = null) {
    const normalizedCode = String(promoCode || '').trim().toUpperCase();
    if (!normalizedCode) {
      throw ApiError.badRequest('Promokod daxil edilməlidir.');
    }

    const campaign = await prisma.campaign.findUnique({
      where: { promoCode: normalizedCode }
    });

    if (!campaign) throw ApiError.notFound('Promokod tapılmadı.');
    if (campaign.status !== 'Active') throw ApiError.badRequest('Bu promokod artıq aktiv deyil.');

    const now = new Date();
    if (now < campaign.startDate || now > campaign.endDate) {
      throw ApiError.badRequest('Promokodun istifadə müddəti uyğun deyil.');
    }

    // Limit yoxlanışı
    if (campaign.usageLimit > 0 && campaign.usedCount >= campaign.usageLimit) {
      throw ApiError.badRequest('Bu promokodun istifadə limiti dolub.');
    }

    // Şirkətə məxsus kampaniyanın uyğun tura tətbiqi yoxlanışı
    if (tourId && campaign.companyId) {
      const tour = await prisma.tour.findFirst({
        where: { id: tourId, deletedAt: null },
        select: { id: true, companyId: true }
      });
      if (!tour) {
        throw ApiError.notFound('Tur tapılmadı.');
      }
      if (tour.companyId !== campaign.companyId) {
        throw ApiError.badRequest('Bu promokod seçilmiş tur üçün keçərli deyil.');
      }
    }

    // Bu istifadəçinin artıq istifadə edib-etmədiyini yoxlayırıq
    if (userId) {
      const usage = await prisma.campaignUsage.findFirst({
        where: { campaignId: campaign.id, userId }
      });
      if (usage) {
        throw ApiError.badRequest('Siz bu promokodu artıq istifadə etmisiniz.');
      }
    }

    const discVal = Number(campaign.discountValue) || 0;
    const hasBookingAmount = bookingAmount !== null && bookingAmount !== undefined && bookingAmount !== '';
    const parsedAmount = hasBookingAmount ? Number(bookingAmount) : null;

    if (hasBookingAmount && (!Number.isFinite(parsedAmount) || parsedAmount < 0)) {
      throw ApiError.badRequest('Sifariş məbləği düzgün formatda olmalıdır.');
    }

    // Minimum sifariş məbləği yoxlanışı (əgər kampaniyada təyin edilibsə)
    const minOrderAmount = campaign.minOrderAmount !== undefined && campaign.minOrderAmount !== null
      ? Number(campaign.minOrderAmount)
      : null;

    if (parsedAmount !== null && minOrderAmount !== null && parsedAmount < minOrderAmount) {
      throw ApiError.badRequest(`Bu promokod minimum ${minOrderAmount} AZN məbləğində sifarişlər üçün keçərlidir.`);
    }

    let discountAmount = 0;
    if (parsedAmount !== null && parsedAmount > 0) {
      if (campaign.discountType === 'PERCENTAGE') {
        discountAmount = Math.round(((parsedAmount * discVal) / 100) * 100) / 100;
      } else {
        discountAmount = Math.round(Math.min(parsedAmount, discVal) * 100) / 100;
      }
    } else if (campaign.discountType === 'FIXED') {
      discountAmount = discVal;
    }

    const finalAmount = parsedAmount !== null
      ? Math.max(0, Math.round((parsedAmount - discountAmount) * 100) / 100)
      : null;

    return {
      ...campaign,
      discountValue: discVal,
      discountAmount,
      finalAmount
    };
  }

  // KPI Analitikası (Hər kampaniya üzrə ROI/İstifadə)
  async getKPIReport(companyId = null) {
    const rawCampaigns = await prisma.campaign.findMany({
      where: companyId ? { companyId } : {},
      include: {
        usages: {
          include: {
            user: {
              select: { id: true, name: true, email: true }
            }
          }
        }
      }
    });

    const campaigns = await this._hydrateRealCampaignUsageCounts(rawCampaigns, false);

    return campaigns.map((c) => ({
      campaignId: c.id,
      promoCode: c.promoCode,
      type: c.type,
      discountValue: Number(c.discountValue),
      discountType: c.discountType,
      usageLimit: c.usageLimit,
      usedCount: c.usedCount,
      usagesHistory: c.usages.map((u) => ({
        userId: u.userId,
        userName: u.user?.name || 'Müştəri',
        usedAt: u.usedAt
      }))
    }));
  }

  // İctimai aktiv kampaniyalar (Web SpecialOffersPage və HomePage üçün)
  async getActiveCampaigns(query = {}) {
    const { category, targetCategory, q, search } = query;
    const filterCategory = (category || targetCategory || 'ALL').toUpperCase();
    const searchTerm = (q || search || '').trim().toLowerCase();

    const now = new Date();
    const campaigns = await prisma.campaign.findMany({
      where: {
        status: 'Active',
        startDate: { lte: now },
        endDate: { gte: now }
      },
      include: {
        company: {
          select: { id: true, name: true, logoUrl: true, rating: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    const activeList = campaigns
      .filter((c) => c.usageLimit === 0 || c.usedCount < c.usageLimit)
      .map((c) => {
        const codeUpper = (c.promoCode || '').toUpperCase();
        const descUpper = (c.description || '').toUpperCase();

        // Kateqoriyanın ağıllı təyini
        let inferredCategory = 'ALL';
        if (
          codeUpper.includes('QARABAG') ||
          codeUpper.includes('QARABAĞ') ||
          descUpper.includes('QARABAG') ||
          descUpper.includes('QARABAĞ') ||
          descUpper.includes('ŞUŞA') ||
          descUpper.includes('LAÇIN') ||
          descUpper.includes('BÖLGƏ') ||
          descUpper.includes('DAXİLİ')
        ) {
          inferredCategory = 'DOMESTIC';
        } else if (
          codeUpper.includes('SUMMER') ||
          codeUpper.includes('ANTALYA') ||
          codeUpper.includes('DUBAY') ||
          descUpper.includes('ANTALYA') ||
          descUpper.includes('TBILISI') ||
          descUpper.includes('DUBAY') ||
          descUpper.includes('AVROPA') ||
          descUpper.includes('XARİCİ')
        ) {
          inferredCategory = 'FOREIGN';
        } else if (
          codeUpper.includes('HOTEL') ||
          codeUpper.includes('OTEL') ||
          descUpper.includes('OTEL') ||
          descUpper.includes('HOTEL') ||
          descUpper.includes('KURORT') ||
          descUpper.includes('RESORT') ||
          descUpper.includes('SPA')
        ) {
          inferredCategory = 'HOTEL';
        }

        // Mövzuya uyğun yüksək keyfiyyətli fotofon
        let photoUrl = 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800';
        if (inferredCategory === 'DOMESTIC') {
          photoUrl = 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800';
        } else if (inferredCategory === 'FOREIGN') {
          photoUrl = 'https://images.unsplash.com/photo-1510414842594-a61c69b5ae57?w=800';
        } else if (inferredCategory === 'HOTEL') {
          photoUrl = 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800';
        }

        const discVal = Number(c.discountValue) || 0;
        const discPercent = c.discountType === 'PERCENTAGE' ? discVal : 0;
        const minOrder = c.discountType === 'FIXED' ? Math.max(50, discVal * 3) : 50;

        const defaultTerms = [
          c.discountType === 'PERCENTAGE'
            ? `Sifariş məbləğinə ${discVal}% birbaşa endirim tətbiq olunur.`
            : `Sifariş məbləğinə ${discVal} AZN nağd endirim tətbiq olunur.`,
          'Promokod online sifariş zamanı ödəniş mərhələsində daxil edilməlidir.',
          'Bir istifadəçi tərəfindən maksimum 1 dəfə istifadə edilə bilər.',
          'Digər xüsusi kupon və ya aksiyalarla birləşdirilə bilməz.'
        ];

        return {
          id: c.id,
          title:
            c.description ||
            `${c.promoCode} — ${c.discountType === 'PERCENTAGE' ? discVal + '%' : discVal + ' AZN'} Endirim`,
          subtitle: c.company
            ? `${c.company.name} tərəfindən xüsusi təklif`
            : 'Bütün platforma turlarında keçərlidir',
          promoCode: c.promoCode,
          discountType: c.discountType,
          discountValue: discVal,
          discountPercentage: discPercent,
          targetCategory: inferredCategory,
          minOrderAmount: minOrder,
          terms: defaultTerms,
          startDate: c.startDate,
          endDate: c.endDate,
          companyId: c.companyId,
          companyName: c.company?.name || 'TOURSALES',
          companyLogo: c.company?.logoUrl || null,
          imageUrl: photoUrl
        };
      });

    // Kateqoriya və axtarış filtrləri
    return activeList.filter((item) => {
      if (filterCategory !== 'ALL' && item.targetCategory !== filterCategory && item.targetCategory !== 'ALL') {
        return false;
      }
      if (searchTerm) {
        const matchCode = item.promoCode.toLowerCase().includes(searchTerm);
        const matchTitle = item.title.toLowerCase().includes(searchTerm);
        const matchSubtitle = item.subtitle.toLowerCase().includes(searchTerm);
        const matchCompany = (item.companyName || '').toLowerCase().includes(searchTerm);
        if (!matchCode && !matchTitle && !matchSubtitle && !matchCompany) {
          return false;
        }
      }
      return true;
    });
  }
}

export const campaignsService = new CampaignsService();
export default campaignsService;
