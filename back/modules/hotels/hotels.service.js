import prisma from '../../config/db.js';
import { calculateDynamicRoomRate } from '../../utils/yield-engine.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import ApiError from '../../core/api.error.js';
import { AZ_REGIONS_CATALOG, getAllRegionSynonymsMap } from '../../config/azRegions.js';

const LEGACY_HOTEL_REGION_SYNONYMS = {
  qəbələ: ['Qəbələ', 'Qebele', 'Gabala', 'Tufandağ', 'Tufandag', 'Nohurgöl'],
  qebele: ['Qəbələ', 'Qebele', 'Gabala', 'Tufandağ'],
  gabala: ['Qəbələ', 'Qebele', 'Gabala', 'Tufandağ'],
  quba: ['Quba', 'Guba', 'Şahdağ', 'Shahdag', 'Qəçrəş', 'İqrığ'],
  guba: ['Quba', 'Guba', 'Şahdağ'],
  qusar: ['Qusar', 'Gusar', 'Şahdağ', 'Shahdag', 'Laza'],
  şahdağ: ['Şahdağ', 'Shahdag', 'Qusar', 'Quba'],
  shahdag: ['Şahdağ', 'Shahdag', 'Qusar', 'Quba'],
  şuşa: ['Şuşa', 'Shusha', 'Susa', 'Qarabağ', 'Cıdır Düzü'],
  shusha: ['Şuşa', 'Shusha', 'Susa', 'Qarabağ'],
  qarabağ: ['Qarabağ', 'Karabakh', 'Şuşa', 'Shusha'],
  karabakh: ['Qarabağ', 'Karabakh', 'Şuşa', 'Shusha'],
  lənkəran: ['Lənkəran', 'Lenkeran', 'Lankaran', 'Talış', 'Haftoni'],
  lenkeran: ['Lənkəran', 'Lenkeran', 'Lankaran', 'Haftoni'],
  lankaran: ['Lənkəran', 'Lenkeran', 'Lankaran', 'Haftoni'],
  bakı: ['Bakı', 'Baki', 'Baku', 'Abşeron', 'Xəzər', 'Bilgəh', 'Mərdəkan'],
  baki: ['Bakı', 'Baki', 'Baku', 'Abşeron', 'Xəzər'],
  baku: ['Bakı', 'Baki', 'Baku', 'Abşeron', 'Xəzər'],
  şəki: ['Şəki', 'Sheki', 'Seki', 'Kiş'],
  sheki: ['Şəki', 'Sheki', 'Seki'],
  naftalan: ['Naftalan', 'Goranboy'],
  ismayıllı: ['İsmayıllı', 'Ismayilli', 'Lahıc'],
  şamaxı: ['Şamaxı', 'Shamakhi', 'Samaxi'],
};

const HOTEL_REGION_SYNONYMS = (() => {
  const merged = {};
  const azMap = getAllRegionSynonymsMap();
  for (const [key, terms] of Object.entries(azMap)) {
    merged[key] = [...terms];
  }
  for (const [key, terms] of Object.entries(LEGACY_HOTEL_REGION_SYNONYMS)) {
    const k = key.toLowerCase();
    merged[k] = Array.from(new Set([...(merged[k] || []), ...terms]));
  }
  const karabakhTerms = AZ_REGIONS_CATALOG.filter((r) => r.isKarabakh).flatMap((r) => [r.code, r.nameAz]);
  for (const key of ['qarabağ', 'karabakh', 'qarabag']) {
    merged[key] = Array.from(new Set([...(merged[key] || []), 'Qarabağ', 'Karabakh', ...karabakhTerms]));
  }
  return merged;
})();

class HotelsService {
  _formatHotelForClient(hotel, minPrice = null) {
    let parsedAmenities = [];
    try {
      parsedAmenities = typeof hotel.amenities === 'string' ? JSON.parse(hotel.amenities) : (hotel.amenities || []);
    } catch {
      parsedAmenities = [];
    }

    let parsedImages = [];
    try {
      parsedImages = typeof hotel.images === 'string' ? JSON.parse(hotel.images) : (hotel.images || []);
    } catch {
      parsedImages = [];
    }

    return {
      id: hotel.id,
      companyId: hotel.companyId,
      name: hotel.name,
      legalName: hotel.legalName,
      category: hotel.category,
      starRating: hotel.starRating,
      city: hotel.city,
      region: hotel.region,
      address: hotel.address,
      lat: hotel.lat,
      lng: hotel.lng,
      checkInTime: hotel.checkInTime,
      checkOutTime: hotel.checkOutTime,
      description: hotel.description,
      amenities: parsedAmenities,
      cancellationPolicy: hotel.cancellationPolicy,
      images: parsedImages,
      featuredImage: hotel.featuredImage || (parsedImages.length > 0 ? parsedImages[0] : null),
      rating: hotel.rating || 0.0,
      reviewCount: hotel.reviewCount || 0,
      isFeatured: hotel.isFeatured,
      isActive: hotel.isActive,
      allowInstallments: hotel.allowInstallments ?? true,
      allowDeposit: hotel.allowDeposit ?? true,
      dynamicPricingActive: hotel.dynamicPricingActive ?? true,
      minPrice: minPrice !== null ? minPrice : (hotel.minPrice || 0),
      roomTypesCount: hotel._count?.roomTypes || hotel.roomTypes?.length || 0,
      createdAt: hotel.createdAt,
      updatedAt: hotel.updatedAt,
    };
  }

  _formatRoomTypeForClient(room, checkIn = null, checkOut = null, dynamicPricingActive = true) {
    let parsedAmenities = [];
    try {
      parsedAmenities = typeof room.amenities === 'string' ? JSON.parse(room.amenities) : (room.amenities || []);
    } catch {
      parsedAmenities = [];
    }

    let parsedImages = [];
    try {
      parsedImages = typeof room.images === 'string' ? JSON.parse(room.images) : (room.images || []);
    } catch {
      parsedImages = [];
    }

    const basePriceNum = Number(room.basePrice);
    const targetDate = checkIn || new Date().toISOString();

    let activeOverride = null;
    let availableCount = room.totalRoomsCount;
    if (room.availabilityCalendar && room.availabilityCalendar.length > 0) {
      const todayCal = room.availabilityCalendar[0];
      if (todayCal.priceOverride !== null && todayCal.priceOverride !== undefined) {
        activeOverride = Number(todayCal.priceOverride);
      }
      if (todayCal.availableCount !== undefined) availableCount = todayCal.availableCount;
    }

    const dynamicRate = calculateDynamicRoomRate({
      basePrice: basePriceNum,
      availableCount,
      totalRoomsCount: room.totalRoomsCount,
      targetDate,
      priceOverride: activeOverride,
      dynamicPricingActive
    });

    return {
      id: room.id,
      hotelId: room.hotelId,
      name: room.name,
      description: room.description,
      capacityAdults: room.capacityAdults,
      capacityChildren: room.capacityChildren,
      maxOccupancy: room.maxOccupancy,
      bedType: room.bedType,
      bedCount: room.bedCount,
      roomSizeSqM: room.roomSizeSqM,
      mealPlan: room.mealPlan,
      basePrice: basePriceNum,
      currentPrice: dynamicRate.price,
      isSurge: dynamicRate.isSurge,
      isDiscount: dynamicRate.isDiscount,
      surgeType: dynamicRate.surgeType,
      surgeReason: dynamicRate.reason,
      totalRoomsCount: room.totalRoomsCount,
      availableRoomsCount: availableCount,
      amenities: parsedAmenities,
      images: parsedImages,
      isActive: room.isActive,
    };
  }

  async searchHotels(query = {}) {
    const {
      city,
      region,
      category,
      starRating,
      minPrice,
      maxPrice,
      checkIn,
      checkInDate,
      checkOut,
      checkOutDate,
      adults,
      children,
      amenities,
      search,
      q,
      allowDeposit,
      allowInstallments,
      isFeatured,
      sort = 'popular',
      sortBy,
      page = 1,
      limit = 20
    } = query;

    const resolvedCheckIn = checkIn || checkInDate || null;
    const activeSort = sortBy || sort || 'popular';

    const andConditions = [
      { isActive: true },
      { deletedAt: null }
    ];

    if (allowDeposit === true || allowDeposit === 'true') {
      andConditions.push({ allowDeposit: true });
    }

    if (allowInstallments === true || allowInstallments === 'true') {
      andConditions.push({ allowInstallments: true });
    }

    if (isFeatured === true || isFeatured === 'true') {
      andConditions.push({ isFeatured: true });
    }

    if (category && category !== 'all' && category !== 'ALL') {
      andConditions.push({ category: { contains: category, mode: 'insensitive' } });
    }

    if (starRating) {
      let stars = [];
      if (Array.isArray(starRating)) {
        stars = starRating.map((s) => parseInt(s, 10));
      } else if (typeof starRating === 'string') {
        stars = starRating.split(',').map((s) => parseInt(s.trim(), 10));
      } else {
        stars = [parseInt(starRating, 10)];
      }
      const validStars = stars.filter((s) => !isNaN(s) && s > 0);
      if (validStars.length > 0) {
        andConditions.push({ starRating: { in: validStars } });
      }
    }

    if (city && city !== 'Bütün Şəhərlər' && city !== 'all' && city !== 'ALL') {
      const cityLower = city.toLowerCase().trim();
      const cityTerms = HOTEL_REGION_SYNONYMS[cityLower] || [city.trim()];
      const cityOrs = [];
      for (const t of cityTerms) {
        cityOrs.push({ city: { contains: t, mode: 'insensitive' } });
        cityOrs.push({ region: { contains: t, mode: 'insensitive' } });
        cityOrs.push({ address: { contains: t, mode: 'insensitive' } });
        cityOrs.push({ name: { contains: t, mode: 'insensitive' } });
      }
      andConditions.push({ OR: cityOrs });
    }

    if (region && region !== 'all' && region !== 'ALL') {
      const regionLower = region.toLowerCase().trim();
      const regionTerms = HOTEL_REGION_SYNONYMS[regionLower] || [region.trim()];
      const regionOrs = [];
      for (const t of regionTerms) {
        regionOrs.push({ region: { contains: t, mode: 'insensitive' } });
        regionOrs.push({ city: { contains: t, mode: 'insensitive' } });
        regionOrs.push({ name: { contains: t, mode: 'insensitive' } });
      }
      andConditions.push({ OR: regionOrs });
    }

    const searchTerm = (search || q || '').trim();
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      const searchTerms = HOTEL_REGION_SYNONYMS[searchLower] || [searchTerm];
      const searchOrs = [];
      for (const term of searchTerms) {
        searchOrs.push({ name: { contains: term, mode: 'insensitive' } });
        searchOrs.push({ city: { contains: term, mode: 'insensitive' } });
        searchOrs.push({ region: { contains: term, mode: 'insensitive' } });
        searchOrs.push({ address: { contains: term, mode: 'insensitive' } });
        searchOrs.push({ description: { contains: term, mode: 'insensitive' } });
      }
      andConditions.push({ OR: searchOrs });
    }

    const where = { AND: andConditions };
    const parsedCheckInDate = resolvedCheckIn ? new Date(resolvedCheckIn) : null;
    const validCheckInDate = parsedCheckInDate && !isNaN(parsedCheckInDate.getTime()) ? parsedCheckInDate : null;

    const hotels = await prisma.hotel.findMany({
      where,
      include: {
        roomTypes: {
          where: { isActive: true, deletedAt: null },
          include: {
            availabilityCalendar: {
              where: validCheckInDate ? { date: validCheckInDate } : undefined,
              take: 1
            }
          }
        },
        _count: {
          select: { roomTypes: true, hotelBookings: true }
        }
      },
      take: 100
    });

    const processedHotels = hotels
      .map((hotel) => {
        let minPriceForHotel = Infinity;
        let hasAvailableRooms = false;

        hotel.roomTypes.forEach((room) => {
          const base = Number(room.basePrice);
          const dynamicRate = calculateDynamicRoomRate({
            basePrice: base,
            availableCount: room.totalRoomsCount,
            totalRoomsCount: room.totalRoomsCount,
            targetDate: validCheckInDate || new Date(),
            dynamicPricingActive: hotel.dynamicPricingActive
          });

          if (dynamicRate.price < minPriceForHotel) {
            minPriceForHotel = dynamicRate.price;
          }

          const adultsCount = adults ? parseInt(adults, 10) : 1;
          const childrenCount = children ? parseInt(children, 10) : 0;
          if (room.capacityAdults >= adultsCount && room.capacityChildren >= childrenCount) {
            hasAvailableRooms = true;
          }
        });

        if (minPriceForHotel === Infinity) minPriceForHotel = 0;

        let amenitiesMatch = true;
        if (amenities) {
          let reqList = [];
          if (Array.isArray(amenities)) {
            reqList = amenities;
          } else if (typeof amenities === 'string') {
            reqList = amenities.split(',').map((a) => a.trim()).filter(Boolean);
          }
          let hotelAmenities = [];
          try {
            hotelAmenities = typeof hotel.amenities === 'string' ? JSON.parse(hotel.amenities) : (hotel.amenities || []);
          } catch {
            hotelAmenities = [];
          }

          amenitiesMatch = reqList.every((req) => {
            const reqLower = req.toLowerCase();
            return hotelAmenities.some((ha) => ha.toLowerCase().includes(reqLower));
          });
        }

        return {
          hotel,
          minPrice: minPriceForHotel,
          matchesCapacity: adults ? hasAvailableRooms : true,
          amenitiesMatch
        };
      })
      .filter((item) => {
        if (!item.matchesCapacity) return false;
        if (!item.amenitiesMatch) return false;
        if (minPrice && item.minPrice < parseFloat(minPrice)) return false;
        if (maxPrice && item.minPrice > parseFloat(maxPrice)) return false;
        return true;
      });

    if (activeSort === 'price_asc' || activeSort === 'price_low') {
      processedHotels.sort((a, b) => a.minPrice - b.minPrice);
    } else if (activeSort === 'price_desc' || activeSort === 'price_high') {
      processedHotels.sort((a, b) => b.minPrice - a.minPrice);
    } else if (activeSort === 'rating_desc' || activeSort === 'rating') {
      processedHotels.sort((a, b) => (b.hotel.rating || 0) - (a.hotel.rating || 0));
    } else {
      processedHotels.sort((a, b) => {
        if (a.hotel.isFeatured && !b.hotel.isFeatured) return -1;
        if (!a.hotel.isFeatured && b.hotel.isFeatured) return 1;
        return (b.hotel._count?.hotelBookings || 0) - (a.hotel._count?.hotelBookings || 0);
      });
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const paginated = processedHotels.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    return {
      hotels: paginated.map((item) => this._formatHotelForClient(item.hotel, item.minPrice)),
      total: processedHotels.length,
      page: pageNum,
      totalPages: Math.ceil(processedHotels.length / limitNum)
    };
  }

  /**
   * Get single hotel details by ID with rooms and dynamic rates
   * Supports both checkIn/checkOut AND checkInDate/checkOutDate query params
   */
  async getHotelDetails(hotelId, query = {}) {
    const resolvedCheckIn = query.checkIn || query.checkInDate || null;
    const resolvedCheckOut = query.checkOut || query.checkOutDate || null;

    const checkInObj = resolvedCheckIn ? new Date(resolvedCheckIn) : null;
    const checkOutObj = resolvedCheckOut ? new Date(resolvedCheckOut) : null;
    const validCheckIn = checkInObj && !isNaN(checkInObj.getTime()) ? checkInObj : null;
    const validCheckOut = checkOutObj && !isNaN(checkOutObj.getTime()) ? checkOutObj : null;

    const hotel = await prisma.hotel.findFirst({
      where: {
        id: hotelId,
        isActive: true,
        deletedAt: null
      },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            rating: true,
            phoneNumber: true,
            email: true
          }
        },
        roomTypes: {
          where: { isActive: true, deletedAt: null },
          include: {
            availabilityCalendar: {
              where: validCheckIn
                ? {
                    date: {
                      gte: validCheckIn,
                      lte: validCheckOut || validCheckIn
                    }
                  }
                : undefined,
              orderBy: { date: 'asc' }
            }
          }
        }
      }
    });

    if (!hotel) {
      throw ApiError.notFound('Otel tapılmadı və ya aktiv deyil.');
    }

    let minPrice = Infinity;
    const formattedRooms = hotel.roomTypes.map((room) => {
      const formatted = this._formatRoomTypeForClient(room, validCheckIn, validCheckOut, hotel.dynamicPricingActive);
      if (formatted.currentPrice < minPrice) minPrice = formatted.currentPrice;
      return formatted;
    });

    if (minPrice === Infinity) minPrice = 0;

    const formattedHotel = this._formatHotelForClient(hotel, minPrice);
    formattedHotel.company = hotel.company;
    formattedHotel.rooms = formattedRooms;
    formattedHotel.roomTypes = formattedRooms;

    return formattedHotel;
  }

  /**
   * Get recommended hotels for a tour (Cross-sell)
   * Uses Tour.regions relation safely (Tour has no scalar region column)
   */
  async getRecommendedHotelsForTour(tourId) {
    const recommendations = await prisma.tourHotelRecommendation.findMany({
      where: { tourId },
      include: {
        hotel: {
          include: {
            roomTypes: {
              where: { isActive: true, deletedAt: null },
              take: 3
            }
          }
        }
      }
    });

    if (recommendations.length > 0) {
      return recommendations
        .filter((rec) => rec.hotel && !rec.hotel.deletedAt && rec.hotel.isActive)
        .map((rec) => {
          const hotelFormatted = this._formatHotelForClient(rec.hotel);
          return {
            ...hotelFormatted,
            packageDiscountPercent: rec.packageDiscountPercent,
            recommendedRooms: rec.hotel.roomTypes.map((r) => this._formatRoomTypeForClient(r))
          };
        });
    }

    // Fallback: Find top-rated hotels matching tour's regions relation or destinationCountry
    const tour = await prisma.tour.findFirst({
      where: { id: tourId, deletedAt: null },
      select: {
        regions: { orderBy: { sortOrder: 'asc' }, select: { name: true } },
        destinationCountry: true,
        type: true
      }
    });

    if (!tour) return [];

    const where = {
      isActive: true,
      deletedAt: null
    };

    const regionNames = (tour.regions || [])
      .map((r) => (r.name || '').trim())
      .filter(Boolean);

    if (tour.type === 'DOMESTIC' && regionNames.length > 0) {
      const expandedTerms = Array.from(
        new Set(
          regionNames.flatMap((rn) => HOTEL_REGION_SYNONYMS[rn.toLowerCase()] || [rn])
        )
      );
      where.OR = expandedTerms.flatMap((rn) => [
        { region: { contains: rn, mode: 'insensitive' } },
        { city: { contains: rn, mode: 'insensitive' } }
      ]);
    } else if (tour.destinationCountry) {
      where.OR = [
        { city: { contains: tour.destinationCountry, mode: 'insensitive' } },
        { region: { contains: tour.destinationCountry, mode: 'insensitive' } }
      ];
    }

    const fallbackHotels = await prisma.hotel.findMany({
      where,
      include: {
        roomTypes: {
          where: { isActive: true, deletedAt: null },
          take: 2
        }
      },
      orderBy: { rating: 'desc' },
      take: 4
    });

    return fallbackHotels.map((h) => {
      const formatted = this._formatHotelForClient(h);
      return {
        ...formatted,
        packageDiscountPercent: 10,
        recommendedRooms: h.roomTypes.map((r) => this._formatRoomTypeForClient(r))
      };
    });
  }

  /**
   * Vendor: Create a new hotel
   */
  async createHotel(companyId, data) {
    if (!data.name || !data.city || !data.address) {
      throw ApiError.badRequest('Otel adı, şəhər və ünvan sahələri vacibdir.');
    }

    const id = await generateUniqueId('H', 'hotel');

    const hotel = await prisma.hotel.create({
      data: {
        id,
        companyId,
        name: data.name,
        legalName: data.legalName || data.name,
        category: data.category || 'HOTEL_4_STAR',
        starRating: data.starRating ? parseInt(data.starRating, 10) : 4,
        city: data.city,
        region: data.region || data.city,
        address: data.address,
        lat: data.lat ? parseFloat(data.lat) : null,
        lng: data.lng ? parseFloat(data.lng) : null,
        checkInTime: data.checkInTime || '14:00',
        checkOutTime: data.checkOutTime || '12:00',
        description: data.description || '',
        amenities: typeof data.amenities === 'string' ? data.amenities : JSON.stringify(data.amenities || []),
        cancellationPolicy: data.cancellationPolicy || 'Girişə 48 saat qalmışadək pulsuz ləğvetmə.',
        images: typeof data.images === 'string' ? data.images : JSON.stringify(data.images || []),
        featuredImage: data.featuredImage || (Array.isArray(data.images) && data.images[0]) || null,
        allowInstallments: data.allowInstallments ?? true,
        allowDeposit: data.allowDeposit ?? true,
        dynamicPricingActive: data.dynamicPricingActive ?? true,
      }
    });

    return this._formatHotelForClient(hotel);
  }

  /**
   * Vendor: Update existing hotel
   */
  async updateHotel(hotelId, companyId, data) {
    const where = { id: hotelId, deletedAt: null };
    if (companyId) where.companyId = companyId;

    const existing = await prisma.hotel.findFirst({ where });
    if (!existing) {
      throw ApiError.notFound('Otel tapılmadı və ya bu əməliyyata icazəniz yoxdur.');
    }

    const updateData = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.legalName !== undefined) updateData.legalName = data.legalName;
    if (data.category !== undefined) updateData.category = data.category;
    if (data.starRating !== undefined) updateData.starRating = parseInt(data.starRating, 10);
    if (data.city !== undefined) updateData.city = data.city;
    if (data.region !== undefined) updateData.region = data.region;
    if (data.address !== undefined) updateData.address = data.address;
    if (data.lat !== undefined) updateData.lat = data.lat ? parseFloat(data.lat) : null;
    if (data.lng !== undefined) updateData.lng = data.lng ? parseFloat(data.lng) : null;
    if (data.checkInTime !== undefined) updateData.checkInTime = data.checkInTime;
    if (data.checkOutTime !== undefined) updateData.checkOutTime = data.checkOutTime;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.amenities !== undefined) {
      updateData.amenities = typeof data.amenities === 'string' ? data.amenities : JSON.stringify(data.amenities);
    }
    if (data.cancellationPolicy !== undefined) updateData.cancellationPolicy = data.cancellationPolicy;
    if (data.images !== undefined) {
      updateData.images = typeof data.images === 'string' ? data.images : JSON.stringify(data.images);
    }
    if (data.featuredImage !== undefined) updateData.featuredImage = data.featuredImage;
    if (data.allowInstallments !== undefined) updateData.allowInstallments = Boolean(data.allowInstallments);
    if (data.allowDeposit !== undefined) updateData.allowDeposit = Boolean(data.allowDeposit);
    if (data.dynamicPricingActive !== undefined) updateData.dynamicPricingActive = Boolean(data.dynamicPricingActive);
    if (data.isActive !== undefined) updateData.isActive = Boolean(data.isActive);

    const updated = await prisma.hotel.update({
      where: { id: hotelId },
      data: updateData
    });

    return this._formatHotelForClient(updated);
  }

  /**
   * Vendor: Soft-delete hotel (with ownership & active booking guard)
   */
  async deleteHotel(hotelId, companyId) {
    const where = { id: hotelId, deletedAt: null };
    if (companyId) where.companyId = companyId;

    const existing = await prisma.hotel.findFirst({ where });
    if (!existing) {
      throw ApiError.notFound('Otel tapılmadı və ya bu əməliyyata icazəniz yoxdur.');
    }

    const activeBookingsCount = await prisma.hotelBooking.count({
      where: {
        hotelId,
        status: { in: ['CONFIRMED', 'PARTIALLY_PAID', 'PENDING'] },
        checkOutDate: { gte: new Date() },
        deletedAt: null
      }
    });

    if (activeBookingsCount > 0) {
      throw ApiError.badRequest('Bu otel üzrə aktiv rezervasiyalar mövcuddur. Silmək əvəzinə oteli deaktiv edin.');
    }

    await prisma.hotel.update({
      where: { id: hotelId },
      data: { deletedAt: new Date(), isActive: false }
    });

    return { success: true, id: hotelId };
  }

  /**
   * Vendor: Get my hotels
   */
  async getVendorHotels(companyId) {
    const where = { deletedAt: null };
    if (companyId) where.companyId = companyId;

    const hotels = await prisma.hotel.findMany({
      where,
      include: {
        roomTypes: {
          where: { deletedAt: null }
        },
        _count: {
          select: { roomTypes: true, hotelBookings: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return hotels.map((h) => {
      const formatted = this._formatHotelForClient(h);
      formatted.rooms = (h.roomTypes || []).map((r) => this._formatRoomTypeForClient(r, null, null, h.dynamicPricingActive));
      formatted.roomTypes = formatted.rooms;
      return formatted;
    });
  }

  /**
   * Vendor: Create room type
   */
  async createRoomType(hotelId, companyId, data) {
    const where = { id: hotelId, deletedAt: null };
    if (companyId) where.companyId = companyId;

    const hotel = await prisma.hotel.findFirst({ where });
    if (!hotel) {
      throw ApiError.notFound('Otel tapılmadı və ya bu əməliyyata icazəniz yoxdur.');
    }

    if (!data.name) {
      throw ApiError.badRequest('Otaq növünün adı daxil edilməlidir.');
    }

    const id = await generateUniqueId('RT', 'roomType');

    const room = await prisma.roomType.create({
      data: {
        id,
        hotelId,
        name: data.name,
        description: data.description || '',
        capacityAdults: parseInt(data.capacityAdults, 10) || 2,
        capacityChildren: parseInt(data.capacityChildren, 10) || 1,
        maxOccupancy: parseInt(data.maxOccupancy, 10) || 3,
        bedType: data.bedType || 'DOUBLE',
        bedCount: parseInt(data.bedCount, 10) || 1,
        roomSizeSqM: data.roomSizeSqM ? parseInt(data.roomSizeSqM, 10) : null,
        mealPlan: data.mealPlan || 'BB',
        basePrice: parseFloat(data.basePrice) || 50,
        totalRoomsCount: parseInt(data.totalRoomsCount, 10) || 5,
        amenities: typeof data.amenities === 'string' ? data.amenities : JSON.stringify(data.amenities || []),
        images: typeof data.images === 'string' ? data.images : JSON.stringify(data.images || []),
      }
    });

    return this._formatRoomTypeForClient(room);
  }

  /**
   * Vendor: Update room type (with ownership check)
   */
  async updateRoomType(roomTypeId, companyId, data) {
    const room = await prisma.roomType.findFirst({
      where: { id: roomTypeId, deletedAt: null },
      include: { hotel: { select: { companyId: true, dynamicPricingActive: true } } }
    });

    if (!room || (companyId && room.hotel.companyId !== companyId)) {
      throw ApiError.notFound('Otaq növü tapılmadı və ya bu əməliyyata icazəniz yoxdur.');
    }

    const updateData = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.capacityAdults !== undefined) updateData.capacityAdults = parseInt(data.capacityAdults, 10);
    if (data.capacityChildren !== undefined) updateData.capacityChildren = parseInt(data.capacityChildren, 10);
    if (data.maxOccupancy !== undefined) updateData.maxOccupancy = parseInt(data.maxOccupancy, 10);
    if (data.bedType !== undefined) updateData.bedType = data.bedType;
    if (data.bedCount !== undefined) updateData.bedCount = parseInt(data.bedCount, 10);
    if (data.roomSizeSqM !== undefined) updateData.roomSizeSqM = data.roomSizeSqM ? parseInt(data.roomSizeSqM, 10) : null;
    if (data.mealPlan !== undefined) updateData.mealPlan = data.mealPlan;
    if (data.basePrice !== undefined) updateData.basePrice = parseFloat(data.basePrice);
    if (data.totalRoomsCount !== undefined) updateData.totalRoomsCount = parseInt(data.totalRoomsCount, 10);
    if (data.amenities !== undefined) {
      updateData.amenities = typeof data.amenities === 'string' ? data.amenities : JSON.stringify(data.amenities);
    }
    if (data.images !== undefined) {
      updateData.images = typeof data.images === 'string' ? data.images : JSON.stringify(data.images);
    }
    if (data.isActive !== undefined) updateData.isActive = Boolean(data.isActive);

    const updated = await prisma.roomType.update({
      where: { id: roomTypeId },
      data: updateData
    });

    return this._formatRoomTypeForClient(updated, null, null, room.hotel.dynamicPricingActive);
  }

  /**
   * Vendor: Soft-delete room type (with ownership & active booking guard)
   */
  async deleteRoomType(roomTypeId, companyId) {
    const room = await prisma.roomType.findFirst({
      where: { id: roomTypeId, deletedAt: null },
      include: { hotel: { select: { companyId: true } } }
    });

    if (!room || (companyId && room.hotel.companyId !== companyId)) {
      throw ApiError.notFound('Otaq növü tapılmadı və ya bu əməliyyata icazəniz yoxdur.');
    }

    const activeBookingsCount = await prisma.hotelBooking.count({
      where: {
        roomTypeId,
        status: { in: ['CONFIRMED', 'PARTIALLY_PAID', 'PENDING'] },
        checkOutDate: { gte: new Date() },
        deletedAt: null
      }
    });

    if (activeBookingsCount > 0) {
      throw ApiError.badRequest('Bu otaq növü üzrə aktiv rezervasiyalar mövcuddur. Silmək əvəzinə deaktiv edin.');
    }

    await prisma.roomType.update({
      where: { id: roomTypeId },
      data: { deletedAt: new Date(), isActive: false }
    });

    return { success: true, id: roomTypeId };
  }

  /**
   * Public/Vendor: Get 30-day room availability and pricing matrix
   */
  async getRoomAvailabilityMatrix(roomTypeId, companyId = null, startDate = null, endDate = null) {
    const room = await prisma.roomType.findFirst({
      where: { id: roomTypeId, deletedAt: null },
      include: {
        hotel: { select: { id: true, name: true, companyId: true, dynamicPricingActive: true, isActive: true, deletedAt: true } }
      }
    });

    if (!room || room.hotel?.deletedAt || (companyId && room.hotel.companyId !== companyId)) {
      throw ApiError.notFound('Otaq növü tapılmadı.');
    }

    const start = startDate ? new Date(startDate) : new Date();
    if (isNaN(start.getTime())) {
      throw ApiError.badRequest('Başlama tarixi düzgün deyil.');
    }
    start.setHours(0, 0, 0, 0);

    const end = endDate ? new Date(endDate) : new Date(start.getTime() + 30 * 24 * 60 * 60 * 1000);
    if (isNaN(end.getTime()) || end < start) {
      throw ApiError.badRequest('Bitmə tarixi düzgün deyil.');
    }
    // Limit max range to 90 days to prevent runaway loops
    const maxEnd = new Date(start.getTime() + 90 * 24 * 60 * 60 * 1000);
    const boundedEnd = end > maxEnd ? maxEnd : end;
    boundedEnd.setHours(23, 59, 59, 999);

    const calendarEntries = await prisma.roomAvailabilityCalendar.findMany({
      where: {
        roomTypeId,
        date: { gte: start, lte: boundedEnd }
      }
    });

    const entryMap = new Map();
    calendarEntries.forEach((entry) => {
      const dateKey = entry.date.toISOString().slice(0, 10);
      entryMap.set(dateKey, entry);
    });

    const matrix = [];
    const current = new Date(start);
    while (current <= boundedEnd) {
      const dateKey = current.toISOString().slice(0, 10);
      const entry = entryMap.get(dateKey);

      const availableCount = entry ? entry.availableCount : room.totalRoomsCount;
      const priceOverride = entry ? entry.priceOverride : null;
      const isBlocked = entry ? entry.isBlocked : false;

      const dynamicRate = calculateDynamicRoomRate({
        basePrice: Number(room.basePrice),
        availableCount,
        totalRoomsCount: room.totalRoomsCount,
        targetDate: current,
        priceOverride,
        dynamicPricingActive: room.hotel.dynamicPricingActive
      });

      matrix.push({
        date: dateKey,
        dayOfWeek: current.toLocaleDateString('az-AZ', { weekday: 'short' }),
        basePrice: Number(room.basePrice),
        effectivePrice: dynamicRate.price,
        isOverride: priceOverride !== null,
        availableCount,
        totalRoomsCount: room.totalRoomsCount,
        isBlocked,
        isSurge: dynamicRate.isSurge,
        isDiscount: dynamicRate.isDiscount,
        surgeType: dynamicRate.surgeType
      });

      current.setDate(current.getDate() + 1);
    }

    return {
      room: {
        id: room.id,
        name: room.name,
        hotelName: room.hotel.name,
        basePrice: Number(room.basePrice),
        totalRoomsCount: room.totalRoomsCount
      },
      matrix
    };
  }

  /**
   * Vendor: Bulk update pricing and availability on calendar
   */
  async bulkUpdateRoomCalendar(roomTypeId, companyId, payload = {}) {
    const { dates, priceOverride, availableCount, isBlocked, updates } = payload;
    const room = await prisma.roomType.findFirst({
      where: { id: roomTypeId, deletedAt: null },
      include: { hotel: { select: { companyId: true } } }
    });

    if (!room || (companyId && room.hotel.companyId !== companyId)) {
      throw ApiError.notFound('Otaq növü tapılmadı və ya bu əməliyyata icazəniz yoxdur.');
    }

    if (Array.isArray(updates) && updates.length > 0) {
      const results = await Promise.all(
        updates.map(async (item) => {
          const dateObj = new Date(item.date);
          const existing = await prisma.roomAvailabilityCalendar.findUnique({
            where: {
              roomTypeId_date: {
                roomTypeId,
                date: dateObj
              }
            }
          });

          const data = {
            roomTypeId,
            date: dateObj,
            availableCount: item.availableCount !== undefined && item.availableCount !== null && item.availableCount !== ''
              ? parseInt(item.availableCount, 10)
              : (existing ? existing.availableCount : room.totalRoomsCount),
            priceOverride: item.priceOverride !== undefined && item.priceOverride !== null && item.priceOverride !== ''
              ? parseFloat(item.priceOverride)
              : (item.priceOverride === null ? null : (existing ? existing.priceOverride : null)),
            isBlocked: item.isBlocked !== undefined ? Boolean(item.isBlocked) : (existing ? existing.isBlocked : false),
          };

          if (existing) {
            return prisma.roomAvailabilityCalendar.update({
              where: { id: existing.id },
              data
            });
          } else {
            const id = await generateUniqueId('RAC', 'roomAvailabilityCalendar');
            return prisma.roomAvailabilityCalendar.create({
              data: { id, ...data }
            });
          }
        })
      );

      return {
        success: true,
        updatedDaysCount: results.length
      };
    }

    if (!Array.isArray(dates) || dates.length === 0) {
      throw ApiError.badRequest('Zəhmət olmasa ən azı bir tarix və ya yeniləmə siyahısı seçin.');
    }

    const appliedUpdates = await Promise.all(
      dates.map(async (dateStr) => {
        const dateObj = new Date(dateStr);
        const existing = await prisma.roomAvailabilityCalendar.findUnique({
          where: {
            roomTypeId_date: {
              roomTypeId,
              date: dateObj
            }
          }
        });

        const data = {
          roomTypeId,
          date: dateObj,
          availableCount: availableCount !== undefined && availableCount !== null && availableCount !== ''
            ? parseInt(availableCount, 10)
            : (existing ? existing.availableCount : room.totalRoomsCount),
          priceOverride: priceOverride !== undefined && priceOverride !== null && priceOverride !== ''
            ? parseFloat(priceOverride)
            : (priceOverride === null ? null : (existing ? existing.priceOverride : null)),
          isBlocked: isBlocked !== undefined ? Boolean(isBlocked) : (existing ? existing.isBlocked : false),
        };

        if (existing) {
          return prisma.roomAvailabilityCalendar.update({
            where: { id: existing.id },
            data
          });
        } else {
          const id = await generateUniqueId('RAC', 'roomAvailabilityCalendar');
          return prisma.roomAvailabilityCalendar.create({
            data: { id, ...data }
          });
        }
      })
    );

    return {
      success: true,
      updatedDaysCount: appliedUpdates.length
    };
  }
}

export default new HotelsService();
