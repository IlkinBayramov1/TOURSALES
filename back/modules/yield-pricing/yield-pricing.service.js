import prisma from '../../config/db.js';
import ApiError from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';
import { resolveCompanyPlan, getPlanEntitlements } from '../subscriptions/plan.helper.js';

export const yieldPricingService = {
  // Evaluate dynamic price for a single tour (pure read-only evaluation on GET)
  evaluateTourDynamicPrice: async (tourId, { logAudit = false } = {}) => {
    const tour = await prisma.tour.findFirst({
      where: { id: tourId, deletedAt: null },
      include: {
        bookings: {
          where: { deletedAt: null, status: { notIn: ['CANCELLED', 'REJECTED'] } },
          select: { seats: true },
        },
      },
    });

    if (!tour) {
      throw ApiError.notFound('Tur tapılmadı.');
    }

    const basePrice = Number(tour.price || 0);
    const totalCapacity = tour.busCapacity || tour.maxParticipants || (tour.type === 'DOMESTIC' ? 48 : 30);
    const bookedSeats = tour.bookings.reduce((sum, b) => sum + (b.seats || 1), 0);
    const remainingSeats = Math.max(0, totalCapacity - bookedSeats);
    const occupancyRate = totalCapacity > 0 ? Math.min(100, Math.round((bookedSeats / totalCapacity) * 100)) : 0;

    if (!tour.dynamicPricingActive) {
      return {
        tourId: tour.id,
        basePrice,
        appliedPrice: basePrice,
        difference: 0,
        ruleTriggered: 'STANDARD',
        demandLevel: occupancyRate >= 80 ? 'HIGH' : occupancyRate >= 40 ? 'MEDIUM' : 'LOW',
        badge: null,
        totalCapacity,
        bookedSeats,
        remainingSeats,
        occupancyRate,
        dynamicPricingActive: false,
      };
    }

    const now = new Date();
    const startDate = new Date(tour.startDate);
    const diffMs = startDate.getTime() - now.getTime();
    const hoursUntilDeparture = Math.round(diffMs / (1000 * 60 * 60));
    const daysUntilDeparture = Math.round(hoursUntilDeparture / 24);

    let appliedPrice = basePrice;
    let ruleTriggered = 'STANDARD';
    let demandLevel = occupancyRate >= 80 ? 'HIGH' : occupancyRate >= 40 ? 'MEDIUM' : 'LOW';
    let badge = null;

    const surgeThreshold = tour.surgeThreshold || 5;
    const surgePercent = tour.surgePercent || 10;
    const lastMinuteHours = tour.lastMinuteHours || 36;
    const lastMinuteDiscount = tour.lastMinuteDiscount || 15;
    const lastMinuteMinOccupancy = tour.lastMinuteMinOccupancy || 60;
    const earlyBirdDays = tour.earlyBirdDays || 21;
    const earlyBirdDiscount = tour.earlyBirdDiscount || 10;

    // RULE 1: Surge Pricing (High Demand)
    if (remainingSeats <= surgeThreshold && occupancyRate >= 80 && remainingSeats > 0) {
      appliedPrice = Math.round(basePrice * (1 + surgePercent / 100));
      ruleTriggered = 'SURGE_HIGH_DEMAND';
      demandLevel = 'HIGH';
      badge = `Yüksək Tələbat — Son ${remainingSeats} Yer`;
    }
    // RULE 2: Last-Minute Flash Deal
    else if (hoursUntilDeparture > 0 && hoursUntilDeparture <= lastMinuteHours && occupancyRate < lastMinuteMinOccupancy) {
      appliedPrice = Math.round(basePrice * (1 - lastMinuteDiscount / 100));
      ruleTriggered = 'LAST_MINUTE_FLASH';
      demandLevel = 'LOW';
      badge = `Son Dəqiqə Təklifi -${lastMinuteDiscount}%`;
    }
    // RULE 3: Early Bird Promotion
    else if (daysUntilDeparture >= earlyBirdDays) {
      appliedPrice = Math.round(basePrice * (1 - earlyBirdDiscount / 100));
      ruleTriggered = 'EARLY_BIRD_DISCOUNT';
      demandLevel = 'MEDIUM';
      badge = `Erkən Rezervasiya -${earlyBirdDiscount}%`;
    }

    // Yalnız açıq audit tələb edildikdə (məs: rezervasiya zamanı) log yazılır — ictimai GET sorğularında DB yazılmır
    if (logAudit && ruleTriggered !== 'STANDARD') {
      await prisma.dynamicPriceLog
        .create({
          data: {
            tourId: tour.id,
            basePrice,
            appliedPrice,
            ruleTriggered,
            occupancyRate,
          },
        })
        .catch((err) => console.error('Failed to log dynamic price audit:', err));
    }

    return {
      tourId: tour.id,
      basePrice,
      appliedPrice,
      difference: appliedPrice - basePrice,
      ruleTriggered,
      demandLevel,
      badge,
      totalCapacity,
      bookedSeats,
      remainingSeats,
      occupancyRate,
      hoursUntilDeparture,
      dynamicPricingActive: true,
    };
  },

  // Update yield rules for a tour (strict ownership verification)
  updateTourYieldRules: async (tourId, payload, currentUser) => {
    const tour = await prisma.tour.findFirst({
      where: { id: tourId, deletedAt: null },
      select: { id: true, companyId: true },
    });

    if (!tour) {
      throw ApiError.notFound('Tur tapılmadı.');
    }

    if (currentUser?.role !== ROLES.SUPERADMIN && tour.companyId !== currentUser?.companyId) {
      throw ApiError.forbidden('Bu turun dinamik qiymət qaydalarını dəyişməyə icazəniz yoxdur.');
    }

    if (currentUser?.role !== ROLES.SUPERADMIN) {
      const companyId = tour.companyId || currentUser?.companyId;
      const company = companyId
        ? await prisma.company.findUnique({ where: { id: companyId }, include: { plan: true } })
        : null;
      const plan = await resolveCompanyPlan(company);
      const { canUseYieldAnalytics } = getPlanEntitlements(plan);
      if (!canUseYieldAnalytics) {
        throw ApiError.forbidden('Dinamik Yield Qiymətqoyma Peşəkar (Pro) və yuxarı planlarda aktivdir.');
      }
    }

    const updated = await prisma.tour.update({
      where: { id: tourId },
      data: {
        dynamicPricingActive:
          payload.dynamicPricingActive !== undefined ? Boolean(payload.dynamicPricingActive) : undefined,
        surgeThreshold: payload.surgeThreshold !== undefined ? Number(payload.surgeThreshold) : undefined,
        surgePercent: payload.surgePercent !== undefined ? Number(payload.surgePercent) : undefined,
        lastMinuteHours: payload.lastMinuteHours !== undefined ? Number(payload.lastMinuteHours) : undefined,
        lastMinuteDiscount:
          payload.lastMinuteDiscount !== undefined ? Number(payload.lastMinuteDiscount) : undefined,
        lastMinuteMinOccupancy:
          payload.lastMinuteMinOccupancy !== undefined ? Number(payload.lastMinuteMinOccupancy) : undefined,
        earlyBirdDays: payload.earlyBirdDays !== undefined ? Number(payload.earlyBirdDays) : undefined,
        earlyBirdDiscount: payload.earlyBirdDiscount !== undefined ? Number(payload.earlyBirdDiscount) : undefined,
      },
    });

    return updated;
  },

  // Get dynamic pricing overview for all tours of a company
  getCompanyToursYieldOverview: async (companyId) => {
    const whereClause = {
      deletedAt: null,
      ...(companyId ? { companyId } : {}),
    };
    const tours = await prisma.tour.findMany({
      where: whereClause,
      select: { id: true, title: true, price: true, dynamicPricingActive: true },
    });

    const results = await Promise.all(
      tours.map(async (t) => {
        try {
          return await yieldPricingService.evaluateTourDynamicPrice(t.id, { logAudit: false });
        } catch {
          return {
            tourId: t.id,
            basePrice: Number(t.price || 0),
            appliedPrice: Number(t.price || 0),
            ruleTriggered: 'STANDARD',
            demandLevel: 'MEDIUM',
            badge: null,
            dynamicPricingActive: Boolean(t.dynamicPricingActive),
          };
        }
      })
    );

    return results;
  },
};
