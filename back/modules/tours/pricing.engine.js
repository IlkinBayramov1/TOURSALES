import prisma from '../../config/db.js';
import ApiError from '../../core/api.error.js';
import currencyService from '../common/currency.service.js';

class PricingEngine {
  // Loyallıq dərəcəsinə görə endirim faizi (users.service.js ilə vahid cədvəl: 500/1500/3000 -> 3%/5%/10%)
  getLoyaltyTierDiscount(points = 0) {
    if (points >= 3000) return 10; // Platinum: 10%
    if (points >= 1500) return 5;  // Gold: 5%
    if (points >= 500) return 3;   // Silver: 3%
    return 0;                      // Bronze: 0%
  }

  // Mərkəzləşdirilmiş Dinamik Qiymətləndirmə Hesablaması
  async calculateFinalPrice(options) {
    const { tourId, seats = 1, loyaltyPoints = 0, promoCode = null, targetCurrency = 'AZN' } = options;

    const tour = await prisma.tour.findFirst({
      where: { id: tourId, deletedAt: null },
      include: { bookings: { where: { status: { in: ['CONFIRMED', 'PENDING'] }, deletedAt: null } } }
    });

    if (!tour) throw ApiError.notFound('Tur tapılmadı.');

    const basePriceUnit = Number(tour.price);
    const now = new Date();
    const startDate = new Date(tour.startDate);
    const diffMs = startDate - now;
    const daysLeft = diffMs / (1000 * 60 * 60 * 24);

    let pricePerSeat = basePriceUnit;
    let earlyBirdDiscountPerSeat = 0;

    // 1. Erkən rezervasiya endirimi (Early Bird - 20%)
    if (daysLeft >= 30) {
      earlyBirdDiscountPerSeat = basePriceUnit * 0.2;
      pricePerSeat = basePriceUnit - earlyBirdDiscountPerSeat;
    } else {
      // 2. Surge Pricing (Son 3 gün və 90% doluluq - 30% artım)
      const soldSeats = tour.bookings.reduce((sum, b) => sum + b.seats, 0);
      const occupancyPercent = tour.maxParticipants > 0 ? (soldSeats / tour.maxParticipants) * 100 : 0;
      if (daysLeft <= 3 && daysLeft >= 0 && occupancyPercent >= 90) {
        pricePerSeat = pricePerSeat * 1.3;
      }
    }

    // 3. Mövsümlülük əmsalı (Seasonality Multiplier - Yay aylarında 15% yüksək)
    const month = startDate.getMonth();
    if (month >= 5 && month <= 7) {
      pricePerSeat = pricePerSeat * 1.15;
    }

    const subtotalAZN = basePriceUnit * seats;
    let totalAmountAZN = pricePerSeat * seats;
    const earlyBirdDiscountTotal = earlyBirdDiscountPerSeat * seats;
    let loyaltyDiscountAZN = 0;

    // 4. Müştəri Loyallıq Dərəcəsi Endirimi
    const loyaltyDiscountPercent = this.getLoyaltyTierDiscount(loyaltyPoints);
    if (loyaltyDiscountPercent > 0) {
      loyaltyDiscountAZN = (totalAmountAZN * loyaltyDiscountPercent) / 100;
      totalAmountAZN = totalAmountAZN - loyaltyDiscountAZN;
    }

    // 5. Promo Kod / Kampaniya Endirimi
    let promoDiscountApplied = 0;
    if (promoCode) {
      const campaign = await prisma.campaign.findUnique({
        where: { promoCode: String(promoCode).trim().toUpperCase() }
      });

      const isApplicableCompany = !campaign?.companyId || campaign.companyId === tour.companyId;
      const withinUsageLimit = campaign && (campaign.usageLimit === 0 || campaign.usedCount < campaign.usageLimit);

      if (
        campaign &&
        campaign.status === 'Active' &&
        isApplicableCompany &&
        withinUsageLimit &&
        now >= new Date(campaign.startDate) &&
        now <= new Date(campaign.endDate)
      ) {
        const val = Number(campaign.discountValue);
        if (campaign.discountType === 'PERCENTAGE') {
          promoDiscountApplied = (totalAmountAZN * val) / 100;
        } else {
          promoDiscountApplied = Math.min(totalAmountAZN, val);
        }
        totalAmountAZN = Math.max(0, totalAmountAZN - promoDiscountApplied);
      }
    }

    totalAmountAZN = Math.round(totalAmountAZN * 100) / 100;

    // 6. Hədəf Valyutaya Konversiya
    const convertedTotal = currencyService.convert(totalAmountAZN, 'AZN', targetCurrency);
    const convertedUnit = currencyService.convert(pricePerSeat, 'AZN', targetCurrency);

    return {
      tourId,
      seats,
      seatsCount: seats,
      basePrice: basePriceUnit,
      basePriceAZN: basePriceUnit,
      pricePerSeatAZN: Math.round(pricePerSeat * 100) / 100,
      subtotal: Math.round(subtotalAZN * 100) / 100,
      earlyBirdDiscount: Math.round(earlyBirdDiscountTotal * 100) / 100,
      loyaltyDiscount: Math.round(loyaltyDiscountAZN * 100) / 100,
      loyaltyDiscountPercent,
      promoDiscount: Math.round(promoDiscountApplied * 100) / 100,
      promoDiscountAZN: Math.round(promoDiscountApplied * 100) / 100,
      totalPrice: totalAmountAZN,
      totalAmountAZN,
      currency: targetCurrency.toUpperCase(),
      targetCurrency: targetCurrency.toUpperCase(),
      totalAmountConverted: convertedTotal,
      unitPriceConverted: convertedUnit
    };
  }
}

export const pricingEngine = new PricingEngine();
export default pricingEngine;
