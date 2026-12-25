import crypto from 'crypto';
import ExcelJS from 'exceljs';
import prisma from '../../config/db.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import { generateExcel } from '../../utils/excel-generator.js';
import ApiError from '../../core/api.error.js';
import cacheService from '../../utils/cache.js';
import { resolveCompanyPlan, getPlanQuotas } from '../subscriptions/plan.helper.js';
import {
  parseVendorHoldSeats,
  normalizeVendorHoldSeats,
  resolveTourCapacity,
  computeOccupiedSeatsCount
} from './seat.service.js';
import {
  parseStrictIsoOrDate,
  normalizeDepartureDatesInput,
  normalizeFlightDetailsInput,
  normalizeHotelOptionsInput,
  normalizeIntercityTransfersInput
} from './tours.validation.js';
import {
  normalizeAdditionalCountriesList,
  shiftFlightDetailsByDays,
  shiftTransfersByDays
} from '../../config/foreignCountries.js';
import {
  OCCUPYING_BOOKING_STATUSES,
  resolveVehicleSpec,
  formatVehicleDisplayName,
  getVehicleFilterCondition
} from '../../config/vehicles.js';
import {
  AZ_REGIONS_CATALOG,
  findAzRegion,
  resolveRegionStops,
  getAllRegionSynonymsMap
} from '../../config/azRegions.js';
import {
  parseTourPackages,
  normalizePackagesForWrite,
  applyDynamicRatioToPackages,
  parsePackageInclusions
} from './package.helpers.js';

const KARABAKH_CATALOG = AZ_REGIONS_CATALOG.filter((r) => r.isKarabakh);
const KARABAKH_CATALOG_TERMS = Array.from(
  new Set([
    'Qarabağ',
    'Karabakh',
    'Qarabag',
    ...KARABAKH_CATALOG.flatMap((r) => [r.code, r.nameAz])
  ])
);
const KARABAKH_KEYWORDS = Array.from(
  new Set([
    'qarabağ',
    'karabakh',
    'qarabag',
    ...KARABAKH_CATALOG.flatMap((r) => [
      r.code.toLowerCase(),
      r.nameAz.toLowerCase(),
      ...r.aliases.map((a) => a.toLowerCase())
    ])
  ])
);

const FOREIGN_REGION_SYNONYMS = {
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

const REGION_SYNONYMS = (() => {
  const azMap = getAllRegionSynonymsMap();
  const merged = {
    ...azMap,
    ...FOREIGN_REGION_SYNONYMS
  };
  for (const key of ['karabakh', 'qarabağ', 'qarabag']) {
    merged[key] = Array.from(new Set([...(merged[key] || []), ...KARABAKH_CATALOG_TERMS]));
  }
  return merged;
})();

function resolveOptionalCoordinate(primaryVal, aliasVal) {
  const hasPrimary = primaryVal !== undefined;
  const hasAlias = aliasVal !== undefined;
  if (!hasPrimary && !hasAlias) return undefined;
  const raw = hasPrimary ? primaryVal : aliasVal;
  if (raw === null || (typeof raw === 'string' && raw.trim() === '')) {
    return null;
  }
  if (typeof raw === 'boolean' || typeof raw === 'object') {
    return null;
  }
  const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
  return Number.isFinite(num) ? num : null;
}

function serializeItineraryForDb(raw) {
  if (raw === undefined) return undefined;
  if (raw === null) return JSON.stringify([]);
  if (Array.isArray(raw)) return JSON.stringify(raw);
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return JSON.stringify([]);
    try {
      let parsed = JSON.parse(trimmed);
      if (typeof parsed === 'string') {
        parsed = JSON.parse(parsed);
      }
      return Array.isArray(parsed) ? JSON.stringify(parsed) : JSON.stringify([]);
    } catch {
      return JSON.stringify([]);
    }
  }
  return JSON.stringify([]);
}

export function parseAdditionalCountries(raw, primaryCountry = '') {
  try {
    return normalizeAdditionalCountriesList(raw, primaryCountry);
  } catch {
    return [];
  }
}

export function parseFlightDetails(raw) {
  try {
    return normalizeFlightDetailsInput(raw, { strict: false, defaultFlightIncluded: false });
  } catch {
    return null;
  }
}

export function parseHotelOptions(raw) {
  try {
    return normalizeHotelOptionsInput(raw, [], { strict: false });
  } catch {
    return [];
  }
}

export function parseIntercityTransfers(raw) {
  try {
    return normalizeIntercityTransfersInput(raw, { strict: false });
  } catch {
    return [];
  }
}

function parseRegionArrayInput(raw) {
  if (raw === undefined || raw === null) return [];
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        list = Array.isArray(parsed) ? parsed : trimmed.split(',');
      } catch {
        list = trimmed.split(',');
      }
    } else {
      list = trimmed.split(',');
    }
  } else {
    return [];
  }

  const seen = new Set();
  const result = [];
  for (const item of list) {
    const str = typeof item === 'string'
      ? item.trim()
      : (item && typeof item === 'object' ? String(item.code || item.name || '').trim() : String(item ?? '').trim());
    if (!str) continue;
    const key = str.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(str);
  }
  return result;
}

function normalizeRegionInputList(regionsVal, regionVal) {
  if (regionsVal !== undefined) {
    const list = parseRegionArrayInput(regionsVal);
    if (list.length === 0 && regionVal) {
      return parseRegionArrayInput(regionVal);
    }
    return list;
  }
  if (regionVal !== undefined && regionVal !== null && String(regionVal).trim() !== '') {
    return parseRegionArrayInput(regionVal);
  }
  return null;
}

function generateSeriesId() {
  return `SER-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

async function generateUniqueTxId(prefix, modelName, tx = prisma, usedSet = new Set()) {
  const client = tx && tx[modelName] ? tx : prisma;
  for (let i = 0; i < 20; i++) {
    const candidate = `${prefix}-${crypto.randomInt(100000, 999999)}`;
    if (usedSet.has(candidate)) continue;
    const exists = await client[modelName].findUnique({
      where: { id: candidate },
      select: { id: true }
    });
    if (!exists) {
      usedSet.add(candidate);
      return candidate;
    }
  }
  const fallback = `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  usedSet.add(fallback);
  return fallback;
}

function parseOptionalDurationDays(rawDuration) {
  if (rawDuration === undefined || rawDuration === null || String(rawDuration).trim() === '') {
    return null;
  }
  const num = Number(String(rawDuration).trim());
  if (!Number.isFinite(num) || num < 1 || num > 60) {
    throw ApiError.badRequest('Tur müddəti (durationDays) 1 ilə 60 gün arasında olmalıdır.');
  }
  return Math.round(num);
}

function computeEndDateFromDuration(startDate, durationDays) {
  const hoursOffset = (durationDays - 1) * 24 + 12;
  return new Date(startDate.getTime() + hoursOffset * 60 * 60 * 1000);
}

function deduplicateDateEntries(rawEntries, { defaultDurationMs = null, durationDays = null } = {}) {
  const seenKeys = new Set();
  const resolved = [];

  for (let idx = 0; idx < rawEntries.length; idx++) {
    const item = rawEntries[idx];
    const rawStart = typeof item === 'string'
      ? item
      : (item && typeof item === 'object' && !Array.isArray(item) ? item.startDate : null);

    if (rawStart === undefined || rawStart === null || String(rawStart).trim() === '') {
      throw ApiError.badRequest(`${idx + 1}-ci çıxış tarixi üçün startDate daxil edilməlidir.`);
    }

    const startStr = String(rawStart).trim();
    const startDate = parseStrictIsoOrDate(startStr, `${idx + 1}-ci başlama tarixi`);
    const dateKey = /^\d{4}-\d{2}-\d{2}/.test(startStr)
      ? startStr.slice(0, 10)
      : startDate.toISOString().slice(0, 10);

    if (seenKeys.has(dateKey)) {
      continue;
    }
    seenKeys.add(dateKey);

    const rawEnd = item && typeof item === 'object' && !Array.isArray(item) ? item.endDate : undefined;
    let endDate = null;
    if (rawEnd !== undefined && rawEnd !== null && String(rawEnd).trim() !== '') {
      endDate = parseStrictIsoOrDate(String(rawEnd).trim(), `${idx + 1}-ci bitmə tarixi`);
      if (endDate.getTime() < startDate.getTime()) {
        throw ApiError.badRequest(`${idx + 1}-ci çıxış üçün bitmə tarixi başlama tarixindən əvvəl ola bilməz.`);
      }
    } else if (durationDays !== null) {
      endDate = computeEndDateFromDuration(startDate, durationDays);
    } else if (defaultDurationMs !== null && defaultDurationMs >= 0) {
      endDate = new Date(startDate.getTime() + defaultDurationMs);
    }

    resolved.push({ dateKey, startDate, endDate });
  }

  return resolved;
}

const TOUR_CLIENT_INCLUDE = {
  regions: { orderBy: { sortOrder: 'asc' } },
  bookings: {
    where: { status: { in: OCCUPYING_BOOKING_STATUSES }, deletedAt: null },
    select: { seats: true, busSeatNumber: true }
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
    const { sellableCapacity } = resolveTourCapacity(tour);
    const occupancyPercent = sellableCapacity > 0 ? (soldSeats / sellableCapacity) * 100 : 0;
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

    const effectiveGuideId =
      companyId && reqUser?.role === 'Vendor' && String(reqUser.agencyRole || '').trim().toUpperCase() === 'GUIDE'
        ? reqUser.id
        : filters.guideId;

    const cacheKey = `tours_all_${JSON.stringify(filters)}_${companyId || 'all'}_${effectiveGuideId || 'all_guides'}_${isPrivileged ? 'priv' : 'pub'}_${withMeta ? 'meta' : 'arr'}`;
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
      guideId,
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
    const finalGuideId = effectiveGuideId || guideId;
    if (finalGuideId) {
      where.guideId = finalGuideId;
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
      andConditions.push({
        type: 'DOMESTIC',
        OR: [
          { regions: { some: { name: { in: KARABAKH_CATALOG_TERMS } } } },
          ...KARABAKH_CATALOG_TERMS.map((term) => ({ title: { contains: term, mode: 'insensitive' } }))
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
      const transportOrs = uniqueTransports
        .map((tType) => getVehicleFilterCondition(tType))
        .filter(Boolean);
      if (transportOrs.length > 0) {
        andConditions.push({ OR: transportOrs });
      }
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
          { hotelName: { contains: '4*', mode: 'insensitive' } },
          { hotelName: { contains: '5*', mode: 'insensitive' } },
          { hotelName: { contains: 'Plaza', mode: 'insensitive' } },
          { hotelName: { contains: 'Resort', mode: 'insensitive' } },
          { hotelName: { contains: 'Hotel', mode: 'insensitive' } },
          { hotelOptions: { contains: '4*', mode: 'insensitive' } },
          { hotelOptions: { contains: '5*', mode: 'insensitive' } },
          { hotelOptions: { contains: 'Resort', mode: 'insensitive' } }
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
          catOrs.push({ hotelCategory: { contains: digitMatch[0], mode: 'insensitive' } });
          catOrs.push({ hotelCategory: `${digitMatch[0]}*` });
          catOrs.push({ hotelOptions: { contains: `${digitMatch[0]}*`, mode: 'insensitive' } });
          catOrs.push({ hotelOptions: { contains: cat, mode: 'insensitive' } });
        } else {
          catOrs.push({ hotelCategory: { contains: cat, mode: 'insensitive' } });
          catOrs.push({ hotelOptions: { contains: cat, mode: 'insensitive' } });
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
        const matchedCatalog = !REGION_SYNONYMS[regionClean] ? findAzRegion(item) : null;
        const terms =
          REGION_SYNONYMS[regionClean] ||
          (matchedCatalog ? REGION_SYNONYMS[matchedCatalog.code.toLowerCase()] : null) ||
          [item];
        for (const term of terms) {
          regionOrs.push({ regions: { some: { name: { contains: term, mode: 'insensitive' } } } });
          regionOrs.push({ destinationCountry: { contains: term, mode: 'insensitive' } });
          regionOrs.push({ additionalCountries: { contains: term, mode: 'insensitive' } });
          regionOrs.push({ title: { contains: term, mode: 'insensitive' } });
          regionOrs.push({ description: { contains: term, mode: 'insensitive' } });
          regionOrs.push({ hotelName: { contains: term, mode: 'insensitive' } });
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
          { title: { contains: q, mode: 'insensitive' } },
          { id: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
          { destinationCountry: { contains: q, mode: 'insensitive' } },
          { additionalCountries: { contains: q, mode: 'insensitive' } },
          { hotelName: { contains: q, mode: 'insensitive' } },
          { regions: { some: { name: { contains: q, mode: 'insensitive' } } } }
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
        regions: { orderBy: { sortOrder: 'asc' } },
        bookings: {
          where: { status: { in: OCCUPYING_BOOKING_STATUSES }, deletedAt: null },
          select: { seats: true, busSeatNumber: true }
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
      const soldSeats = computeOccupiedSeatsCount(tour.bookings);
      const dynamicPrice = this.calculateDynamicPrice(tour, soldSeats);
      return this._formatTourForClient(tour, soldSeats, dynamicPrice);
    });

    // Dinamik qiymətə əsaslanan büdcə filtri (TourCard qiyməti ilə tam uyğun)
    const hasMinPrice = minPrice !== undefined && minPrice !== '';
    const hasMaxPrice = maxPrice !== undefined && maxPrice !== '';
    const minP = hasMinPrice ? Number(minPrice) : null;
    const maxP = hasMaxPrice ? Number(maxPrice) : null;
    const applyMin = minP !== null && Number.isFinite(minP);
    const applyMax = maxP !== null && Number.isFinite(maxP);

    if (applyMin || applyMax) {
      result = result.filter((t) => {
        if (t.pricingMode === 'PACKAGES' && Array.isArray(t.packages) && t.packages.length > 0) {
          return t.packages.some((pkg) => {
            const p = Number(pkg.dynamicPrice ?? pkg.price);
            if (!Number.isFinite(p)) return false;
            if (applyMin && p < minP) return false;
            if (applyMax && p > maxP) return false;
            return true;
          });
        }
        const effective = Number(t.dynamicPrice ?? t.price);
        if (!Number.isFinite(effective)) return false;
        if (applyMin && effective < minP) return false;
        if (applyMax && effective > maxP) return false;
        return true;
      });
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

  _formatTourForClient(tour, soldSeats = 0, dynamicPrice = null, extra = {}) {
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
      let rawItin = typeof tour.itinerary === 'string' ? JSON.parse(tour.itinerary) : tour.itinerary;
      if (typeof rawItin === 'string') {
        rawItin = JSON.parse(rawItin);
      }
      parsedItinerary = Array.isArray(rawItin) ? rawItin : [];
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

    const sortedRegions = [...(tour.regions || [])].sort(
      (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    );
    const routeStops = tour.type === 'DOMESTIC' ? resolveRegionStops(sortedRegions) : [];
    const formattedRegions = routeStops.length > 0
      ? routeStops.map((s) => s.code)
      : sortedRegions.map((r) => r.name).filter(Boolean);
    const primaryRegion = formattedRegions[0] || destCountry || tour.hotelName || (tour.type === 'FOREIGN' ? 'Beynəlxalq' : 'Qarabağ');

    const {
      busCapacity,
      sellableCapacity,
      vendorHoldCount,
      validHolds,
      spec,
      vehicleLabel
    } = resolveTourCapacity(tour);
    const availableSeats = Math.max(0, sellableCapacity - soldSeats);
    const numericPrice = parseFloat(tour.price) || 0;
    const effectivePricingMode = tour.type === 'DOMESTIC' && tour.pricingMode === 'PACKAGES' ? 'PACKAGES' : 'SINGLE';
    const rawPackages = effectivePricingMode === 'PACKAGES' ? parseTourPackages(tour.packages) : [];
    const effectiveDynamicPrice = dynamicPrice !== null && dynamicPrice !== undefined ? Number(dynamicPrice) : numericPrice;
    const {
      packages: formattedPackages,
      minPrice: packageMinPrice,
      maxPrice: packageMaxPrice
    } = applyDynamicRatioToPackages(rawPackages, numericPrice, effectiveDynamicPrice);

    // Qarabağ və Zəfər marşrutları intellektual yoxlaması
    const regionNames = sortedRegions.map((r) => (r.name || '').toLowerCase());
    const titleLower = (tour.title || '').toLowerCase();
    const descLower = (tour.description || '').toLowerCase();
    const isKarabakh = tour.type === 'DOMESTIC' && (
      routeStops.some((stop) => stop.isKarabakh) ||
      regionNames.some((rn) => KARABAKH_KEYWORDS.some((k) => rn.includes(k))) ||
      KARABAKH_KEYWORDS.some((k) => titleLower.includes(k) || descLower.includes(k))
    );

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

    const parsedAdditionalCountries = tour.type === 'FOREIGN'
      ? parseAdditionalCountries(tour.additionalCountries, destCountry || tour.destinationCountry || '')
      : [];
    const parsedFlightDetails = tour.type === 'FOREIGN'
      ? parseFlightDetails(tour.flightDetails)
      : null;
    const parsedHotelOptions = tour.type === 'FOREIGN'
      ? parseHotelOptions(tour.hotelOptions)
      : [];
    const parsedIntercityTransfers = tour.type === 'FOREIGN'
      ? parseIntercityTransfers(tour.intercityTransfers)
      : [];
    const allCountries = (() => {
      if (tour.type !== 'FOREIGN') return [];
      const candidates = [
        destCountry || tour.hotelName || tour.region || '',
        ...parsedAdditionalCountries
      ];
      const seen = new Set();
      const list = [];
      for (const country of candidates) {
        const trimmed = String(country || '').trim();
        if (!trimmed) continue;
        const key = trimmed.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        list.push(trimmed);
      }
      return list;
    })();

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
      pricingMode: effectivePricingMode,
      packages: formattedPackages,
      minPrice: packageMinPrice,
      maxPrice: packageMaxPrice,
      busCapacity,
      capacity: sellableCapacity,
      maxParticipants: sellableCapacity,
      vendorHoldCount,
      vendorHoldSeats: validHolds,
      availableSeats,
      soldSeats,
      dynamicPrice: dynamicPrice || numericPrice,
      meetingPoint: tour.meetingPointAddress || '',
      meetingPointAddress: tour.meetingPointAddress || '',
      meetingPointLat: tour.meetingPointLat !== undefined && tour.meetingPointLat !== null && Number.isFinite(Number(tour.meetingPointLat))
        ? Number(tour.meetingPointLat)
        : null,
      meetingPointLng: tour.meetingPointLng !== undefined && tour.meetingPointLng !== null && Number.isFinite(Number(tour.meetingPointLng))
        ? Number(tour.meetingPointLng)
        : null,
      meetingLat: tour.meetingPointLat !== undefined && tour.meetingPointLat !== null && Number.isFinite(Number(tour.meetingPointLat))
        ? Number(tour.meetingPointLat)
        : null,
      meetingLng: tour.meetingPointLng !== undefined && tour.meetingPointLng !== null && Number.isFinite(Number(tour.meetingPointLng))
        ? Number(tour.meetingPointLng)
        : null,
      region: primaryRegion,
      regions: formattedRegions,
      routeStops,
      destinationCountry: destCountry || tour.destinationCountry || '',
      additionalCountries: parsedAdditionalCountries,
      allCountries,
      category: tour.type,
      endDate: tour.endDate || null,
      images: parsedImages,
      inclusions: parsedInclusions,
      exclusions: parsedExclusions,
      itinerary: parsedItinerary,
      status: (tour.status || 'Active').toUpperCase(),
      hotelName: tour.hotelName || parsedHotelOptions[0]?.hotelName || '',
      hotelCategory: tour.hotelCategory || parsedHotelOptions[0]?.hotelCategory || '',
      hotelOptions: parsedHotelOptions,
      intercityTransfers: parsedIntercityTransfers,
      mealPlan: tour.mealPlan || parsedHotelOptions[0]?.mealPlan || '',
      flightIncluded: !!tour.flightIncluded,
      flightDetails: parsedFlightDetails,
      passportVisaRequired: !!tour.passportVisaRequired,
      hasFlight: !!tour.flightIncluded,
      hasVisaSupport: false,
      busType: spec.code,
      transportType: tour.type === 'FOREIGN' && !tour.transportType ? (tour.flightIncluded ? 'Flight' : 'Bus') : spec.code,
      vehicleLabel,
      seatLayout: spec.seatLayout,
      seriesId: tour.seriesId || null,
      ...(extra?.seriesDepartures !== undefined
        ? { seriesDepartures: extra.seriesDepartures }
        : (tour.seriesDepartures !== undefined ? { seriesDepartures: tour.seriesDepartures } : {})),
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

  async _enforceTourQuota(companyId, additionalCount = 1) {
    if (!companyId) return;
    const countToAdd = Math.max(0, Number(additionalCount) || 0);
    if (countToAdd === 0) return;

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

        if (activeToursCount + countToAdd > maxTours) {
          throw ApiError.badRequest(
            countToAdd > 1
              ? `Abunəlik planınızın aktiv tur limiti (${maxTours} aktiv tur) bu əməliyyat üçün kifayət deyil (Hazırda: ${activeToursCount}, əlavə ediləcək: ${countToAdd}). Planınızı Peşəkar (Pro) və ya Korporativ səviyyəsinə yüksəldin.`
              : `Abunəlik planınızın tur limiti (${maxTours} aktiv tur) dolmuşdur. Yeni tur əlavə etmək üçün planınızı Peşəkar (Pro) və ya Korporativ səviyyəsinə yüksəldin.`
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
      include: TOUR_CLIENT_INCLUDE
    });

    const soldSeats = computeOccupiedSeatsCount(tour.bookings);
    const dynamicPrice = this.calculateDynamicPrice(tour, soldSeats);

    let seriesDepartures;
    if (tour.seriesId) {
      const siblingTours = await prisma.tour.findMany({
        where: {
          seriesId: tour.seriesId,
          deletedAt: null,
          status: 'Active',
          startDate: { gte: new Date() }
        },
        orderBy: { startDate: 'asc' },
        include: {
          bookings: {
            where: { status: { in: OCCUPYING_BOOKING_STATUSES }, deletedAt: null },
            select: { seats: true, busSeatNumber: true }
          }
        }
      });

      seriesDepartures = siblingTours.map((sib) => {
        const sibSold = computeOccupiedSeatsCount(sib.bookings);
        const sibCap = resolveTourCapacity(sib);
        const sibAvailable = Math.max(0, sibCap.sellableCapacity - sibSold);
        const sibPrice = parseFloat(sib.price) || 0;
        const sibDynamicPrice = this.calculateDynamicPrice(
          { ...sib, maxParticipants: sibCap.sellableCapacity },
          sibSold
        );
        return {
          id: sib.id,
          startDate: sib.startDate,
          endDate: sib.endDate || null,
          availableSeats: sibAvailable,
          sellableCapacity: sibCap.sellableCapacity,
          busCapacity: sibCap.busCapacity,
          price: sibPrice,
          dynamicPrice: sibDynamicPrice
        };
      });
    }

    return this._formatTourForClient(tour, soldSeats, dynamicPrice, { seriesDepartures });
  }

  _prepareTourWritePayload(data, companyId) {
    const requestedPricingMode =
      data.type === 'DOMESTIC' && String(data.pricingMode || 'SINGLE').trim().toUpperCase() === 'PACKAGES'
        ? 'PACKAGES'
        : 'SINGLE';

    let normalizedPackages = [];
    let resolvedPrice = parseFloat(data.price !== undefined ? data.price : (data.basePrice || 0));
    const rawTopInclusions = data.includedServices !== undefined ? data.includedServices : data.inclusions;
    let resolvedIncludedServices = parsePackageInclusions(rawTopInclusions);

    if (requestedPricingMode === 'PACKAGES') {
      normalizedPackages = normalizePackagesForWrite(data.packages);
      resolvedPrice = Math.min(...normalizedPackages.map((p) => p.price));

      if (resolvedIncludedServices.length === 0) {
        const seen = new Set();
        const union = [];
        for (const pkg of normalizedPackages) {
          for (const inc of pkg.inclusions) {
            const key = inc.toLowerCase();
            if (!seen.has(key)) {
              seen.add(key);
              union.push(inc);
            }
          }
        }
        resolvedIncludedServices = union;
      }
    }

    const baseTourData = {
      companyId,
      type: data.type,
      title: data.title,
      description: data.description || '',
      phoneNumber: data.phoneNumber || '',
      email: data.email || '',
      images: JSON.stringify(Array.isArray(data.images) ? data.images : (data.images ? [data.images] : [])),
      minParticipants: parseInt(data.minParticipants || 1, 10),
      maxParticipants: parseInt(data.maxParticipants || data.capacity || 40, 10),
      includedServices: JSON.stringify(resolvedIncludedServices),
      excludedServices: JSON.stringify(data.excludedServices || data.exclusions || []),
      itinerary: serializeItineraryForDb(data.itinerary) ?? JSON.stringify([]),
      status: data.status || 'Active',
      price: resolvedPrice,
      pricingMode: requestedPricingMode,
      packages: requestedPricingMode === 'PACKAGES' ? JSON.stringify(normalizedPackages) : null,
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

    const rawMeetingPoint = data.meetingPointAddress !== undefined ? data.meetingPointAddress : data.meetingPoint;
    const normalizedMeetingPoint =
      typeof rawMeetingPoint === 'string'
        ? (rawMeetingPoint.trim() || null)
        : (rawMeetingPoint || null);

    const createMeetingLat = resolveOptionalCoordinate(data.meetingPointLat, data.meetingLat);
    const createMeetingLng = resolveOptionalCoordinate(data.meetingPointLng, data.meetingLng);

    if (data.type === 'DOMESTIC') {
      const hasExplicitCap =
        data.busCapacity !== undefined &&
        data.busCapacity !== null &&
        String(data.busCapacity).trim() !== '';
      const hasLegacyCap =
        data.capacity !== undefined &&
        data.capacity !== null &&
        String(data.capacity).trim() !== '';
      const rawBusCap = hasExplicitCap ? data.busCapacity : (hasLegacyCap ? data.capacity : undefined);
      const explicitCap = rawBusCap !== undefined ? Number(String(rawBusCap).trim()) : null;
      if (explicitCap !== null && (!Number.isInteger(explicitCap) || explicitCap < 1 || explicitCap > 80)) {
        throw ApiError.badRequest('Avtobus tutumu (busCapacity) 1 ilə 80 arasında tam ədəd olmalıdır.');
      }

      const spec = resolveVehicleSpec(data.transportType || data.busType, explicitCap);
      const resolvedBusCap = explicitCap ?? spec.defaultCapacity;
      const nowIso = new Date().toISOString();
      const validHolds = data.vendorHoldSeats !== undefined
        ? normalizeVendorHoldSeats(data.vendorHoldSeats, {
            maxCapacity: resolvedBusCap,
            userId: companyId || 'vendor',
            lockedAt: nowIso,
            strict: true
          })
        : [];
      const sellableCapacity = resolvedBusCap - validHolds.length;
      if (sellableCapacity <= 0) {
        throw ApiError.badRequest('Satışa çıxarıla bilən oturacaq sayı ən azı 1 olmalıdır.');
      }

      baseTourData.transportType = spec.code;
      baseTourData.busCapacity = resolvedBusCap;
      baseTourData.vendorHoldSeats = validHolds.length > 0 ? JSON.stringify(validHolds) : null;
      baseTourData.maxParticipants = Math.max(1, sellableCapacity);
      baseTourData.meetingPointAddress = normalizedMeetingPoint;
      baseTourData.meetingPointLat = createMeetingLat !== undefined ? createMeetingLat : null;
      baseTourData.meetingPointLng = createMeetingLng !== undefined ? createMeetingLng : null;
      baseTourData.additionalCountries = null;
      baseTourData.flightDetails = null;
      baseTourData.hotelOptions = null;
      baseTourData.intercityTransfers = null;
    } else if (data.type === 'FOREIGN') {
      const foreignFlightIncluded = !!(data.flightIncluded ?? data.hasFlight);
      const primaryCountry = data.destinationCountry || data.hotelName || '';
      const normalizedAdditionalCountries = normalizeAdditionalCountriesList(
        data.additionalCountries,
        primaryCountry
      );
      const normalizedFlightDetails = foreignFlightIncluded && data.flightDetails
        ? normalizeFlightDetailsInput(data.flightDetails, {
            strict: true,
            defaultFlightIncluded: true
          })
        : null;

      const hasHotelOptionsInput =
        data.hotelOptions !== undefined &&
        data.hotelOptions !== null &&
        !(typeof data.hotelOptions === 'string' && data.hotelOptions.trim() === '');
      const normalizedHotels = hasHotelOptionsInput
        ? normalizeHotelOptionsInput(data.hotelOptions)
        : [];
      const normalizedTransfers = data.intercityTransfers !== undefined
        ? normalizeIntercityTransfersInput(data.intercityTransfers)
        : [];

      baseTourData.flightIncluded = foreignFlightIncluded;
      baseTourData.passportVisaRequired = data.passportVisaRequired !== undefined
        ? !!data.passportVisaRequired
        : false;
      baseTourData.hotelOptions = normalizedHotels.length > 0 ? JSON.stringify(normalizedHotels) : null;
      baseTourData.intercityTransfers = normalizedTransfers.length > 0 ? JSON.stringify(normalizedTransfers) : null;
      if (normalizedHotels.length > 0) {
        baseTourData.price = Math.min(...normalizedHotels.map((h) => h.price));
        baseTourData.hotelName = normalizedHotels[0].hotelName;
        baseTourData.hotelCategory = normalizedHotels[0].hotelCategory;
      } else {
        baseTourData.hotelName = data.hotelName || data.destinationCountry || 'Standart Otel';
        baseTourData.hotelCategory = data.hotelCategory || '4*';
      }
      baseTourData.additionalCountries = normalizedAdditionalCountries.length > 0
        ? JSON.stringify(normalizedAdditionalCountries)
        : null;
      baseTourData.flightDetails = normalizedFlightDetails
        ? JSON.stringify(normalizedFlightDetails)
        : null;
      baseTourData.meetingPointAddress = normalizedMeetingPoint;
      if (createMeetingLat !== undefined) baseTourData.meetingPointLat = createMeetingLat;
      if (createMeetingLng !== undefined) baseTourData.meetingPointLng = createMeetingLng;
    }

    const regionList = normalizeRegionInputList(data.regions, data.region) || [];
    const regionStops = data.type === 'DOMESTIC' && regionList.length > 0
      ? resolveRegionStops(regionList)
      : [];

    return { baseTourData, regionStops };
  }

  async _fetchAndFormatToursByIds(ids) {
    if (!Array.isArray(ids) || ids.length === 0) return [];
    const tours = await prisma.tour.findMany({
      where: { id: { in: ids }, deletedAt: null },
      include: TOUR_CLIENT_INCLUDE,
      orderBy: { startDate: 'asc' }
    });
    return tours.map((t) => {
      const soldSeats = computeOccupiedSeatsCount(t.bookings);
      const dynamicPrice = this.calculateDynamicPrice(t, soldSeats);
      return this._formatTourForClient(t, soldSeats, dynamicPrice);
    });
  }

  async create(data, companyId) {
    // 1. Abunəlik planı üzrə aktiv tur limitinin yoxlanılması (SaaS Quota Guard)
    await this._enforceTourQuota(companyId, 1);

    const id = await generateUniqueId('T', 'tour');
    const { baseTourData, regionStops } = this._prepareTourWritePayload(data, companyId);

    const tourData = {
      ...baseTourData,
      id,
      startDate: new Date(data.startDate),
      endDate: data.endDate ? new Date(data.endDate) : null
    };

    await prisma.tour.create({
      data: tourData
    });

    if (regionStops.length > 0) {
      await prisma.tourRegion.createMany({
        data: regionStops.map((stop) => ({
          tourId: id,
          name: stop.code,
          sortOrder: stop.sortOrder,
          lat: stop.lat,
          lng: stop.lng
        }))
      });
    }

    cacheService.clear();
    return this.getById(id);
  }

  async createBatch(data, companyId) {
    if (!companyId) {
      throw ApiError.badRequest('Yalnız şirkəti olan vendorlar tur yarada bilər.');
    }

    const normalizedInput = normalizeDepartureDatesInput(data.departureDates);
    const parsedDurationDays = parseOptionalDurationDays(data.durationDays);

    let defaultDurationMs = null;
    if (
      parsedDurationDays === null &&
      data.startDate &&
      data.endDate !== undefined &&
      data.endDate !== null &&
      String(data.endDate).trim() !== ''
    ) {
      const refStart = parseStrictIsoOrDate(String(data.startDate).trim(), 'Başlama tarixi');
      const refEnd = parseStrictIsoOrDate(String(data.endDate).trim(), 'Bitmə tarixi');
      if (refEnd.getTime() < refStart.getTime()) {
        throw ApiError.badRequest('Bitmə tarixi başlama tarixindən əvvəl ola bilməz.');
      }
      defaultDurationMs = refEnd.getTime() - refStart.getTime();
    }

    const dedupedDepartures = deduplicateDateEntries(normalizedInput, {
      defaultDurationMs,
      durationDays: parsedDurationDays
    });
    if (dedupedDepartures.length === 0) {
      throw ApiError.badRequest('Ən azı 1 unikal çıxış tarixi daxil edilməlidir.');
    }

    await this._enforceTourQuota(companyId, dedupedDepartures.length);

    const { baseTourData, regionStops } = this._prepareTourWritePayload(data, companyId);
    const seriesId = generateSeriesId();
    const usedTourIds = new Set();

    const createdIds = await prisma.$transaction(async (tx) => {
      const ids = [];
      for (const dep of dedupedDepartures) {
        const tourId = await generateUniqueTxId('T', 'tour', tx, usedTourIds);
        await tx.tour.create({
          data: {
            ...baseTourData,
            id: tourId,
            seriesId,
            startDate: dep.startDate,
            endDate: dep.endDate
          }
        });

        if (regionStops.length > 0) {
          await tx.tourRegion.createMany({
            data: regionStops.map((stop) => ({
              tourId,
              name: stop.code,
              sortOrder: stop.sortOrder,
              lat: stop.lat,
              lng: stop.lng
            }))
          });
        }

        ids.push(tourId);
      }
      return ids;
    });

    cacheService.clear();
    return this._fetchAndFormatToursByIds(createdIds);
  }

  async update(id, data, companyId = null) {
    const tour = await prisma.tour.findUnique({ where: { id } });
    if (!tour) return null;
    if (companyId && tour.companyId !== companyId) return null;

    const priceVal = data.price !== undefined ? data.price : data.basePrice;
    const hasValidPriceVal =
      priceVal !== undefined &&
      priceVal !== null &&
      priceVal !== '' &&
      Number.isFinite(Number(priceVal));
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
      itinerary: serializeItineraryForDb(data.itinerary),
      status: data.status,
      price: hasValidPriceVal ? parseFloat(priceVal) : undefined,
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

    const existingPackages = parseTourPackages(tour.packages);
    if (tour.type !== 'DOMESTIC') {
      tourData.pricingMode = 'SINGLE';
      tourData.packages = null;
    } else if (data.pricingMode !== undefined || data.packages !== undefined) {
      const targetPricingMode =
        data.pricingMode !== undefined
          ? (String(data.pricingMode || 'SINGLE').trim().toUpperCase() === 'PACKAGES' ? 'PACKAGES' : 'SINGLE')
          : (data.packages === null ? 'SINGLE' : 'PACKAGES');

      if (targetPricingMode === 'SINGLE') {
        tourData.pricingMode = 'SINGLE';
        tourData.packages = null;
      } else {
        tourData.pricingMode = 'PACKAGES';
        if (data.packages !== undefined) {
          const normalizedPackages = normalizePackagesForWrite(data.packages, existingPackages);
          const minPackagePrice = Math.min(...normalizedPackages.map((p) => p.price));
          tourData.packages = JSON.stringify(normalizedPackages);
          if (!hasValidPriceVal) {
            tourData.price = minPackagePrice;
          }
          if (data.includedServices === undefined && data.inclusions === undefined) {
            const currentInclusions = parsePackageInclusions(tour.includedServices);
            if (currentInclusions.length === 0) {
              const seen = new Set();
              const union = [];
              for (const pkg of normalizedPackages) {
                for (const inc of pkg.inclusions) {
                  const key = inc.toLowerCase();
                  if (!seen.has(key)) {
                    seen.add(key);
                    union.push(inc);
                  }
                }
              }
              tourData.includedServices = JSON.stringify(union);
            }
          }
        } else {
          if (existingPackages.length < 2) {
            throw ApiError.badRequest('Paketli qiymətləndirmə üçün ən azı 2 paket daxil edilməlidir.');
          }
          if (!hasValidPriceVal && tour.pricingMode !== 'PACKAGES') {
            tourData.price = Math.min(...existingPackages.map((p) => p.price));
          }
        }
      }
    }

    const normalizedMeetingPointUpdate =
      meetingPointVal !== undefined
        ? (typeof meetingPointVal === 'string' ? (meetingPointVal.trim() || null) : (meetingPointVal || null))
        : undefined;

    const updateMeetingLat = resolveOptionalCoordinate(data.meetingPointLat, data.meetingLat);
    const updateMeetingLng = resolveOptionalCoordinate(data.meetingPointLng, data.meetingLng);

    if (tour.type === 'DOMESTIC') {
      const incomingTransport = data.transportType || data.busType;
      const hasBusCapField =
        data.busCapacity !== undefined &&
        data.busCapacity !== null &&
        String(data.busCapacity).trim() !== '';
      const hasLegacyCapField =
        data.capacity !== undefined &&
        data.capacity !== null &&
        String(data.capacity).trim() !== '';
      const rawBusCapInput = hasBusCapField
        ? data.busCapacity
        : (hasLegacyCapField ? data.capacity : undefined);

      let parsedBusCap;
      if (rawBusCapInput !== undefined) {
        parsedBusCap = Number(String(rawBusCapInput).trim());
        if (!Number.isInteger(parsedBusCap) || parsedBusCap < 1 || parsedBusCap > 80) {
          throw ApiError.badRequest('Avtobus tutumu (busCapacity) 1 ilə 80 arasında tam ədəd olmalıdır.');
        }
        tourData.busCapacity = parsedBusCap;
      }

      if (incomingTransport && String(incomingTransport).trim() !== '') {
        const spec = resolveVehicleSpec(incomingTransport, parsedBusCap ?? tour.busCapacity);
        tourData.transportType = spec.code;
      }

      tourData.meetingPointAddress = normalizedMeetingPointUpdate;
      if (updateMeetingLat !== undefined) tourData.meetingPointLat = updateMeetingLat;
      if (updateMeetingLng !== undefined) tourData.meetingPointLng = updateMeetingLng;

      const currentCapInfo = resolveTourCapacity(tour);
      const currentBusCap = currentCapInfo.busCapacity;
      const newBusCap = tourData.busCapacity ?? currentBusCap;
      const existingHolds = parseVendorHoldSeats(tour.vendorHoldSeats);
      const existingHoldMap = new Map(existingHolds.map((h) => [h.seatNumber, h]));

      const hasBusCapUpdate = parsedBusCap !== undefined;
      const hasVendorHoldsUpdate = data.vendorHoldSeats !== undefined;

      let finalHolds;
      if (hasVendorHoldsUpdate) {
        const nowIso = new Date().toISOString();
        const normalizedIncoming = normalizeVendorHoldSeats(data.vendorHoldSeats, {
          maxCapacity: newBusCap,
          userId: companyId || tour.companyId || 'vendor',
          lockedAt: nowIso,
          strict: true
        });
        finalHolds = normalizedIncoming.map((h) => {
          const prev = existingHoldMap.get(h.seatNumber);
          return {
            seatNumber: h.seatNumber,
            reason: h.reason,
            userId: prev?.userId || h.userId || companyId || tour.companyId || 'vendor',
            lockedAt: prev?.lockedAt || h.lockedAt || nowIso
          };
        });
      } else {
        finalHolds = existingHolds.filter((h) => h.seatNumber >= 1 && h.seatNumber <= newBusCap);
      }

      const newSellableCapacity = Math.max(0, newBusCap - finalHolds.length);
      if ((hasBusCapUpdate || hasVendorHoldsUpdate) && newSellableCapacity <= 0) {
        throw ApiError.badRequest('Satışa çıxarıla bilən oturacaq sayı ən azı 1 olmalıdır.');
      }

      if (hasBusCapUpdate || hasVendorHoldsUpdate) {
        const occupyingBookings = await prisma.booking.findMany({
          where: {
            tourId: id,
            status: { in: OCCUPYING_BOOKING_STATUSES },
            deletedAt: null
          },
          select: { id: true, seats: true, busSeatNumber: true }
        });

        let soldSeats = 0;
        const bookedSeatNums = new Set();
        for (const b of occupyingBookings) {
          soldSeats += Number(b.seats || 1);
          if (b.busSeatNumber) {
            for (const rawSeat of String(b.busSeatNumber).split(',')) {
              const sNum = parseInt(rawSeat.trim(), 10);
              if (Number.isInteger(sNum) && sNum > 0) {
                bookedSeatNums.add(sNum);
              }
            }
          }
        }

        for (const seatNum of bookedSeatNums) {
          if (seatNum > newBusCap) {
            throw ApiError.conflict(
              `Tutumu ${newBusCap} yerə endirmək mümkün deyil: #${seatNum} nömrəli oturacaq artıq bron edilib.`
            );
          }
        }

        if (newSellableCapacity < soldSeats) {
          throw ApiError.conflict(
            `Satış tutumu (${newSellableCapacity}) artıq bron edilmiş yerlərin sayından (${soldSeats}) az ola bilməz.`
          );
        }

        for (const hold of finalHolds) {
          if (bookedSeatNums.has(hold.seatNumber)) {
            throw ApiError.conflict(
              `#${hold.seatNumber} nömrəli yer artıq sərnişin tərəfindən bron edilib, xidməti kilidləmə mümkün deyil.`
            );
          }
        }

        tourData.vendorHoldSeats = finalHolds.length > 0 ? JSON.stringify(finalHolds) : null;
        tourData.maxParticipants = newSellableCapacity;
      }
      tourData.additionalCountries = null;
      tourData.flightDetails = null;
      tourData.hotelOptions = null;
      tourData.intercityTransfers = null;
    } else if (tour.type === 'FOREIGN') {
      const effectiveFlightIncluded = flightVal !== undefined ? !!flightVal : !!tour.flightIncluded;
      tourData.flightIncluded = flightVal !== undefined ? !!flightVal : undefined;
      tourData.passportVisaRequired = data.passportVisaRequired !== undefined
        ? !!data.passportVisaRequired
        : (visaVal !== undefined ? !!visaVal : undefined);
      tourData.meetingPointAddress = normalizedMeetingPointUpdate;
      if (updateMeetingLat !== undefined) tourData.meetingPointLat = updateMeetingLat;
      if (updateMeetingLng !== undefined) tourData.meetingPointLng = updateMeetingLng;

      if (data.hotelOptions !== undefined) {
        if (
          data.hotelOptions === null ||
          (typeof data.hotelOptions === 'string' && data.hotelOptions.trim() === '')
        ) {
          tourData.hotelOptions = null;
        } else {
          const existingHotelOptions = parseHotelOptions(tour.hotelOptions);
          const normalizedHotels = normalizeHotelOptionsInput(data.hotelOptions, existingHotelOptions, { strict: true });
          tourData.hotelOptions = JSON.stringify(normalizedHotels);
          if (normalizedHotels.length > 0) {
            tourData.price = Math.min(...normalizedHotels.map((h) => h.price));
            tourData.hotelName = normalizedHotels[0].hotelName;
            tourData.hotelCategory = normalizedHotels[0].hotelCategory;
          }
        }
      }

      if (data.intercityTransfers !== undefined) {
        if (
          data.intercityTransfers === null ||
          (typeof data.intercityTransfers === 'string' && data.intercityTransfers.trim() === '')
        ) {
          tourData.intercityTransfers = null;
        } else {
          const normalizedTransfers = normalizeIntercityTransfersInput(data.intercityTransfers, { strict: true });
          tourData.intercityTransfers = normalizedTransfers.length > 0 ? JSON.stringify(normalizedTransfers) : null;
        }
      }

      const effectivePrimaryCountry = data.destinationCountry !== undefined
        ? (data.destinationCountry || '')
        : (tour.destinationCountry || '');
      if (data.additionalCountries !== undefined) {
        const additionalList = normalizeAdditionalCountriesList(
          data.additionalCountries,
          effectivePrimaryCountry
        );
        tourData.additionalCountries = additionalList.length > 0 ? JSON.stringify(additionalList) : null;
      } else if (data.destinationCountry !== undefined && tour.additionalCountries) {
        const additionalList = normalizeAdditionalCountriesList(
          tour.additionalCountries,
          effectivePrimaryCountry
        );
        tourData.additionalCountries = additionalList.length > 0 ? JSON.stringify(additionalList) : null;
      }

      if (flightVal !== undefined && !flightVal) {
        tourData.flightDetails = null;
      } else if (data.flightDetails !== undefined) {
        if (data.flightDetails === null || data.flightDetails === '') {
          tourData.flightDetails = null;
        } else {
          const normalizedFlight = normalizeFlightDetailsInput(data.flightDetails, {
            strict: true,
            defaultFlightIncluded: effectiveFlightIncluded
          });
          tourData.flightDetails = normalizedFlight ? JSON.stringify(normalizedFlight) : null;
        }
      }
    }

    await prisma.tour.update({
      where: { id },
      data: tourData
    });

    const regionList = normalizeRegionInputList(data.regions, data.region);
    if (tour.type === 'DOMESTIC' && regionList !== null) {
      await prisma.tourRegion.deleteMany({ where: { tourId: id } });
      if (regionList.length > 0) {
        const stops = resolveRegionStops(regionList);
        if (stops.length > 0) {
          await prisma.tourRegion.createMany({
            data: stops.map((stop) => ({
              tourId: id,
              name: stop.code,
              sortOrder: stop.sortOrder,
              lat: stop.lat,
              lng: stop.lng
            }))
          });
        }
      }
    }

    cacheService.clear();
    return this.getById(id);
  }

  async toggleStatus(id, newStatus = null, companyId = null) {
    const tour = await prisma.tour.findUnique({
      where: { id },
      select: { id: true, companyId: true, status: true }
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
        regions: { orderBy: { sortOrder: 'asc' } },
        bookings: {
          where: { status: { in: OCCUPYING_BOOKING_STATUSES }, deletedAt: null },
          select: { seats: true, busSeatNumber: true }
        },
        reviews: { select: { rating: true } },
        company: true
      }
    });

    cacheService.clear();
    const soldSeats = computeOccupiedSeatsCount(updated.bookings);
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

  async _cloneSingleTourInTx(tx, sourceTour, opts = {}) {
    const startDate = opts.startDate instanceof Date
      ? opts.startDate
      : parseStrictIsoOrDate(opts.startDate, 'Başlama tarixi (startDate)');

    let endDate = null;
    if (opts.endDate !== undefined && opts.endDate !== null) {
      endDate = opts.endDate instanceof Date
        ? opts.endDate
        : parseStrictIsoOrDate(opts.endDate, 'Bitmə tarixi (endDate)');
    } else if (sourceTour.endDate && sourceTour.startDate) {
      const durationMs = Math.max(0, new Date(sourceTour.endDate).getTime() - new Date(sourceTour.startDate).getTime());
      endDate = new Date(startDate.getTime() + durationMs);
    }

    if (endDate && endDate.getTime() < startDate.getTime()) {
      throw ApiError.badRequest('Bitmə tarixi başlama tarixindən əvvəl ola bilməz.');
    }

    const seriesId = opts.seriesId || sourceTour.seriesId || generateSeriesId();
    if (!sourceTour.seriesId) {
      await tx.tour.update({
        where: { id: sourceTour.id },
        data: { seriesId }
      });
      sourceTour.seriesId = seriesId;
    }

    const newId = opts.newId || await generateUniqueTxId('T', 'tour', tx, opts.usedTourIds);
    const clonedTitle = opts.title || `${sourceTour.title} (Nüsxə)`;

    let clonedPricingMode = sourceTour.type === 'DOMESTIC' && sourceTour.pricingMode === 'PACKAGES' ? 'PACKAGES' : 'SINGLE';
    let clonedPackagesJson = null;
    let clonedPrice = sourceTour.price;

    if (clonedPricingMode === 'PACKAGES') {
      const existingPackages = parseTourPackages(sourceTour.packages);
      if (existingPackages.length >= 2) {
        const regeneratedPackages = normalizePackagesForWrite(
          existingPackages.map(({ id: _oldId, ...rest }) => rest),
          []
        );
        clonedPackagesJson = JSON.stringify(regeneratedPackages);
        clonedPrice = Math.min(...regeneratedPackages.map((p) => p.price));
      } else if (existingPackages.length === 1) {
        clonedPackagesJson = sourceTour.packages;
      } else {
        clonedPricingMode = 'SINGLE';
        clonedPackagesJson = null;
      }
    }

    const isDomestic = sourceTour.type === 'DOMESTIC';
    const capInfo = resolveTourCapacity(sourceTour);
    const clonedBusCap = isDomestic ? capInfo.busCapacity : sourceTour.busCapacity;
    const clonedTransportType = isDomestic ? capInfo.spec.code : sourceTour.transportType;
    const nowIso = new Date().toISOString();
    const clonedHolds = isDomestic
      ? normalizeVendorHoldSeats(capInfo.validHolds, {
          maxCapacity: clonedBusCap,
          userId: sourceTour.companyId || 'vendor',
          lockedAt: nowIso,
          refreshLockedAt: true,
          strict: false
        })
      : [];
    const clonedMaxParticipants = isDomestic
      ? Math.max(1, clonedBusCap - clonedHolds.length)
      : (sourceTour.maxParticipants || 30);

    let clonedAdditionalCountries = null;
    let clonedFlightDetails = null;
    let clonedHotelOptions = null;
    let clonedIntercityTransfers = null;
    if (!isDomestic) {
      clonedAdditionalCountries = sourceTour.additionalCountries || null;
      let deltaDays = 0;
      if (sourceTour.startDate && startDate) {
        const srcYmd = new Date(sourceTour.startDate).toISOString().slice(0, 10);
        const dstYmd = new Date(startDate).toISOString().slice(0, 10);
        const srcParts = srcYmd.split('-').map(Number);
        const dstParts = dstYmd.split('-').map(Number);
        const srcUtcMid = Date.UTC(srcParts[0], srcParts[1] - 1, srcParts[2]);
        const dstUtcMid = Date.UTC(dstParts[0], dstParts[1] - 1, dstParts[2]);
        if (Number.isFinite(srcUtcMid) && Number.isFinite(dstUtcMid)) {
          deltaDays = Math.round((dstUtcMid - srcUtcMid) / 86400000);
        }
      }
      if (sourceTour.flightDetails) {
        const parsedSourceFlight = parseFlightDetails(sourceTour.flightDetails);
        if (parsedSourceFlight) {
          const shiftedFlight = shiftFlightDetailsByDays(parsedSourceFlight, deltaDays);
          clonedFlightDetails = shiftedFlight ? JSON.stringify(shiftedFlight) : null;
        }
      }
      if (sourceTour.hotelOptions) {
        const parsedSourceHotels = parseHotelOptions(sourceTour.hotelOptions);
        if (parsedSourceHotels.length > 0) {
          clonedHotelOptions = JSON.stringify(parsedSourceHotels);
        }
      }
      if (sourceTour.intercityTransfers) {
        const parsedSourceTransfers = parseIntercityTransfers(sourceTour.intercityTransfers);
        if (parsedSourceTransfers.length > 0) {
          const shiftedTransfers = shiftTransfersByDays(parsedSourceTransfers, deltaDays);
          clonedIntercityTransfers = shiftedTransfers.length > 0 ? JSON.stringify(shiftedTransfers) : null;
        }
      }
    }

    await tx.tour.create({
      data: {
        id: newId,
        companyId: sourceTour.companyId,
        seriesId,
        type: sourceTour.type,
        title: clonedTitle,
        description: sourceTour.description,
        phoneNumber: sourceTour.phoneNumber || '',
        email: sourceTour.email || '',
        images: sourceTour.images,
        minParticipants: sourceTour.minParticipants || 1,
        maxParticipants: clonedMaxParticipants,
        startDate,
        endDate,
        includedServices: sourceTour.includedServices,
        excludedServices: sourceTour.excludedServices,
        itinerary: sourceTour.itinerary,
        status: 'Active',
        transportType: clonedTransportType,
        busCapacity: clonedBusCap,
        vendorHoldSeats: clonedHolds.length > 0 ? JSON.stringify(clonedHolds) : null,
        meetingPointAddress: sourceTour.meetingPointAddress,
        meetingPointLat: sourceTour.meetingPointLat,
        meetingPointLng: sourceTour.meetingPointLng,
        guideId: sourceTour.guideId || null,
        driverName: sourceTour.driverName || null,
        driverPhone: sourceTour.driverPhone || null,
        busPlateNumber: sourceTour.busPlateNumber || null,
        departureNotes: sourceTour.departureNotes || null,
        destinationCountry: sourceTour.destinationCountry,
        additionalCountries: clonedAdditionalCountries,
        hotelName: sourceTour.hotelName,
        hotelCategory: sourceTour.hotelCategory,
        hotelOptions: clonedHotelOptions,
        intercityTransfers: clonedIntercityTransfers,
        currency: sourceTour.currency || 'AZN',
        price: clonedPrice,
        pricingMode: clonedPricingMode,
        packages: clonedPackagesJson,
        flightIncluded: sourceTour.flightIncluded,
        flightDetails: clonedFlightDetails,
        passportVisaRequired: sourceTour.passportVisaRequired,
        allowInstallments: sourceTour.allowInstallments,
        maxInstallmentMonths: sourceTour.maxInstallmentMonths,
        allowDeposit: sourceTour.allowDeposit,
        depositPercentage: sourceTour.depositPercentage,
        depositDueDaysBefore: sourceTour.depositDueDaysBefore,
        dynamicPricingActive: sourceTour.dynamicPricingActive,
        surgeThreshold: sourceTour.surgeThreshold,
        surgePercent: sourceTour.surgePercent,
        lastMinuteHours: sourceTour.lastMinuteHours,
        lastMinuteDiscount: sourceTour.lastMinuteDiscount,
        lastMinuteMinOccupancy: sourceTour.lastMinuteMinOccupancy,
        earlyBirdDays: sourceTour.earlyBirdDays,
        earlyBirdDiscount: sourceTour.earlyBirdDiscount
      }
    });

    if (Array.isArray(sourceTour.regions) && sourceTour.regions.length > 0) {
      const orderedRegions = [...sourceTour.regions].sort(
        (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
      );
      await tx.tourRegion.createMany({
        data: orderedRegions.map((r, idx) => ({
          tourId: newId,
          name: r.name,
          sortOrder: r.sortOrder ?? idx,
          lat: r.lat ?? null,
          lng: r.lng ?? null
        }))
      });
    }

    if (Array.isArray(sourceTour.recommendedHotels) && sourceTour.recommendedHotels.length > 0) {
      const recRows = [];
      for (const rec of sourceTour.recommendedHotels) {
        const thrId = await generateUniqueTxId('THR', 'tourHotelRecommendation', tx, opts.usedThrIds);
        recRows.push({
          id: thrId,
          tourId: newId,
          hotelId: rec.hotelId,
          packageDiscountPercent: rec.packageDiscountPercent ?? 10
        });
      }
      if (recRows.length > 0) {
        await tx.tourHotelRecommendation.createMany({ data: recRows });
      }
    }

    return newId;
  }

  async cloneTour(id, newStartDate, newEndDate = null, newTitle = null, companyId = null) {
    const tour = await prisma.tour.findFirst({
      where: { id, deletedAt: null },
      include: {
        regions: { orderBy: { sortOrder: 'asc' } },
        recommendedHotels: true
      }
    });
    if (!tour) throw ApiError.notFound('Klonlanacaq tur tapılmadı.');
    if (companyId && tour.companyId !== companyId) {
      throw ApiError.forbidden('Bu turu klonlamaq üçün icazəniz yoxdur.');
    }

    const hasStartDate = newStartDate !== undefined && newStartDate !== null && String(newStartDate).trim() !== '';
    const startDate = hasStartDate
      ? parseStrictIsoOrDate(newStartDate, 'Başlama tarixi (startDate)')
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const hasEndDate = newEndDate !== undefined && newEndDate !== null && String(newEndDate).trim() !== '';
    let endDate = null;
    if (hasEndDate) {
      endDate = parseStrictIsoOrDate(newEndDate, 'Bitmə tarixi (endDate)');
    } else if (tour.endDate && tour.startDate) {
      const durationMs = Math.max(0, new Date(tour.endDate).getTime() - new Date(tour.startDate).getTime());
      endDate = new Date(startDate.getTime() + durationMs);
    }

    if (endDate && endDate.getTime() < startDate.getTime()) {
      throw ApiError.badRequest('Bitmə tarixi başlama tarixindən əvvəl ola bilməz.');
    }

    // SaaS Quota Guard: klonlama zamanı da aktiv tur limiti yoxlanılır
    await this._enforceTourQuota(tour.companyId, 1);

    const newId = await prisma.$transaction((tx) =>
      this._cloneSingleTourInTx(tx, tour, {
        startDate,
        endDate,
        title: newTitle || `${tour.title} (Nüsxə)`
      })
    );

    cacheService.clear();
    return this.getById(newId);
  }

  async cloneTourBatch(id, { dates, durationDays, titleMode } = {}, companyId = null) {
    const sourceTour = await prisma.tour.findFirst({
      where: { id, deletedAt: null },
      include: {
        regions: { orderBy: { sortOrder: 'asc' } },
        recommendedHotels: true
      }
    });
    if (!sourceTour) throw ApiError.notFound('Klonlanacaq tur tapılmadı.');
    if (companyId && sourceTour.companyId !== companyId) {
      throw ApiError.forbidden('Bu turu klonlamaq üçün icazəniz yoxdur.');
    }

    if (!Array.isArray(dates) || dates.length < 1 || dates.length > 30) {
      throw ApiError.badRequest('Toplu klonlama üçün 1 ilə 30 arasında çıxış tarixi seçilməlidir.');
    }

    const parsedDurationDays = parseOptionalDurationDays(durationDays);
    const sourceDurationMs = sourceTour.endDate && sourceTour.startDate
      ? Math.max(0, new Date(sourceTour.endDate).getTime() - new Date(sourceTour.startDate).getTime())
      : null;

    const dedupedDates = deduplicateDateEntries(dates, {
      defaultDurationMs: sourceDurationMs,
      durationDays: parsedDurationDays
    });
    if (dedupedDates.length === 0) {
      throw ApiError.badRequest('Ən azı 1 etibarlı çıxış tarixi seçilməlidir.');
    }

    await this._enforceTourQuota(sourceTour.companyId, dedupedDates.length);

    const normalizedTitleMode = String(titleMode || 'KEEP').trim().toUpperCase();
    const sharedSeriesId = sourceTour.seriesId || generateSeriesId();
    const usedTourIds = new Set();
    const usedThrIds = new Set();

    const createdIds = await prisma.$transaction(async (tx) => {
      const ids = [];
      for (const entry of dedupedDates) {
        const [yyyy, mm, dd] = entry.dateKey.split('-');
        let clonedTitle = sourceTour.title;
        if (normalizedTitleMode === 'WITH_DATE' || normalizedTitleMode === 'DATE_SUFFIX' || normalizedTitleMode === 'APPEND_DATE') {
          clonedTitle = `${sourceTour.title} (${dd}.${mm}.${yyyy})`;
        } else if (normalizedTitleMode === 'COPY' || normalizedTitleMode === 'COPY_SUFFIX' || normalizedTitleMode === 'SUFFIX') {
          clonedTitle = `${sourceTour.title} (Nüsxə)`;
        }

        const newId = await this._cloneSingleTourInTx(tx, sourceTour, {
          seriesId: sharedSeriesId,
          startDate: entry.startDate,
          endDate: entry.endDate,
          title: clonedTitle,
          usedTourIds,
          usedThrIds
        });
        ids.push(newId);
      }
      return ids;
    });

    cacheService.clear();
    return this._fetchAndFormatToursByIds(createdIds);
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
      { key: 'price', width: 24 },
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
      const currency = t.currency || 'AZN';
      let priceDisplay = `${t.basePrice || t.price || 0} ${currency}`;
      if (t.pricingMode === 'PACKAGES' && Array.isArray(t.packages) && t.packages.length > 0) {
        const pkgPrices = t.packages.map((p) => Number(p.price ?? 0)).filter(Number.isFinite);
        const minPrice = t.minPrice !== undefined && t.minPrice !== null
          ? Number(t.minPrice)
          : (pkgPrices.length > 0 ? Math.min(...pkgPrices) : Number(t.basePrice || t.price || 0));
        const maxPrice = t.maxPrice !== undefined && t.maxPrice !== null
          ? Number(t.maxPrice)
          : (pkgPrices.length > 0 ? Math.max(...pkgPrices) : minPrice);
        priceDisplay = minPrice !== maxPrice
          ? `${minPrice} - ${maxPrice} ${currency} (${t.packages.length} paket)`
          : `${minPrice} ${currency} (${t.packages.length} paket)`;
      }

      row.values = [
        t.id,
        t.title,
        t.type === 'DOMESTIC' ? 'Daxili' : 'Xarici',
        t.destinationCountry ? `${t.destinationCountry} - ${t.region}` : (t.region || '-'),
        priceDisplay,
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
        regions: { orderBy: { sortOrder: 'asc' }, select: { name: true } },
        images: true
      }
    });

    const regionCounts = {};
    const countryCounts = {};

    activeTours.forEach((tour) => {
      if (tour.type === 'DOMESTIC') {
        if (tour.regions && tour.regions.length > 0) {
          tour.regions.forEach((r) => {
            const rawName = (r.name || '').trim();
            if (!rawName) return;
            const matched = findAzRegion(rawName);
            const canonical = matched ? matched.code : rawName;
            regionCounts[canonical] = (regionCounts[canonical] || 0) + 1;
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
        count: ((regionCounts['Gabala'] || 0) + (regionCounts['Ismayilli'] || 0)) > 0 ? `${(regionCounts['Gabala'] || 0) + (regionCounts['Ismayilli'] || 0)} Aktiv Tur` : 'Təbiət Qoynunda',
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
