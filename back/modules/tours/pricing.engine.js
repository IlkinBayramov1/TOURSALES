import prisma from '../../config/db.js';
import ApiError from '../../core/api.error.js';
import currencyService from '../common/currency.service.js';
import { campaignsService } from '../campaigns/campaigns.service.js';
import { parseTourPackages } from './package.helpers.js';
import { parseHotelOptions } from './tours.service.js';

class PricingEngine {
  // Loyallıq dərəcəsinə görə endirim faizi (users.service.js ilə vahid cədvəl: 500/1500/3000 -> 3%/5%/10%)
  getLoyaltyTierDiscount(points = 0) {
    if (points >= 3000) return 10; // Platinum: 10%
    if (points >= 1500) return 5;  // Gold: 5%
    if (points >= 500) return 3;   // Silver: 3%
    return 0;                      // Bronze: 0%
  }

  // Mərkəzləşdirilmiş Dinamik Qiymətləndirmə Hesablaması
  async calculateFinalPrice({
    tourId,
    seats = 1,
    packageId = null,
    hotelId = null,
    requirePackage = false,
    loyaltyPoints = 0,
    promoCode = null,
    targetCurrency = 'AZN',
    userId = null
  }) {
    const tour = await prisma.tour.findFirst({
      where: { id: tourId, deletedAt: null },
      include: { bookings: { where: { status: { in: ['CONFIRMED', 'PENDING'] }, deletedAt: null } } }
    });

    if (!tour) throw ApiError.notFound('Tur tapılmadı.');

    let basePriceUnit = Number(tour.price);
    let resolvedPackageId = null;
    let resolvedPackageName = null;
    let resolvedPackagePrice = null;
    let resolvedPackageInclusions = [];

    if (tour.type !== 'FOREIGN' && (tour.pricingMode || 'SINGLE') === 'PACKAGES') {
      const packages = parseTourPackages(tour.packages);
      if (packages.length > 0) {
        const normalizedPackageId = packageId ? String(packageId).trim() : null;
        let selectedPackage = null;
        if (normalizedPackageId) {
          selectedPackage = packages.find((pkg) => pkg.id === normalizedPackageId) || null;
          if (!selectedPackage) {
            throw ApiError.badRequest('Seçilmiş tur paketi tapılmadı və ya yenilənib.');
          }
        } else if (requirePackage) {
          throw ApiError.badRequest('Bu tur üçün paket seçilməlidir.');
        } else {
          selectedPackage = packages.reduce(
            (minPkg, pkg) => (Number(pkg.price) < Number(minPkg.price) ? pkg : minPkg),
            packages[0]
          );
        }
        basePriceUnit = Number(selectedPackage.price);
        resolvedPackageId = selectedPackage.id;
        resolvedPackageName = selectedPackage.name;
        resolvedPackagePrice = Number(selectedPackage.price);
        resolvedPackageInclusions = selectedPackage.inclusions || [];
      }
    } else if (tour.type === 'FOREIGN') {
      const hotelOptions = parseHotelOptions(tour.hotelOptions);
      if (hotelOptions.length > 0) {
        const rawRequestedOption = hotelId || packageId;
        const requestedOptionId = rawRequestedOption ? String(rawRequestedOption).trim() : null;
        let selectedHotel = null;
        if (requestedOptionId) {
          selectedHotel = hotelOptions.find((h) => h.id === requestedOptionId) || null;
          if (!selectedHotel) {
            throw ApiError.badRequest('Seçilmiş hotel variantı tapılmadı və ya yenilənib.');
          }
        } else {
          selectedHotel = hotelOptions.reduce(
            (minHtl, htl) => (Number(htl.price) < Number(minHtl.price) ? htl : minHtl),
            hotelOptions[0]
          );
        }
        basePriceUnit = Number(selectedHotel.price);
        resolvedPackageId = selectedHotel.id;
        resolvedPackageName = `${selectedHotel.hotelName} (${selectedHotel.hotelCategory || '4*'})`;
        resolvedPackagePrice = Number(selectedHotel.price);
        resolvedPackageInclusions = selectedHotel.mealPlan ? [selectedHotel.mealPlan] : [];
      }
    }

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

    // 5. Promo Kod / Kampaniya Endirimi (Vahid CampaignsService validasiyası ilə)
    let promoDiscountApplied = 0;
    let promoError = null;
    let promoValid = false;
    let appliedPromoCode = null;
    if (promoCode && String(promoCode).trim()) {
      try {
        const promoResult = await campaignsService.validatePromoCode(
          promoCode,
          userId,
          totalAmountAZN,
          tourId
        );
        promoDiscountApplied = Number(promoResult?.discountAmount || 0);
        promoValid = promoDiscountApplied > 0;
        appliedPromoCode = promoResult?.promoCode || String(promoCode).trim().toUpperCase();
        totalAmountAZN = Math.max(0, totalAmountAZN - promoDiscountApplied);
      } catch (err) {
        promoError = err?.message || 'Promo kod etibarsızdır və ya bu tura şamil edilmir';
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
      packageId: resolvedPackageId,
      packageName: resolvedPackageName,
      packagePrice: resolvedPackagePrice,
      packageInclusions: resolvedPackageInclusions,
      basePrice: basePriceUnit,
      basePriceAZN: basePriceUnit,
      pricePerSeatAZN: Math.round(pricePerSeat * 100) / 100,
      subtotal: Math.round(subtotalAZN * 100) / 100,
      earlyBirdDiscount: Math.round(earlyBirdDiscountTotal * 100) / 100,
      loyaltyDiscount: Math.round(loyaltyDiscountAZN * 100) / 100,
      loyaltyDiscountPercent,
      promoDiscount: Math.round(promoDiscountApplied * 100) / 100,
      promoDiscountAZN: Math.round(promoDiscountApplied * 100) / 100,
      promoValid,
      appliedPromoCode,
      promoError,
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
