 import ExcelJS from 'exceljs';
import prisma from '../../config/db.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import { generateExcel } from '../../utils/excel-generator.js';
import ApiError from '../../core/api.error.js';
import cacheService from '../../utils/cache.js';
import { resolveCompanyPlan, getPlanQuotas } from '../subscriptions/plan.helper.js';
import { parseVendorHoldSeats } from './seat.service.js';

const REGION_SYNONYMS = {
  // Sheki / Şəki
  sheki: ['Şəki', 'Sheki', 'Seki', 'Kiş'],
  şəki: ['Şəki', 'Sheki', 'Seki', 'Kiş'],
  seki: ['Şəki', 'Sheki', 'Seki'],

  // Shusha / Qarabağ
  shusha: ['Şuşa', 'Shusha', 'Susa', 'Cıdır Düzü', 'Qarabağ'],
  şuşa: ['Şuşa', 'Shusha', 'Susa', 'Cıdır Düzü', 'Qarabağ'],
  susa: ['Şuşa', 'Shusha', 'Susa', 'Qarabağ'],
  karabakh: ['Qarabağ', 'Karabakh', 'Şuşa', 'Shusha', 'Xankəndi', 'Laçın', 'Ağdam', 'Kəlbəcər'],
  qarabağ: ['Qarabağ', 'Karabakh', 'Şuşa', 'Shusha', 'Xankəndi', 'Laçın', 'Ağdam', 'Kəlbəcər'],
  qarabag: ['Qarabağ', 'Karabakh', 'Şuşa', 'Shusha', 'Xankəndi', 'Laçın', 'Ağdam', 'Kəlbəcər'],

  // Qusar / Şahdağ
  qusar: ['Qusar', 'Gusar', 'Şahdağ', 'Shahdag', 'Laza'],
  gusar: ['Qusar', 'Gusar', 'Şahdağ', 'Shahdag'],
  shahdag: ['Şahdağ', 'Shahdag', 'Qusar', 'Gusar'],
  şahdağ: ['Şahdağ', 'Shahdag', 'Qusar', 'Gusar'],

  // Quba / Xınalıq
  quba: ['Quba', 'Guba', 'Xınalıq', 'Xaltan', 'Qəçrəş'],
  guba: ['Quba', 'Guba', 'Xınalıq'],
  khinalug: ['Xınalıq', 'Khinalug', 'Quba'],
  xınalıq: ['Xınalıq', 'Khinalug', 'Quba'],

  // Gabala / Qəbələ
  gabala: ['Qəbələ', 'Gabala', 'Qebele', 'Tufandağ', 'Nohurgöl'],
  qəbələ: ['Qəbələ', 'Gabala', 'Qebele', 'Tufandağ', 'Nohurgöl'],
  qebele: ['Qəbələ', 'Gabala', 'Qebele', 'Tufandağ', 'Nohurgöl'],

  // Lankaran / Lənkəran / Lerik
  lankaran: ['Lənkəran', 'Lankaran', 'Lenkeran', 'Lerik', 'Astara'],
  lənkəran: ['Lənkəran', 'Lankaran', 'Lenkeran', 'Lerik', 'Astara'],
  lenkeran: ['Lənkəran', 'Lankaran', 'Lenkeran', 'Lerik'],
  lerik: ['Lerik', 'Lənkəran', 'Lankaran'],

  // Shamakhi / Şamaxı / İsmayıllı
  shamakhi: ['Şamaxı', 'Shamakhi', 'Samaxi', 'İsmayıllı', 'Ismayilli', 'Lahıc'],
  şamaxı: ['Şamaxı', 'Shamakhi', 'Samaxi', 'İsmayıllı', 'Ismayilli', 'Lahıc'],
  samaxi: ['Şamaxı', 'Shamakhi', 'Samaxi', 'İsmayıllı'],
  ismayilli: ['İsmayıllı', 'Ismayilli', 'Lahıc', 'Şamaxı'],
  ismayıllı: ['İsmayıllı', 'Ismayilli', 'Lahıc', 'Şamaxı'],

  // Goygol / Göygöl / Ganja / Gəncə
  goygol: ['Göygöl', 'Goygol', 'Gəncə', 'Ganja', 'Murovdağ', 'Maralgöl'],
  göygöl: ['Göygöl', 'Goygol', 'Gəncə', 'Ganja'],
  ganja: ['Gəncə', 'Ganja', 'Göygöl', 'Goygol'],
  gəncə: ['Gəncə', 'Ganja', 'Göygöl', 'Goygol'],

  // Beynəlxalq / Xarici Ölkələr və Kurortlar
  // Türkiyə / Turkey
  turkey: ['Türkiyə', 'Turkey', 'Turkiye', 'Antalya', 'İstanbul', 'Istanbul', 'Kapadokya', 'Trabzon', 'Bodrum', 'İzmir', 'Alanya', 'Marmaris', 'Bursa'],
  türkiyə: ['Türkiyə', 'Turkey', 'Turkiye', 'Antalya', 'İstanbul', 'Istanbul', 'Kapadokya', 'Trabzon', 'Bodrum', 'İzmir', 'Alanya', 'Marmaris', 'Bursa'],
  turkiye: ['Türkiyə', 'Turkey', 'Turkiye', 'Antalya', 'İstanbul', 'Istanbul', 'Kapadokya', 'Trabzon', 'Bodrum', 'İzmir', 'Alanya'],
  antalya: ['Antalya', 'Türkiyə', 'Turkey'],
  istanbul: ['İstanbul', 'Istanbul', 'Türkiyə', 'Turkey'],
  kapadokya: ['Kapadokya', 'Cappadocia', 'Türkiyə', 'Turkey'],

  // Gürcüstan / Georgia
  georgia: ['Gürcüstan', 'Georgia', 'Gurcustan', 'Tbilisi', 'Batumi', 'Kazbegi', 'Bakuriani', 'Qudauri', 'Gudauri'],
  gürcüstan: ['Gürcüstan', 'Georgia', 'Gurcustan', 'Tbilisi', 'Batumi', 'Kazbegi', 'Bakuriani', 'Qudauri', 'Gudauri'],
  gurcustan: ['Gürcüstan', 'Georgia', 'Gurcustan', 'Tbilisi', 'Batumi'],
  tbilisi: ['Tbilisi', 'Gürcüstan', 'Georgia'],
  batumi: ['Batumi', 'Gürcüstan', 'Georgia'],

  // BƏƏ (Dubay) / UAE
  uae: ['BƏƏ', 'UAE', 'Dubay', 'Dubai', 'Abu Dabi', 'Abu Dhabi', 'Şarja', 'Sharjah'],
  dubai: ['Dubay', 'Dubai', 'BƏƏ', 'UAE'],
  dubay: ['Dubay', 'Dubai', 'BƏƏ', 'UAE'],
  'bəə': ['BƏƏ', 'UAE', 'Dubay', 'Dubai', 'Abu Dabi', 'Abu Dhabi'],
  bee: ['BƏƏ', 'UAE', 'Dubay', 'Dubai'],

  // Avropa / Europe
  europe: ['Avropa', 'Europe', 'İtaliya', 'Italy', 'Fransa', 'France', 'Çexiya', 'Czech', 'Almaniya', 'Germany', 'Praqa', 'Prague', 'Roma', 'Rome', 'Paris', 'Budapeşt', 'Budapest'],
  avropa: ['Avropa', 'Europe', 'İtaliya', 'Italy', 'Fransa', 'France', 'Çexiya', 'Czech', 'Almaniya', 'Germany', 'Praqa', 'Roma', 'Paris'],
  italy: ['İtaliya', 'Italy', 'Roma', 'Rome', 'Milan', 'Milano', 'Venesiya'],
  'italiya': ['İtaliya', 'Italy', 'Roma', 'Rome', 'Milan'],
  france: ['Fransa', 'France', 'Paris'],
  fransa: ['Fransa', 'France', 'Paris'],
  czech: ['Çexiya', 'Czech', 'Praqa', 'Prague'],
  'çexiya': ['Çexiya', 'Czech', 'Praqa', 'Prague'],

  // Misir / Egypt
  egypt: ['Misir', 'Egypt', 'Şarm əl-Şeyx', 'Sharm el Sheikh', 'Qahirə', 'Cairo', 'Hurgada', 'Hurghada'],
  misir: ['Misir', 'Egypt', 'Şarm əl-Şeyx', 'Sharm', 'Qahirə', 'Hurgada'],
  sharm: ['Şarm əl-Şeyx', 'Sharm el Sheikh', 'Misir', 'Egypt'],

  // Rusiya / Russia
  russia: ['Rusiya', 'Russia', 'Moskva', 'Moscow', 'Sankt-Peterburq', 'Saint Petersburg', 'Soçi', 'Sochi'],
  rusiya: ['Rusiya', 'Russia', 'Moskva', 'Sankt-Peterburq'],

  // Asiya / Asia
  asia: ['Asiya', 'Asia', 'Tailand', 'Thailand', 'Maldiv', 'Maldives', 'Bali', 'İndoneziya', 'Dubay']
};

class ToursService {
  calculateDynamicPrice(tour, soldSeats) {
    const basePrice = Number(tour.price);
    const now = new Date();
    const startDate = new Date(tour.startDate);
    const diffMs = startDate - now;
    const daysLeft = diffMs / (1000 * 60 * 60 * 24);

    // 1. Erkən rezervasiya endirimi (Tura 30 gün və ya daha çox qalıbsa 20% endirim)
    if (daysLeft >= 30) {
      return Math.round(basePrice * 0.8 * 100) / 100;
    }

    // 2. Surge pricing: Tura 3 gün və ya daha az qalıbsa VƏ turun 90%-dən çoxu dolubsa 30% qiymət artırılır
    const occupancyPercent = tour.maxParticipants > 0 ? (soldSeats / tour.maxParticipants) * 100 : 0;
    if (daysLeft <= 3 && daysLeft >= 0 && occupancyPercent >= 90) {
      return Math.round(basePrice * 1.3 * 100) / 100;
    }

    return basePrice;
  }

  async getAll(filters = {}, companyId = null, options = {}) {
    const reqUser = options.reqUser || null;
    const withMeta = Boolean(options.withMeta);
    const isPrivileged = Boolean(
      companyId || (reqUser && (reqUser.role === 'Vendor' || reqUser.role === 'SuperAdmin'))
    );

    const cacheKey = `tours_all_${JSON.stringify(filters)}_${companyId || 'all'}_${isPrivileged ? 'priv' : 'pub'}_${withMeta ? 'meta' : 'arr'}`;
    const cached = cacheService.get(cacheKey);
    if (cached) return cached;

    const {
      search,
      status,
      type,
      category,
      minPrice,
      maxPrice,
      region,
      regions,
      companyId: queryCompanyId,
      transportType,
      transportTypes,
      sortBy,
      startDate,
      duration,
      durations,
      flightOnly,
      hasFlight,
      hotelOnly,
      hotelCategory,
      hotelCategories,
      allowDeposit,
      allowInstallments,
      visaFree,
      isKarabakh,
      rating,
      minRating,
      page,
      limit
    } = filters;

    const where = {
      deletedAt: null
    };
    const targetCompanyId = companyId || queryCompanyId;
    if (targetCompanyId) {
      where.companyId = targetCompanyId;
    }

    if (!isPrivileged) {
      // İctimai və adi istifadəçi sorğuları üçün həmişə yalnız Active turlar göstərilir
      where.status = 'Active';
    } else if (status && status !== 'all' && status !== 'ALL') {
      where.status = status;
    }

    const targetType = type || category;
    if (targetType && targetType !== 'all' && targetType !== 'ALL') {
      where.type = targetType;
    }

    if (allowDeposit === true || allowDeposit === 'true') {
      where.allowDeposit = true;
    }

    if (allowInstallments === true || allowInstallments === 'true') {
      where.allowInstallments = true;
    }

    if (visaFree === true || visaFree === 'true') {
      where.passportVisaRequired = false;
    }

    const andConditions = [];

    // Qarabağ və Zəfər marşrutları filtri
    if (isKarabakh === true || isKarabakh === 'true') {
      const karabakhTerms = [
        'Şuşa', 'Xankəndi', 'Laçın', 'Qarabağ', 'Ağdam',
        'Füzuli', 'Kəlbəcər', 'Zəngilan', 'Cəbrayıl', 'Qubadlı'
      ];
      andConditions.push({
        OR: [
          { regions: { some: { name: { in: karabakhTerms } } } },
          ...karabakhTerms.map((term) => ({ title: { contains: term } }))
        ]
      });
    }

    // Nəqliyyat növü filtri (tək və ya vergüllə ayrılmış çoxlu seçim)
    const transportInputs = [];
    if (transportTypes && transportTypes !== 'all' && transportTypes !== 'ALL') {
      const list = Array.isArray(transportTypes) ? transportTypes : String(transportTypes).split(',');
      transportInputs.push(...list);
    }
    if (transportType && transportType !== 'all' && transportType !== 'ALL') {
      const list = Array.isArray(transportType) ? transportType : String(transportType).split(',');
      transportInputs.push(...list);
    }
    const uniqueTransports = [...new Set(transportInputs.map((t) => String(t).trim()).filter(Boolean))];
    if (uniqueTransports.length > 0) {
      const transportOrs = uniqueTransports.map((tType) => {
        if (tType === 'FLIGHT') {
          return { flightIncluded: true };
        }
        if (tType === 'SPRINTER') {
          return {
            OR: [
              { transportType: { contains: 'Sprinter' } },
              { busCapacity: { lte: 20 } }
            ]
          };
        }
        if (tType === 'STANDARD_48') {
          return {
            OR: [
              { transportType: { contains: 'Bus' } },
              { busCapacity: { gte: 35 } }
            ]
          };
        }
        if (tType === 'VIP_30') {
          return {
            OR: [
              { transportType: { contains: 'VIP' } },
              { busCapacity: { gt: 20, lte: 34 } }
            ]
          };
        }
        return { transportType: { contains: tType } };
      });
      andConditions.push({ OR: transportOrs });
    }

    // Aviabilet daxil filtri
    if (flightOnly === true || flightOnly === 'true' || hasFlight === true || hasFlight === 'true') {
      andConditions.push({ flightIncluded: true });
    }

    // 4-5 ulduz otel yerləşməsi filtri
    if (hotelOnly === true || hotelOnly === 'true') {
      andConditions.push({
        OR: [
          { hotelCategory: { in: ['4*', '5*', 'Resort', '4* - 5*'] } },
          { hotelName: { contains: '4*' } },
          { hotelName: { contains: '5*' } },
          { hotelName: { contains: 'Plaza' } },
          { hotelName: { contains: 'Resort' } },
          { hotelName: { contains: 'Hotel' } }
        ]
      });
    }

    // Xüsusi otel kateqoriyası filtri (tək və ya vergüllə ayrılmış çoxlu seçim)
    const hotelCatInputs = [];
    if (hotelCategories && hotelCategories !== 'all' && hotelCategories !== 'ALL') {
      const list = Array.isArray(hotelCategories) ? hotelCategories : String(hotelCategories).split(',');
      hotelCatInputs.push(...list);
    }
    if (hotelCategory && hotelCategory !== 'all' && hotelCategory !== 'ALL') {
      const list = Array.isArray(hotelCategory) ? hotelCategory : String(hotelCategory).split(',');
      hotelCatInputs.push(...list);
    }
    const uniqueHotelCats = [...new Set(hotelCatInputs.map((c) => String(c).trim()).filter(Boolean))];
    if (uniqueHotelCats.length > 0) {
      const catOrs = [];
      for (const cat of uniqueHotelCats) {
        const digitMatch = cat.match(/[345]/);
        if (digitMatch) {
          catOrs.push({ hotelCategory: { contains: digitMatch[0] } });
          catOrs.push({ hotelCategory: `${digitMatch[0]}*` });
        } else {
          catOrs.push({ hotelCategory: { contains: cat } });
        }
      }
      if (catOrs.length > 0) {
        andConditions.push({ OR: catOrs });
      }
    }

    // Ağıllı Region və Sinonim Axtarışı (tək region və ya vergüllə ayrılmış regions)
    const regionInputs = [];
    if (regions && regions !== 'all' && regions !== 'All' && regions !== 'ALL') {
      const list = Array.isArray(regions) ? regions : String(regions).split(',');
      regionInputs.push(...list);
    }
    if (region && region !== 'all' && region !== 'All' && region !== 'ALL') {
      const list = Array.isArray(region) ? region : String(region).split(',');
      regionInputs.push(...list);
    }
    const uniqueRegionItems = [...new Set(regionInputs.map((r) => String(r).trim()).filter(Boolean))];
    if (uniqueRegionItems.length > 0) {
      const regionOrs = [];
      for (const item of uniqueRegionItems) {
        const regionClean = item.toLowerCase();
        const terms = REGION_SYNONYMS[regionClean] || [item];
        for (const term of terms) {
          regionOrs.push({ regions: { some: { name: { contains: term } } } });
          regionOrs.push({ destinationCountry: { contains: term } });
          regionOrs.push({ title: { contains: term } });
          regionOrs.push({ description: { contains: term } });
          regionOrs.push({ hotelName: { contains: term } });
        }
      }
      if (regionOrs.length > 0) {
        andConditions.push({ OR: regionOrs });
      }
    }

    // Açar sözlə axtarış
    if (search && search.trim()) {
      const q = search.trim();
      andConditions.push({
        OR: [
          { title: { contains: q } },
          { id: { contains: q } },
          { description: { contains: q } },
          { destinationCountry: { contains: q } },
          { hotelName: { contains: q } },
          { regions: { some: { name: { contains: q } } } }
        ]
      });
    }

    // Başlanğıc tarixi filtri
    if (startDate) {
      const startObj = new Date(startDate);
      if (!isNaN(startObj.getTime())) {
        andConditions.push({
          startDate: { gte: startObj }
        });
      }
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    let orderBy = { createdAt: 'desc' };
    if (sortBy === 'price_asc') {
      orderBy = { price: 'asc' };
    } else if (sortBy === 'price_desc') {
      orderBy = { price: 'desc' };
    } else if (sortBy === 'newest') {
      orderBy = { createdAt: 'desc' };
    } else if (sortBy === 'popular') {
      orderBy = { viewCount: 'desc' };
    } else if (sortBy === 'rating') {
      orderBy = { company: { rating: 'desc' } };
    } else if (sortBy === 'date_asc' || sortBy === 'soonest') {
      orderBy = { startDate: 'asc' };
    }

    const tours = await prisma.tour.findMany({
      where,
      include: {
        regions: true,
        bookings: {
          where: { status: 'CONFIRMED', deletedAt: null }
        },
        reviews: {
          select: { rating: true }
        },
        company: {
          select: {
            id: true,
            name: true,
            legalName: true,
            logoUrl: true,
            rating: true,
            phoneNumber: true,
            city: true,
            status: true
          }
        }
      },
      orderBy
    });

    let result = tours.map((tour) => {
      const soldSeats = tour.bookings?.reduce((sum, b) => sum + b.seats, 0) || 0;
      const dynamicPrice = this.calculateDynamicPrice(tour, soldSeats);
      return this._formatTourForClient(tour, soldSeats, dynamicPrice);
    });

    // Dinamik qiymətə əsaslanan büdcə filtri (TourCard qiyməti ilə tam uyğun)
    if (minPrice !== undefined && minPrice !== '') {
      const minP = Number(minPrice);
      if (Number.isFinite(minP)) {
        result = result.filter((t) => Number(t.dynamicPrice ?? t.price) >= minP);
      }
    }
    if (maxPrice !== undefined && maxPrice !== '') {
      const maxP = Number(maxPrice);
      if (Number.isFinite(maxP)) {
        result = result.filter((t) => Number(t.dynamicPrice ?? t.price) <= maxP);
      }
    }

    // Müddət filtri (tək duration və ya vergüllə ayrılmış durations)
    const durationInputs = [];
    if (durations && durations !== 'all' && durations !== 'ALL') {
      const list = Array.isArray(durations) ? durations : String(durations).split(',');
      durationInputs.push(...list);
    }
    if (duration && duration !== 'all' && duration !== 'ALL') {
      const list = Array.isArray(duration) ? duration : String(duration).split(',');
      durationInputs.push(...list);
    }
    const uniqueDurations = [...new Set(durationInputs.map((d) => String(d).trim()).filter(Boolean))];
    if (uniqueDurations.length > 0) {
      const matchesDurationToken = (t, token) => {
        if (token === '1' || token === 'day') return t.durationDays === 1;
        if (token === 'weekend') return Boolean(t.isWeekend || t.durationDays <= 2);
        if (token === 'multi') return t.durationDays >= 3;
        if (token === '2-3') return t.durationDays >= 2 && t.durationDays <= 3;
        if (token === '4-7') return t.durationDays >= 4 && t.durationDays <= 7;
        if (token === '7+') return t.durationDays >= 7;
        return true;
      };
      result = result.filter((t) => uniqueDurations.some((token) => matchesDurationToken(t, token)));
    }

    // Reytinq filtri (minRating / rating)
    const rawMinRating = minRating !== undefined && minRating !== '' ? minRating : rating;
    if (rawMinRating !== undefined && rawMinRating !== '' && rawMinRating !== 'all' && rawMinRating !== 'ALL') {
      const minRatingNum = parseFloat(rawMinRating);
      if (Number.isFinite(minRatingNum) && minRatingNum > 0) {
        result = result.filter((t) => {
          const effectiveRating = Math.max(Number(t.rating) || 0, Number(t.company?.rating) || 0);
          return effectiveRating >= minRatingNum;
        });
      }
    }

    // Real pagination (page / limit)
    const hasPagination = (page !== undefined && page !== '') || (limit !== undefined && limit !== '');
    let output;
    if (hasPagination) {
      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
      const total = result.length;
      const totalPages = Math.max(1, Math.ceil(total / limitNum));
      const paginatedData = result.slice((pageNum - 1) * limitNum, pageNum * limitNum);
      const meta = { total, page: pageNum, limit: limitNum, totalPages };
      output = withMeta ? { data: paginatedData, meta } : paginatedData;
    } else {
      output = withMeta ? { data: result, meta: null } : result;
    }

    cacheService.set(cacheKey, output, 300); // 5 dəqiqəlik keş
    return output;
  }

  _formatTourForClient(tour, soldSeats = 0, dynamicPrice = null) {
    const { bookings, reviews, ...tourData } = tour;

    let parsedImages = [];
    try {
      parsedImages = typeof tour.images === 'string' ? JSON.parse(tour.images) : (Array.isArray(tour.images) ? tour.images : []);
    } catch {
      parsedImages = tour.images ? [tour.images] : [];
    }

    let parsedInclusions = [];
    try {
      parsedInclusions = typeof tour.includedServices === 'string' ? JSON.parse(tour.includedServices) : (Array.isArray(tour.includedServices) ? tour.includedServices : []);
    } catch {
      parsedInclusions = [];
    }

    let parsedExclusions = [];
    try {
      parsedExclusions = typeof tour.excludedServices === 'string' ? JSON.parse(tour.excludedServices) : (Array.isArray(tour.excludedServices) ? tour.excludedServices : []);
    } catch {
      parsedExclusions = [];
    }

    let parsedItinerary = [];
    try {
      parsedItinerary = typeof tour.itinerary === 'string' ? JSON.parse(tour.itinerary) : (Array.isArray(tour.itinerary) ? tour.itinerary : []);
    } catch {
      parsedItinerary = [];
    }

    // Xarici turlar üçün destinationCountry və primaryRegion intellektual təyini
    let destCountry = tour.destinationCountry || '';
    if (!destCountry && tour.type === 'FOREIGN') {
      const titleLowerForCountry = (tour.title || '').toLowerCase();
      if (titleLowerForCountry.includes('türkiyə') || titleLowerForCountry.includes('turkey') || titleLowerForCountry.includes('antalya') || titleLowerForCountry.includes('istanbul')) {
        destCountry = 'Türkiyə';
      } else if (titleLowerForCountry.includes('gürcüstan') || titleLowerForCountry.includes('georgia') || titleLowerForCountry.includes('tbilisi') || titleLowerForCountry.includes('batumi')) {
        destCountry = 'Gürcüstan';
      } else if (titleLowerForCountry.includes('dubay') || titleLowerForCountry.includes('dubai') || titleLowerForCountry.includes('bəə') || titleLowerForCountry.includes('uae')) {
        destCountry = 'BƏƏ (Dubay)';
      } else if (titleLowerForCountry.includes('misir') || titleLowerForCountry.includes('egypt') || titleLowerForCountry.includes('şarm')) {
        destCountry = 'Misir';
      } else if (titleLowerForCountry.includes('avropa') || titleLowerForCountry.includes('italy') || titleLowerForCountry.includes('roma') || titleLowerForCountry.includes('paris')) {
        destCountry = 'Avropa';
      } else if (titleLowerForCountry.includes('rusiya') || titleLowerForCountry.includes('moskva')) {
        destCountry = 'Rusiya';
      }
    }

    const primaryRegion = tour.regions?.[0]?.name || destCountry || tour.hotelName || (tour.type === 'FOREIGN' ? 'Beynəlxalq' : 'Qarabağ');
    const busCapacity = tour.busCapacity || tour.maxParticipants || 48;
    const vendorHoldCount = parseVendorHoldSeats(tour.vendorHoldSeats).length;
    const sellableCapacity = tour.busCapacity
      ? Math.max(0, busCapacity - vendorHoldCount)
      : (tour.maxParticipants || 48);
    const availableSeats = Math.max(0, sellableCapacity - soldSeats);
    const numericPrice = parseFloat(tour.price) || 0;

    // Qarabağ və Zəfər marşrutları intellektual yoxlaması
    const KARABAKH_KEYWORDS = [
      'şuşa', 'shusha', 'susa', 'xankəndi', 'khankendi', 'laçın', 'lachin', 
      'ağdam', 'aghdam', 'kəlbəcər', 'kalbajar', 'füzuli', 'fuzuli', 
      'zəngilan', 'zangilan', 'cəbrayıl', 'jabrayil', 'qubadlı', 'gubadly', 
      'xocavənd', 'khojavend', 'xocalı', 'khojaly', 'qarabağ', 'karabakh'
    ];
    const regionNames = (tour.regions || []).map(r => (r.name || '').toLowerCase());
    const titleLower = (tour.title || '').toLowerCase();
    const descLower = (tour.description || '').toLowerCase();
    const isKarabakh = regionNames.some(rn => KARABAKH_KEYWORDS.some(k => rn.includes(k))) ||
                       KARABAKH_KEYWORDS.some(k => titleLower.includes(k) || descLower.includes(k));

    // Turun gün müddəti
    let durationDays = 1;
    if (tour.startDate && tour.endDate) {
      const start = new Date(tour.startDate);
      const end = new Date(tour.endDate);
      const diffDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
      durationDays = Math.max(1, diffDays);
    }

    // Həftəsonu çıxışı olub-olmaması
    let isWeekend = false;
    if (tour.startDate) {
      const d = new Date(tour.startDate);
      const day = d.getDay(); // 0: Bazar, 5: Cümə, 6: Şənbə
      isWeekend = (day === 0 || day === 5 || day === 6);
    }

    const reviewList = Array.isArray(reviews) ? reviews : [];
    const reviewCount = reviewList.length;
    const companyRating = Number(tour.company?.rating) || 0;
    const computedTourRating = reviewCount > 0
      ? parseFloat((reviewList.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviewCount).toFixed(1))
      : companyRating;

    return {
      ...tourData,
      isKarabakh,
      durationDays,
      isWeekend,
      rating: computedTourRating,
      reviewCount,
      guideId: tour.guideId || null,
      guide: tour.guide ? {
        id: tour.guide.id,
        name: tour.guide.name,
        email: tour.guide.email,
        phoneNumber: tour.guide.phoneNumber,
        agencyRole: tour.guide.agencyRole
      } : null,
      driverName: tour.driverName || null,
      driverPhone: tour.driverPhone || null,
      busPlateNumber: tour.busPlateNumber || null,
      departureNotes: tour.departureNotes || null,
      allowInstallments: tour.allowInstallments !== false,
      maxInstallmentMonths: tour.maxInstallmentMonths || 12,
      allowDeposit: tour.allowDeposit !== false,
      depositPercentage: tour.depositPercentage !== undefined && tour.depositPercentage !== null ? Number(tour.depositPercentage) : 30.0,
      depositDueDaysBefore: tour.depositDueDaysBefore || 5,
      price: numericPrice,
      basePrice: numericPrice,
      busCapacity,
      capacity: sellableCapacity,
      maxParticipants: sellableCapacity,
      vendorHoldCount,
      availableSeats,
      soldSeats,
      dynamicPrice: dynamicPrice || numericPrice,
      meetingPoint: tour.meetingPointAddress || '',
      region: primaryRegion,
      regions: tour.regions ? tour.regions.map(r => r.name) : [],
      destinationCountry: destCountry || tour.destinationCountry || '',
      category: tour.type,
      endDate: tour.endDate || null,
      images: parsedImages,
      inclusions: parsedInclusions,
      exclusions: parsedExclusions,
      itinerary: parsedItinerary,
      status: (tour.status || 'Active').toUpperCase(),
      hotelName: tour.hotelName || '',
      hotelCategory: tour.hotelCategory || '',
      flightIncluded: !!tour.flightIncluded,
      passportVisaRequired: !!tour.passportVisaRequired,
      hasFlight: !!tour.flightIncluded,
      hasVisaSupport: !!tour.passportVisaRequired,
      busType: tour.busCapacity && tour.busCapacity <= 20 ? 'SPRINTER' : tour.busCapacity && tour.busCapacity <= 32 ? 'VIP_30' : 'STANDARD_48',
      transportType: tour.transportType || (tour.flightIncluded ? 'Flight' : 'Bus'),
      company: tour.company
        ? {
            id: tour.company.id,
            name: tour.company.name,
            legalName: tour.company.legalName || tour.company.name,
            logoUrl: tour.company.logoUrl || null,
            rating: companyRating,
            phoneNumber: tour.company.phoneNumber || '',
            city: tour.company.city || 'Bakı',
            isVerified: tour.company.status === 'Active'
          }
        : null,
      companyName: tour.company?.name || ''
    };
  }

  async _enforceTourQuota(companyId) {
    if (!companyId) return;
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      include: { plan: true }
    });

    if (company) {
      const plan = await resolveCompanyPlan(company);
      const { maxTours } = getPlanQuotas(plan);

      if (maxTours !== -1) {
        const activeToursCount = await prisma.tour.count({
          where: { companyId, status: 'Active', deletedAt: null }
        });

        if (activeToursCount >= maxTours) {
          throw ApiError.badRequest(
            `Abunəlik planınızın tur limiti (${maxTours} aktiv tur) dolmuşdur. Yeni tur əlavə etmək üçün planınızı Peşəkar (Pro) və ya Korporativ səviyyəsinə yüksəldin.`
          );
        }
      }
    }
  }

  async getById(id) {
    const existing = await prisma.tour.findFirst({
      where: { id, deletedAt: null },
      select: { id: true }
    });

    if (!existing) {
      throw ApiError.notFound('Tur tapılmadı.');
    }

    const tour = await prisma.tour.update({
      where: { id },
      data: {
        viewCount: { increment: 1 }
      },
      include: {
        regions: true,
        bookings: {
          where: { status: 'CONFIRMED', deletedAt: null }
        },
        reviews: {
          select: { rating: true }
        },
        company: {
          select: {
            id: true,
            name: true,
            legalName: true,
            logoUrl: true,
            rating: true,
            phoneNumber: true,
            city: true,
            status: true
          }
        },
        guide: {
          select: { id: true, name: true, email: true, phoneNumber: true, agencyRole: true }
        }
      }
    });

    const soldSeats = tour.bookings?.reduce((sum, b) => sum + b.seats, 0) || 0;
    const dynamicPrice = this.calculateDynamicPrice(tour, soldSeats);
    return this._formatTourForClient(tour, soldSeats, dynamicPrice);
  }

  async create(data, companyId) {
    // 1. Abunəlik planı üzrə aktiv tur limitinin yoxlanılması (SaaS Quota Guard)
    await this._enforceTourQuota(companyId);

    const id = await generateUniqueId('T', 'tour');

    const tourData = {
      id,
      companyId,
      type: data.type,
      title: data.title,
      description: data.description || '',
      phoneNumber: data.phoneNumber || '',
      email: data.email || '',
      images: JSON.stringify(Array.isArray(data.images) ? data.images : (data.images ? [data.images] : [])),
      minParticipants: parseInt(data.minParticipants || 1, 10),
      maxParticipants: parseInt(data.maxParticipants || data.capacity || 40, 10),
      startDate: new Date(data.startDate),
      endDate: data.endDate ? new Date(data.endDate) : null,
      includedServices: JSON.stringify(data.includedServices || data.inclusions || []),
      excludedServices: JSON.stringify(data.excludedServices || data.exclusions || []),
      itinerary: JSON.stringify(data.itinerary || []),
      status: data.status || 'Active',
      price: parseFloat(data.price !== undefined ? data.price : (data.basePrice || 0)),
      currency: data.currency || 'AZN',
      destinationCountry: data.destinationCountry || (data.type === 'FOREIGN' ? (data.hotelName || null) : null),
      hotelName: data.hotelName || data.destinationCountry || null,
      hotelCategory: data.hotelCategory || null,
      guideId: data.guideId || null,
      driverName: data.driverName || null,
      driverPhone: data.driverPhone || null,
      busPlateNumber: data.busPlateNumber || null,
      departureNotes: data.departureNotes || null,
      allowInstallments: data.allowInstallments !== undefined ? !!data.allowInstallments : true,
      maxInstallmentMonths: data.maxInstallmentMonths ? parseInt(data.maxInstallmentMonths, 10) : 12,
      allowDeposit: data.allowDeposit !== undefined ? !!data.allowDeposit : true,
      depositPercentage: data.depositPercentage !== undefined ? parseFloat(data.depositPercentage) : 30.0,
      depositDueDaysBefore: data.depositDueDaysBefore ? parseInt(data.depositDueDaysBefore, 10) : 5
    };

    if (data.type === 'DOMESTIC') {
      tourData.transportType = data.transportType || data.busType || 'BUS';
      tourData.busCapacity = data.busCapacity ? parseInt(data.busCapacity, 10) : (data.capacity ? parseInt(data.capacity, 10) : null);
      tourData.meetingPointAddress = data.meetingPointAddress || data.meetingPoint || 'Gənclik m/s';
      tourData.meetingPointLat = data.meetingPointLat ? parseFloat(data.meetingPointLat) : null;
      tourData.meetingPointLng = data.meetingPointLng ? parseFloat(data.meetingPointLng) : null;
    } else if (data.type === 'FOREIGN') {
      tourData.flightIncluded = !!(data.flightIncluded ?? data.hasFlight);
      tourData.passportVisaRequired = !!(data.passportVisaRequired ?? data.hasVisaSupport);
      tourData.hotelName = data.hotelName || data.destinationCountry || 'Standart Otel';
      tourData.hotelCategory = data.hotelCategory || '4*';
      tourData.meetingPointAddress = data.meetingPointAddress || data.meetingPoint || 'Heydər Əliyev Beynəlxalq Hava Limanı';
    }

    await prisma.tour.create({
      data: tourData
    });

    const regionList = Array.isArray(data.regions) ? data.regions : (data.region ? [data.region] : []);
    if (data.type === 'DOMESTIC' && regionList.length > 0) {
      await prisma.tourRegion.createMany({
        data: regionList.map((regionName) => ({
          tourId: id,
          name: regionName
        }))
      });
    }

    cacheService.clear();
    return this.getById(id);
  }

  async update(id, data, companyId = null) {
    const tour = await prisma.tour.findUnique({ where: { id } });
    if (!tour) return null;
    if (companyId && tour.companyId !== companyId) return null;

    const priceVal = data.price !== undefined ? data.price : data.basePrice;
    const maxPartVal = data.maxParticipants !== undefined ? data.maxParticipants : data.capacity;
    const meetingPointVal = data.meetingPointAddress !== undefined ? data.meetingPointAddress : data.meetingPoint;
    const flightVal = data.flightIncluded !== undefined ? data.flightIncluded : data.hasFlight;
    const visaVal = data.passportVisaRequired !== undefined ? data.passportVisaRequired : data.hasVisaSupport;

    const tourData = {
      title: data.title,
      description: data.description,
      phoneNumber: data.phoneNumber,
      email: data.email,
      images: data.images ? JSON.stringify(Array.isArray(data.images) ? data.images : [data.images]) : undefined,
      minParticipants: data.minParticipants ? parseInt(data.minParticipants, 10) : undefined,
      maxParticipants: maxPartVal ? parseInt(maxPartVal, 10) : undefined,
      startDate: data.startDate ? new Date(data.startDate) : undefined,
      endDate: data.endDate !== undefined ? (data.endDate ? new Date(data.endDate) : null) : undefined,
      includedServices: data.includedServices ? JSON.stringify(data.includedServices) : (data.inclusions ? JSON.stringify(data.inclusions) : undefined),
      excludedServices: data.excludedServices ? JSON.stringify(data.excludedServices) : (data.exclusions ? JSON.stringify(data.exclusions) : undefined),
      itinerary: data.itinerary ? JSON.stringify(data.itinerary) : undefined,
      status: data.status,
      price: priceVal !== undefined ? parseFloat(priceVal) : undefined,
      currency: data.currency,
      destinationCountry: data.destinationCountry !== undefined ? data.destinationCountry : undefined,
      hotelName: data.hotelName !== undefined ? data.hotelName : (data.destinationCountry || undefined),
      hotelCategory: data.hotelCategory !== undefined ? data.hotelCategory : undefined,
      guideId: data.guideId !== undefined ? (data.guideId || null) : undefined,
      driverName: data.driverName !== undefined ? data.driverName : undefined,
      driverPhone: data.driverPhone !== undefined ? data.driverPhone : undefined,
      busPlateNumber: data.busPlateNumber !== undefined ? data.busPlateNumber : undefined,
      departureNotes: data.departureNotes !== undefined ? data.departureNotes : undefined,
      allowInstallments: data.allowInstallments !== undefined ? !!data.allowInstallments : undefined,
      maxInstallmentMonths: data.maxInstallmentMonths !== undefined ? parseInt(data.maxInstallmentMonths, 10) : undefined,
      allowDeposit: data.allowDeposit !== undefined ? !!data.allowDeposit : undefined,
      depositPercentage: data.depositPercentage !== undefined ? parseFloat(data.depositPercentage) : undefined,
      depositDueDaysBefore: data.depositDueDaysBefore !== undefined ? parseInt(data.depositDueDaysBefore, 10) : undefined
    };

    if (tour.type === 'DOMESTIC') {
      tourData.transportType = data.transportType || data.busType || undefined;
      const rawBusCap = data.busCapacity !== undefined && data.busCapacity !== ''
        ? parseInt(data.busCapacity, 10)
        : (data.capacity !== undefined && data.capacity !== '' ? parseInt(data.capacity, 10) : undefined);
      tourData.busCapacity = Number.isInteger(rawBusCap) && rawBusCap > 0 ? rawBusCap : undefined;
      tourData.meetingPointAddress = meetingPointVal;
      tourData.meetingPointLat = data.meetingPointLat ? parseFloat(data.meetingPointLat) : undefined;
      tourData.meetingPointLng = data.meetingPointLng ? parseFloat(data.meetingPointLng) : undefined;
    } else if (tour.type === 'FOREIGN') {
      tourData.flightIncluded = flightVal !== undefined ? !!flightVal : undefined;
      tourData.passportVisaRequired = visaVal !== undefined ? !!visaVal : undefined;
      tourData.meetingPointAddress = meetingPointVal || 'Heydər Əliyev Beynəlxalq Hava Limanı';
    }

    const newBusCap = tourData.busCapacity ?? tour.busCapacity;
    const existingHolds = parseVendorHoldSeats(tour.vendorHoldSeats);
    const keptHolds = newBusCap
      ? existingHolds.filter((h) => h.seatNumber <= newBusCap)
      : existingHolds;

    if (newBusCap && newBusCap !== tour.busCapacity && keptHolds.length !== existingHolds.length) {
      tourData.vendorHoldSeats = keptHolds.length > 0 ? JSON.stringify(keptHolds) : null;
    }

    if (newBusCap) {
      tourData.maxParticipants = Math.max(0, newBusCap - keptHolds.length);
    }

    await prisma.tour.update({
      where: { id },
      data: tourData
    });

    const regionList = Array.isArray(data.regions) ? data.regions : (data.region ? [data.region] : null);
    if (tour.type === 'DOMESTIC' && regionList) {
      await prisma.tourRegion.deleteMany({ where: { tourId: id } });
      if (regionList.length > 0) {
        await prisma.tourRegion.createMany({
          data: regionList.map((regionName) => ({
            tourId: id,
            name: regionName
          }))
        });
      }
    }

    cacheService.clear();
    return this.getById(id);
  }

  async toggleStatus(id, newStatus = null, companyId = null) {
    const tour = await prisma.tour.findUnique({
      where: { id },
      include: {
        regions: true,
        bookings: { where: { status: 'CONFIRMED' } },
        company: true
      }
    });
    if (!tour) throw ApiError.notFound('Tur tapılmadı.');
    if (companyId && tour.companyId !== companyId) {
      throw ApiError.forbidden('Bu turun statusunu dəyişmək üçün icazəniz yoxdur.');
    }

    let targetStatus = newStatus;
    if (!targetStatus) {
      targetStatus = tour.status?.toLowerCase() === 'active' ? 'Deactive' : 'Active';
    } else {
      targetStatus = targetStatus.toLowerCase() === 'active' ? 'Active' : 'Deactive';
    }

    const updated = await prisma.tour.update({
      where: { id },
      data: { status: targetStatus },
      include: {
        regions: true,
        bookings: { where: { status: 'CONFIRMED' } },
        company: true
      }
    });

    cacheService.clear();
    const soldSeats = updated.bookings?.reduce((sum, b) => sum + b.seats, 0) || 0;
    const dynamicPrice = this.calculateDynamicPrice(updated, soldSeats);
    return this._formatTourForClient(updated, soldSeats, dynamicPrice);
  }

  async delete(id, companyId = null) {
    const tour = await prisma.tour.findUnique({
      where: { id },
      include: {
        bookings: { where: { status: 'CONFIRMED' } }
      }
    });
    if (!tour) return false;
    if (companyId && tour.companyId !== companyId) return false;

    if (tour.bookings && tour.bookings.length > 0) {
      throw ApiError.badRequest('Bu tur üzrə təsdiqlənmiş sərnişin rezervasiyaları mövcuddur! Turu tam silmək əvəzinə statusunu "Deaktiv" edin.');
    }

    cacheService.clear();
    await prisma.tour.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        status: 'Deactive'
      }
    });
    return true;
  }

  async cloneTour(id, newStartDate, newEndDate = null, newTitle = null, companyId = null) {
    const tour = await prisma.tour.findFirst({
      where: { id, deletedAt: null },
      include: { regions: true }
    });
    if (!tour) throw ApiError.notFound('Klonlanacaq tur tapılmadı.');
    if (companyId && tour.companyId !== companyId) {
      throw ApiError.forbidden('Bu turu klonlamaq üçün icazəniz yoxdur.');
    }

    // SaaS Quota Guard: klonlama zamanı da aktiv tur limiti yoxlanılır
    await this._enforceTourQuota(tour.companyId);

    const newId = await generateUniqueId('T', 'tour');
    const startDate = newStartDate ? new Date(newStartDate) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    let endDate = null;
    if (newEndDate) {
      endDate = new Date(newEndDate);
    } else if (tour.endDate && tour.startDate) {
      const durationMs = new Date(tour.endDate).getTime() - new Date(tour.startDate).getTime();
      endDate = new Date(startDate.getTime() + durationMs);
    }

    const clonedTitle = newTitle || `${tour.title} (Nüsxə)`;

    await prisma.tour.create({
      data: {
        id: newId,
        companyId: tour.companyId,
        type: tour.type,
        title: clonedTitle,
        description: tour.description,
        phoneNumber: tour.phoneNumber || '',
        email: tour.email || '',
        images: tour.images,
        minParticipants: tour.minParticipants || 1,
        maxParticipants: tour.busCapacity || tour.maxParticipants || 48,
        startDate,
        endDate,
        includedServices: tour.includedServices,
        excludedServices: tour.excludedServices,
        itinerary: tour.itinerary,
        status: 'Active',
        transportType: tour.transportType,
        busCapacity: tour.busCapacity,
        vendorHoldSeats: null,
        meetingPointAddress: tour.meetingPointAddress,
        meetingPointLat: tour.meetingPointLat,
        meetingPointLng: tour.meetingPointLng,
        destinationCountry: tour.destinationCountry,
        hotelName: tour.hotelName,
        hotelCategory: tour.hotelCategory,
        currency: tour.currency || 'AZN',
        price: tour.price,
        flightIncluded: tour.flightIncluded,
        passportVisaRequired: tour.passportVisaRequired,
        allowInstallments: tour.allowInstallments,
        maxInstallmentMonths: tour.maxInstallmentMonths,
        allowDeposit: tour.allowDeposit,
        depositPercentage: tour.depositPercentage,
        depositDueDaysBefore: tour.depositDueDaysBefore,
        dynamicPricingActive: tour.dynamicPricingActive,
        surgeThreshold: tour.surgeThreshold,
        surgePercent: tour.surgePercent,
        lastMinuteHours: tour.lastMinuteHours,
        lastMinuteDiscount: tour.lastMinuteDiscount,
        lastMinuteMinOccupancy: tour.lastMinuteMinOccupancy,
        earlyBirdDays: tour.earlyBirdDays,
        earlyBirdDiscount: tour.earlyBirdDiscount
      }
    });

    if (tour.regions && tour.regions.length > 0) {
      await prisma.tourRegion.createMany({
        data: tour.regions.map((r) => ({
          tourId: newId,
          name: r.name
        }))
      });
    }

    cacheService.clear();
    return this.getById(newId);
  }

  async bulkToggleStatus(tourIds, targetStatus, companyId = null) {
    if (!Array.isArray(tourIds) || tourIds.length === 0) {
      throw ApiError.badRequest('Ən azı bir tur seçilməlidir.');
    }

    const normalizedStatus = targetStatus?.toLowerCase() === 'active' 
      ? 'Active' 
      : (targetStatus?.toLowerCase() === 'archived' ? 'Archived' : 'Deactive');

    const where = {
      id: { in: tourIds },
      deletedAt: null
    };
    if (companyId) {
      where.companyId = companyId;
    }

    const updateResult = await prisma.tour.updateMany({
      where,
      data: { status: normalizedStatus }
    });

    cacheService.clear();
    return {
      count: updateResult.count,
      status: normalizedStatus
    };
  }

  // --- WAITING LIST (Gözləmə Siyahısı) MƏNTİQİ ---
  async joinWaitingList(tourId, userId) {
    const tour = await prisma.tour.findUnique({
      where: { id: tourId },
      include: { bookings: { where: { status: 'CONFIRMED' } } }
    });

    if (!tour) throw ApiError.notFound('Tur tapılmadı.');

    const soldSeats = tour.bookings.reduce((sum, b) => sum + b.seats, 0);
    if (soldSeats < tour.maxParticipants) {
      throw ApiError.badRequest('Bu turda hələ də boş yerlər var. Gözləmə siyahısına yazılmağa ehtiyac yoxdur.');
    }

    const alreadyJoined = await prisma.waitingList.findFirst({
      where: { tourId, userId }
    });

    if (alreadyJoined) {
      throw ApiError.badRequest('Siz artıq bu turun gözləmə siyahısındasınız.');
    }

    const id = await generateUniqueId('W', 'waitingList');
    return prisma.waitingList.create({
      data: {
        id,
        tourId,
        userId
      },
      include: {
        user: {
          select: { id: true, name: true, email: true }
        }
      }
    });
  }

  async getWaitingList(tourId, companyId = null) {
    const tour = await prisma.tour.findUnique({ where: { id: tourId } });
    if (!tour) throw ApiError.notFound('Tur tapılmadı.');
    if (companyId && tour.companyId !== companyId) {
      throw ApiError.forbidden('Bu turun gözləmə siyahısına baxmaq üçün icazəniz yoxdur.');
    }

    return prisma.waitingList.findMany({
      where: { tourId },
      include: { user: { select: { name: true, email: true } } },
      orderBy: { createdAt: 'asc' }
    });
  }

  async leaveWaitingList(tourId, userId) {
    const record = await prisma.waitingList.findFirst({
      where: { tourId, userId }
    });

    if (!record) {
      throw ApiError.notFound('Gözləmə siyahısında belə bir qeyd tapılmadı.');
    }

    await prisma.waitingList.delete({
      where: { id: record.id }
    });

    return { success: true };
  }

  // Vendor Satış Performansı
  async getPerformanceStats(companyId) {
    const tours = await prisma.tour.findMany({
      where: { companyId },
      include: {
        bookings: {
          where: { status: 'CONFIRMED' }
        }
      }
    });

    return tours.map((tour) => {
      const soldSeats = tour.bookings.reduce((sum, b) => sum + b.seats, 0);
      const remainingSeats = tour.maxParticipants - soldSeats;
      const occupancyRate = tour.maxParticipants > 0 ? (soldSeats / tour.maxParticipants) * 100 : 0;
      const totalEarnings = Math.round(
        tour.bookings.reduce((sum, b) => sum + Number(b.paidAmount || 0), 0) * 100
      ) / 100;

      return {
        tourId: tour.id,
        title: tour.title,
        price: Number(tour.price),
        totalEarnings,
        soldSeats,
        remainingSeats,
        occupancyRate: `${occupancyRate.toFixed(2)}%`,
        viewCount: tour.viewCount,
        favoriteCount: tour.favoriteCount,
        passengers: tour.bookings.map((b) => ({
          bookingId: b.id,
          passengerName: `${b.passengerName} ${b.passengerSurname}`,
          seats: b.seats,
          contactNumber: b.contactNumber,
          contactEmail: b.contactEmail,
          paymentStatus: b.paymentStatus
        }))
      };
    });
  }

  async exportToursToExcel(filters = {}, companyId = null) {
    const exportFilters = { ...filters };
    delete exportFilters.page;
    delete exportFilters.limit;
    const tours = await this.getAll(exportFilters, companyId, { reqUser: { role: companyId ? 'Vendor' : 'SuperAdmin' } });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'TourSales Vendor Portal';
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet('Turlar');

    // Sütunların tərifi və eni
    worksheet.columns = [
      { key: 'id', width: 14 },
      { key: 'title', width: 34 },
      { key: 'type', width: 16 },
      { key: 'region', width: 22 },
      { key: 'price', width: 16 },
      { key: 'startDate', width: 16 },
      { key: 'endDate', width: 16 },
      { key: 'capacity', width: 14 },
      { key: 'soldSeats', width: 14 },
      { key: 'occupancy', width: 16 },
      { key: 'status', width: 16 }
    ];

    // 1. Üst Banner / Başlıq
    worksheet.mergeCells('A1:K1');
    const titleCell = worksheet.getCell('A1');
    titleCell.value = 'TOURSALES — ŞİRKƏT TURLARI HESABATI';
    titleCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFF' } };
    titleCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: '1E3A8A' } // Tünd göy
    };
    titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
    worksheet.getRow(1).height = 36;

    // 2. Metadata Sətri (Tarix və tur sayı)
    worksheet.mergeCells('A2:K2');
    const metaCell = worksheet.getCell('A2');
    metaCell.value = `Çıxarış tarixi: ${new Date().toLocaleDateString('az-AZ', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}  |  Cəmi Tur: ${tours.length} ədəd`;
    metaCell.font = { name: 'Arial', size: 9, italic: true, color: { argb: '64748B' } };
    metaCell.alignment = { vertical: 'middle', horizontal: 'center' };
    worksheet.getRow(2).height = 20;

    // 3. Cədvəl Başlıq Sətri (Row 3)
    const headerRow = worksheet.getRow(3);
    headerRow.values = [
      'Tur ID',
      'Turun Adı',
      'Növü',
      'İstiqamət / Region',
      'Qiymət (AZN)',
      'Çıxış Tarixi',
      'Dönüş Tarixi',
      'Maks. Yer',
      'Satılmış Yer',
      'Doluluq Faizi',
      'Satış Statusu'
    ];
    headerRow.height = 26;
    headerRow.eachCell((cell) => {
      cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFF' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: '2563EB' } // Mavi
      };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'CBD5E1' } },
        bottom: { style: 'medium', color: { argb: '1E3A8A' } }
      };
    });

    // 4. Məlumat Sətirləri
    tours.forEach((t, idx) => {
      const rowIdx = idx + 4;
      const row = worksheet.getRow(rowIdx);

      const cap = t.capacity || t.maxParticipants || 48;
      const sold = t.soldSeats || 0;
      const occPercent = cap > 0 ? Math.round((sold / cap) * 100) : 0;

      let startFormatted = '-';
      if (t.startDate) {
        try {
          const d = new Date(t.startDate);
          startFormatted = !isNaN(d.getTime()) ? d.toISOString().split('T')[0] : String(t.startDate);
        } catch {
          startFormatted = String(t.startDate);
        }
      }

      let endFormatted = '-';
      if (t.endDate) {
        try {
          const d = new Date(t.endDate);
          endFormatted = !isNaN(d.getTime()) ? d.toISOString().split('T')[0] : String(t.endDate);
        } catch {
          endFormatted = String(t.endDate);
        }
      }

      const statusText = t.status === 'ACTIVE' ? 'Aktiv (Satışda)' : 'Deaktiv';

      row.values = [
        t.id,
        t.title,
        t.type === 'DOMESTIC' ? 'Daxili' : 'Xarici',
        t.destinationCountry ? `${t.destinationCountry} - ${t.region}` : (t.region || '-'),
        `${t.basePrice || t.price || 0} ${t.currency || 'AZN'}`,
        startFormatted,
        endFormatted,
        cap,
        sold,
        `%${occPercent}`,
        statusText
      ];

      row.height = 22;

      // Zebra striping
      const isEven = idx % 2 === 0;
      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        cell.font = { name: 'Arial', size: 10 };
        cell.alignment = { vertical: 'middle', horizontal: [1, 3, 6, 7, 8, 9, 10, 11].includes(colNumber) ? 'center' : 'left' };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: isEven ? 'F8FAFC' : 'FFFFFF' }
        };
        cell.border = {
          bottom: { style: 'thin', color: { argb: 'E2E8F0' } }
        };

        // Status rəngi
        if (colNumber === 11) {
          if (t.status === 'ACTIVE') {
            cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: '166534' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'DCFCE7' } };
          } else {
            cell.font = { name: 'Arial', size: 10, color: { argb: '64748B' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'F1F5F9' } };
          }
        }
      });
    });

    const buffer = await workbook.xlsx.writeBuffer();
    return buffer;
  }

  // Real database-driven trending destinations with live tour counts
  async getTrendingDestinations() {
    const cacheKey = 'tours_trending_destinations';
    const cached = cacheService.get(cacheKey);
    if (cached) return cached;

    const activeTours = await prisma.tour.findMany({
      where: {
        status: 'Active',
        deletedAt: null
      },
      select: {
        id: true,
        type: true,
        destinationCountry: true,
        regions: { select: { name: true } },
        images: true
      }
    });

    const regionCounts = {};
    const countryCounts = {};

    activeTours.forEach((tour) => {
      if (tour.type === 'DOMESTIC') {
        if (tour.regions && tour.regions.length > 0) {
          tour.regions.forEach((r) => {
            const name = (r.name || '').trim();
            if (name) regionCounts[name] = (regionCounts[name] || 0) + 1;
          });
        }
      } else if (tour.type === 'FOREIGN' && tour.destinationCountry) {
        const country = (tour.destinationCountry || '').trim();
        if (country) countryCounts[country] = (countryCounts[country] || 0) + 1;
      }
    });

    const curatedDestinations = [
      {
        id: 'dest-istanbul',
        name: 'İstanbul, Türkiyə',
        count: (countryCounts['Türkiyə'] || countryCounts['Turkey']) ? `${countryCounts['Türkiyə'] || countryCounts['Turkey']} Aktiv Tur` : 'Populyar İstiqamət',
        image: 'https://images.unsplash.com/photo-1524231757912-21f4fe3a7200?auto=format&fit=crop&q=80&w=600',
        link: '/tours?type=FOREIGN&q=Istanbul'
      },
      {
        id: 'dest-quba',
        name: 'Quba & Şahdağ',
        count: ((regionCounts['Quba'] || 0) + (regionCounts['Qusar'] || 0)) > 0 ? `${(regionCounts['Quba'] || 0) + (regionCounts['Qusar'] || 0)} Aktiv Tur` : 'Həftəsonu Turları',
        image: 'https://images.unsplash.com/photo-1548777123-e216912df7d8?auto=format&fit=crop&q=80&w=600',
        link: '/tours?type=DOMESTIC&q=Quba'
      },
      {
        id: 'dest-dubai',
        name: 'Dubay, BƏƏ',
        count: (countryCounts['BƏƏ'] || countryCounts['UAE'] || countryCounts['Dubay']) ? `${countryCounts['BƏƏ'] || countryCounts['UAE'] || countryCounts['Dubay']} Aktiv Tur` : 'Lüks İstirahət',
        image: 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?auto=format&fit=crop&q=80&w=600',
        link: '/tours?type=FOREIGN&q=Dubay'
      },
      {
        id: 'dest-qebele',
        name: 'Qəbələ & İsmayıllı',
        count: ((regionCounts['Qəbələ'] || 0) + (regionCounts['İsmayıllı'] || 0)) > 0 ? `${(regionCounts['Qəbələ'] || 0) + (regionCounts['İsmayıllı'] || 0)} Aktiv Tur` : 'Təbiət Qoynunda',
        image: 'https://images.unsplash.com/photo-1596422846543-75c6fc197f07?auto=format&fit=crop&q=80&w=600',
        link: '/tours?type=DOMESTIC&q=Qebele'
      }
    ];

    cacheService.set(cacheKey, curatedDestinations, 300);
    return curatedDestinations;
  }
}

export const toursService = new ToursService();
export default toursService;
