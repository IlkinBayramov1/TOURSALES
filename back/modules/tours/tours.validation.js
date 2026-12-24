import crypto from 'crypto';
import ApiError from '../../core/api.error.js';
import { findAzRegion } from '../../config/azRegions.js';
import { resolveVehicleSpec } from '../../config/vehicles.js';
import { normalizeAdditionalCountriesList } from '../../config/foreignCountries.js';
import { normalizePackagesForWrite } from './package.helpers.js';
import { normalizeVendorHoldSeats } from './seat.service.js';

function hasProvidedValue(val) {
  return val !== undefined && val !== null && String(val).trim() !== '';
}

const ISO_OR_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

export function parseStrictIsoOrDate(raw, fieldLabel = 'Tarix') {
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) {
      throw ApiError.badRequest(`${fieldLabel} düzgün tarix formatında deyil.`);
    }
    return raw;
  }
  if (typeof raw !== 'string' || !raw.trim()) {
    throw ApiError.badRequest(`${fieldLabel} düzgün tarix formatında deyil.`);
  }
  const trimmed = raw.trim();
  const match = ISO_OR_DATE_RE.exec(trimmed);
  if (!match) {
    throw ApiError.badRequest(`${fieldLabel} ISO və ya YYYY-MM-DD formatında olmalıdır.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const checkUtc = new Date(Date.UTC(year, month - 1, day));
  if (
    checkUtc.getUTCFullYear() !== year ||
    checkUtc.getUTCMonth() + 1 !== month ||
    checkUtc.getUTCDate() !== day
  ) {
    throw ApiError.badRequest(`${fieldLabel} mövcud olmayan təqvim tarixidir (${trimmed}).`);
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw ApiError.badRequest(`${fieldLabel} düzgün tarix formatında deyil.`);
  }
  return parsed;
}

export function normalizeDepartureDatesInput(raw) {
  let list = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) {
      throw ApiError.badRequest('Çıxış tarixləri siyahısı (departureDates) boş ola bilməz.');
    }
    try {
      list = JSON.parse(trimmed);
    } catch {
      throw ApiError.badRequest('Çıxış tarixləri siyahısı (departureDates) düzgün JSON formatında deyil.');
    }
  }

  if (!Array.isArray(list) || list.length === 0) {
    throw ApiError.badRequest('Çıxış tarixləri siyahısı (departureDates) boş olmayan massiv olmalıdır.');
  }

  if (list.length > 30) {
    throw ApiError.badRequest('Eyni anda maksimum 30 çıxış tarixi yaradıla bilər.');
  }

  return list.map((item, idx) => {
    const rawStart = typeof item === 'string'
      ? item
      : (item && typeof item === 'object' && !Array.isArray(item) ? item.startDate : null);
    if (!hasProvidedValue(rawStart)) {
      throw ApiError.badRequest(`${idx + 1}-ci çıxış tarixi üçün startDate daxil edilməlidir.`);
    }
    const startObj = parseStrictIsoOrDate(String(rawStart).trim(), `${idx + 1}-ci çıxış başlama tarixi`);

    const rawEnd = item && typeof item === 'object' && !Array.isArray(item) ? item.endDate : undefined;
    let normalizedEnd = null;
    if (hasProvidedValue(rawEnd)) {
      const endObj = parseStrictIsoOrDate(String(rawEnd).trim(), `${idx + 1}-ci çıxış bitmə tarixi`);
      if (endObj.getTime() < startObj.getTime()) {
        throw ApiError.badRequest(`${idx + 1}-ci çıxış üçün bitmə tarixi başlama tarixindən əvvəl ola bilməz.`);
      }
      normalizedEnd = String(rawEnd).trim();
    }

    return {
      startDate: String(rawStart).trim(),
      ...(normalizedEnd ? { endDate: normalizedEnd } : {})
    };
  });
}

function parseStrictBusCapacity(raw, label = 'Avtobus tutumu (busCapacity)') {
  if (typeof raw === 'boolean' || typeof raw === 'object') {
    throw ApiError.badRequest(`${label} 1 ilə 80 arasında tam ədəd olmalıdır.`);
  }
  const num = Number(String(raw).trim());
  if (!Number.isInteger(num) || num < 1 || num > 80) {
    throw ApiError.badRequest(`${label} 1 ilə 80 arasında tam ədəd olmalıdır.`);
  }
  return num;
}

function parseRegionsInput(raw) {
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
  const normalized = [];
  for (const item of list) {
    const str = typeof item === 'string'
      ? item.trim()
      : (item && typeof item === 'object' ? String(item.code || item.name || '').trim() : String(item ?? '').trim());
    if (!str) continue;
    const key = str.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push(str);
  }
  return normalized;
}

function normalizeRegionsOnBody(body, { isCreate = false } = {}) {
  const hasRegions = body.regions !== undefined;
  const hasRegion = body.region !== undefined;

  if (hasRegions) {
    let parsed = parseRegionsInput(body.regions);
    if (parsed.length === 0 && hasRegion) {
      parsed = parseRegionsInput(body.region);
    }
    body.regions = parsed;
  } else if (hasRegion) {
    const parsedFromRegion = parseRegionsInput(body.region);
    if (parsedFromRegion.length > 0) {
      body.regions = parsedFromRegion;
    } else if (isCreate) {
      body.regions = [];
    }
  }

  if (isCreate && body.type === 'DOMESTIC') {
    if (!Array.isArray(body.regions) || body.regions.length === 0) {
      body.regions = ['Shusha'];
    }
  }
}

const VALID_FLIGHT_DIRECTIONS = [
  'OUTBOUND',
  'RETURN',
  'OUTBOUND_ALT',
  'RETURN_ALT',
  'CONNECTING',
  'OTHER'
];
const YMD_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const HM_TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function normalizeAdditionalCountries(input, primaryCountry = '') {
  return normalizeAdditionalCountriesList(input, primaryCountry);
}

function generateHotelOptionId() {
  return `HTL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function generateTransferId() {
  return `TRF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function parseJsonArrayInput(raw, { invalidJsonMsg, notArrayMsg, strict = true }) {
  let parsed = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      parsed = JSON.parse(trimmed);
      if (typeof parsed === 'string') {
        parsed = JSON.parse(parsed.trim());
      }
    } catch {
      if (strict) throw ApiError.badRequest(invalidJsonMsg);
      return null;
    }
  }
  if (!Array.isArray(parsed)) {
    if (strict) throw ApiError.badRequest(notArrayMsg);
    return null;
  }
  return parsed;
}

export function normalizeHotelOptionsInput(input, existingOptions = [], { strict = true } = {}) {
  if (input === undefined || input === null || (typeof input === 'string' && input.trim() === '')) {
    return [];
  }

  const parsed = parseJsonArrayInput(input, {
    invalidJsonMsg: 'Hotel variantları (hotelOptions) düzgün JSON formatında deyil.',
    notArrayMsg: 'Hotel variantları (hotelOptions) siyahı formatında olmalıdır.',
    strict
  });
  if (!parsed) return [];

  if (strict && (parsed.length < 1 || parsed.length > 10)) {
    throw ApiError.badRequest('Xarici turlar üçün 1 ilə 10 arasında hotel variantı (hotelOptions) əlavə edilməlidir.');
  }

  let parsedExisting = [];
  if (Array.isArray(existingOptions)) {
    parsedExisting = existingOptions;
  } else if (typeof existingOptions === 'string' && existingOptions.trim()) {
    try {
      const tmp = JSON.parse(existingOptions.trim());
      if (Array.isArray(tmp)) parsedExisting = tmp;
    } catch {
      parsedExisting = [];
    }
  }

  const existingByName = new Map();
  for (const existing of parsedExisting) {
    if (!existing || typeof existing !== 'object') continue;
    const nameKey = String(existing.hotelName ?? '').trim().toLowerCase();
    const exId = typeof existing.id === 'string' ? existing.id.trim() : '';
    if (nameKey && exId && !existingByName.has(nameKey)) {
      existingByName.set(nameKey, exId);
    }
  }

  const usedIds = new Set();
  const normalized = [];

  parsed.forEach((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      if (strict) {
        throw ApiError.badRequest(`${index + 1}-ci hotel variantı obyekt formatında olmalıdır.`);
      }
      return;
    }

    const hotelName = typeof item.hotelName === 'string'
      ? item.hotelName.trim()
      : String(item.hotelName ?? '').trim();
    if (!hotelName) {
      if (strict) {
        throw ApiError.badRequest(`${index + 1}-ci hotel variantı üçün hotel adı (hotelName) daxil edilməlidir.`);
      }
      return;
    }

    const rawCategory = item.hotelCategory !== undefined && item.hotelCategory !== null
      ? String(item.hotelCategory).trim()
      : '';
    const hotelCategory = rawCategory || '4*';

    const rawPrice = item.price;
    const numericPrice = (
      rawPrice === '' ||
      rawPrice === null ||
      rawPrice === undefined ||
      typeof rawPrice === 'boolean' ||
      typeof rawPrice === 'object'
    ) ? NaN : Number(rawPrice);

    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      if (strict) {
        throw ApiError.badRequest(`"${hotelName}" hoteli üçün qiymət 0-dan böyük ədəd olmalıdır.`);
      }
      if (!Number.isFinite(numericPrice) || numericPrice < 0) return;
    }
    const price = Math.round(numericPrice * 100) / 100;

    const mealPlan = item.mealPlan !== undefined && item.mealPlan !== null
      ? String(item.mealPlan).trim()
      : '';
    const notes = item.notes !== undefined && item.notes !== null
      ? String(item.notes).trim()
      : '';

    const incomingId = typeof item.id === 'string' ? item.id.trim() : '';
    const nameKey = hotelName.toLowerCase();
    let resolvedId = '';
    if (incomingId && !usedIds.has(incomingId)) {
      resolvedId = incomingId;
    } else if (!incomingId && existingByName.has(nameKey)) {
      const matchedId = existingByName.get(nameKey);
      if (matchedId && !usedIds.has(matchedId)) {
        resolvedId = matchedId;
      }
    }
    while (!resolvedId || usedIds.has(resolvedId)) {
      resolvedId = generateHotelOptionId();
    }
    usedIds.add(resolvedId);

    const rawSort = Number(item.sortOrder);
    const sortOrder =
      item.sortOrder !== undefined &&
      item.sortOrder !== null &&
      item.sortOrder !== '' &&
      Number.isFinite(rawSort)
        ? Math.trunc(rawSort)
        : index;

    normalized.push({
      id: resolvedId,
      hotelName,
      hotelCategory,
      price,
      mealPlan,
      notes,
      sortOrder,
      _idx: index
    });
  });

  normalized.sort((a, b) => a.sortOrder - b.sortOrder || a._idx - b._idx);
  return normalized.map(({ _idx, ...rest }) => rest);
}

export function normalizeIntercityTransfersInput(input, { strict = true } = {}) {
  if (input === undefined || input === null || (typeof input === 'string' && input.trim() === '')) {
    return [];
  }

  const parsed = parseJsonArrayInput(input, {
    invalidJsonMsg: 'Şəhərlərarası transferlər (intercityTransfers) düzgün JSON formatında deyil.',
    notArrayMsg: 'Şəhərlərarası transferlər (intercityTransfers) siyahı formatında olmalıdır.',
    strict
  });
  if (!parsed) return [];
  if (parsed.length === 0) return [];

  const usedIds = new Set();
  const normalized = [];

  for (let index = 0; index < parsed.length; index++) {
    const tr = parsed[index];
    if (!tr || typeof tr !== 'object' || Array.isArray(tr)) {
      if (strict) {
        throw ApiError.badRequest(`${index + 1}-ci transfer məlumatı obyekt formatında olmalıdır.`);
      }
      continue;
    }

    const transportType = tr.transportType !== undefined && tr.transportType !== null
      ? String(tr.transportType).trim()
      : '';
    if (!transportType) {
      if (strict) {
        throw ApiError.badRequest(`${index + 1}-ci transfer üçün nəqliyyat növü (transportType) daxil edilməlidir.`);
      }
      continue;
    }

    const fromLocation = tr.fromLocation !== undefined && tr.fromLocation !== null
      ? String(tr.fromLocation).trim()
      : '';
    if (!fromLocation) {
      if (strict) {
        throw ApiError.badRequest(`${index + 1}-ci transfer üçün çıxış məntəqəsi (fromLocation) daxil edilməlidir.`);
      }
      continue;
    }

    const toLocation = tr.toLocation !== undefined && tr.toLocation !== null
      ? String(tr.toLocation).trim()
      : '';
    if (!toLocation) {
      if (strict) {
        throw ApiError.badRequest(`${index + 1}-ci transfer üçün təyinat məntəqəsi (toLocation) daxil edilməlidir.`);
      }
      continue;
    }

    const transferDate = parseStrictFlightYmd(tr.transferDate, `${index + 1}-ci transfer tarixi`, strict);
    if (!transferDate) {
      if (strict) {
        throw ApiError.badRequest(`${index + 1}-ci transfer üçün tarix (transferDate) YYYY-MM-DD formatında daxil edilməlidir.`);
      }
      continue;
    }

    const transferTime = parseStrictFlightHm(tr.transferTime, `${index + 1}-ci transfer saatı`, strict);
    if (!transferTime) {
      if (strict) {
        throw ApiError.badRequest(`${index + 1}-ci transfer üçün saat (transferTime) HH:mm formatında daxil edilməlidir.`);
      }
      continue;
    }

    const notes = tr.notes !== undefined && tr.notes !== null
      ? String(tr.notes).trim()
      : '';

    const incomingId = typeof tr.id === 'string' ? tr.id.trim() : '';
    let resolvedId = incomingId && !usedIds.has(incomingId) ? incomingId : '';
    while (!resolvedId || usedIds.has(resolvedId)) {
      resolvedId = generateTransferId();
    }
    usedIds.add(resolvedId);

    normalized.push({
      id: resolvedId,
      transportType,
      fromLocation,
      toLocation,
      transferDate,
      transferTime,
      notes
    });
  }

  return normalized;
}

function parseStrictFlightYmd(raw, fieldLabel, strict = true) {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return null;
  }
  const trimmed = String(raw).trim();
  const match = YMD_DATE_RE.exec(trimmed);
  if (!match) {
    if (strict) {
      throw ApiError.badRequest(`${fieldLabel} YYYY-MM-DD formatında olmalıdır.`);
    }
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const checkUtc = new Date(Date.UTC(year, month - 1, day));
  if (
    checkUtc.getUTCFullYear() !== year ||
    checkUtc.getUTCMonth() + 1 !== month ||
    checkUtc.getUTCDate() !== day
  ) {
    if (strict) {
      throw ApiError.badRequest(`${fieldLabel} mövcud olmayan təqvim tarixidir (${trimmed}).`);
    }
    return null;
  }
  return trimmed;
}

function parseStrictFlightHm(raw, fieldLabel, strict = true) {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return null;
  }
  const trimmed = String(raw).trim();
  if (!HM_TIME_RE.test(trimmed)) {
    if (strict) {
      throw ApiError.badRequest(`${fieldLabel} HH:mm formatında olmalıdır (məs: 09:30).`);
    }
    return null;
  }
  return trimmed;
}

function parseFlightDurationMinutes(raw, fieldLabel, strict = true) {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return null;
  }
  if (typeof raw === 'boolean' || typeof raw === 'object') {
    if (strict) {
      throw ApiError.badRequest(`${fieldLabel} 15 ilə 2880 dəqiqə arasında tam ədəd olmalıdır.`);
    }
    return null;
  }
  const num = Number(String(raw).trim());
  if (!strict) {
    return Number.isFinite(num) && num > 0 ? Math.round(num) : null;
  }
  if (!Number.isInteger(num) || num < 15 || num > 2880) {
    throw ApiError.badRequest(`${fieldLabel} 15 ilə 2880 dəqiqə arasında tam ədəd olmalıdır.`);
  }
  return num;
}

function normalizeFlightSegment(raw, { defaultId, defaultDirection, defaultLabel, segNameAz, strict = true }) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    if (strict) {
      throw ApiError.badRequest(`${segNameAz} məlumatları obyekt formatında olmalıdır.`);
    }
    return null;
  }

  const rawDir = raw.direction !== undefined && raw.direction !== null && String(raw.direction).trim() !== ''
    ? String(raw.direction).trim().toUpperCase()
    : defaultDirection;
  if (!VALID_FLIGHT_DIRECTIONS.includes(rawDir) && strict) {
    throw ApiError.badRequest(`${segNameAz} üçün uçuş istiqaməti (direction) düzgün deyil.`);
  }
  const direction = VALID_FLIGHT_DIRECTIONS.includes(rawDir) ? rawDir : defaultDirection;

  const airline = raw.airline !== undefined && raw.airline !== null ? String(raw.airline).trim() : '';
  if (!airline && strict) {
    throw ApiError.badRequest(`${segNameAz} üçün aviaşirkət (airline) daxil edilməlidir.`);
  }

  const departureDate = parseStrictFlightYmd(raw.departureDate, `${segNameAz} uçuş tarixi`, strict);
  if (!departureDate && strict) {
    throw ApiError.badRequest(`${segNameAz} üçün uçuş tarixi (departureDate) daxil edilməlidir.`);
  }

  const departureTime = parseStrictFlightHm(raw.departureTime, `${segNameAz} uçuş saatı`, strict);
  if (!departureTime && strict) {
    throw ApiError.badRequest(`${segNameAz} üçün uçuş saatı (departureTime) daxil edilməlidir.`);
  }

  const arrivalDate = parseStrictFlightYmd(raw.arrivalDate, `${segNameAz} eniş tarixi`, strict);
  if (arrivalDate && departureDate && arrivalDate < departureDate && strict) {
    throw ApiError.badRequest(`${segNameAz} üçün eniş tarixi uçuş tarixindən əvvəl ola bilməz.`);
  }

  const arrivalTime = parseStrictFlightHm(raw.arrivalTime, `${segNameAz} eniş saatı`, strict);
  if (!arrivalTime && strict) {
    throw ApiError.badRequest(`${segNameAz} üçün eniş saatı (arrivalTime) daxil edilməlidir.`);
  }

  const durationMinutes = parseFlightDurationMinutes(raw.durationMinutes, `${segNameAz} uçuş müddəti`, strict);
  if (durationMinutes === null && strict) {
    throw ApiError.badRequest(`${segNameAz} üçün uçuş müddəti (durationMinutes) 15 ilə 2880 dəqiqə arasında olmalıdır.`);
  }

  const id = raw.id !== undefined && raw.id !== null && String(raw.id).trim() !== ''
    ? String(raw.id).trim()
    : defaultId;
  const label = raw.label !== undefined && raw.label !== null && String(raw.label).trim() !== ''
    ? String(raw.label).trim()
    : defaultLabel;
  const flightNumber = raw.flightNumber !== undefined && raw.flightNumber !== null
    ? String(raw.flightNumber).trim()
    : '';
  const notes = raw.notes !== undefined && raw.notes !== null
    ? String(raw.notes).trim()
    : '';

  return {
    id,
    direction,
    label,
    airline,
    flightNumber,
    departureDate: departureDate || '',
    departureTime: departureTime || '',
    arrivalDate: arrivalDate || null,
    arrivalTime: arrivalTime || '',
    durationMinutes: durationMinutes ?? null,
    notes
  };
}

export function normalizeFlightDetailsInput(input, { strict = true, defaultFlightIncluded = false } = {}) {
  if (input === undefined || input === null) return null;

  let parsed = input;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return null;
    try {
      parsed = JSON.parse(trimmed);
      if (typeof parsed === 'string') {
        parsed = JSON.parse(parsed.trim());
      }
    } catch {
      if (strict) {
        throw ApiError.badRequest('Uçuş məlumatları (flightDetails) düzgün JSON formatında deyil.');
      }
      return null;
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    if (strict) {
      throw ApiError.badRequest('Uçuş məlumatları (flightDetails) obyekt formatında olmalıdır.');
    }
    return null;
  }

  if (strict && defaultFlightIncluded) {
    if (!parsed.outbound || typeof parsed.outbound !== 'object' || Array.isArray(parsed.outbound)) {
      throw ApiError.badRequest('Gediş uçuşu (outbound) məlumatları daxil edilməlidir.');
    }
    if (!parsed.return || typeof parsed.return !== 'object' || Array.isArray(parsed.return)) {
      throw ApiError.badRequest('Dönüş uçuşu (return) məlumatları daxil edilməlidir.');
    }
  }

  const outbound = parsed.outbound
    ? normalizeFlightSegment(parsed.outbound, {
        defaultId: 'outbound',
        defaultDirection: 'OUTBOUND',
        defaultLabel: 'Gediş uçuşu',
        segNameAz: 'Gediş uçuşu',
        strict
      })
    : null;

  const returnSeg = parsed.return
    ? normalizeFlightSegment(parsed.return, {
        defaultId: 'return',
        defaultDirection: 'RETURN',
        defaultLabel: 'Dönüş uçuşu',
        segNameAz: 'Dönüş uçuşu',
        strict
      })
    : null;

  let additionalFlights = [];
  if (parsed.additionalFlights !== undefined && parsed.additionalFlights !== null) {
    if (!Array.isArray(parsed.additionalFlights)) {
      if (strict) {
        throw ApiError.badRequest('Əlavə uçuşlar (additionalFlights) siyahı formatında olmalıdır.');
      }
    } else {
      additionalFlights = parsed.additionalFlights
        .map((seg, idx) =>
          normalizeFlightSegment(seg, {
            defaultId: `flight_${idx + 1}`,
            defaultDirection: 'OTHER',
            defaultLabel: `Əlavə uçuş ${idx + 1}`,
            segNameAz: `${idx + 1}-ci əlavə uçuş`,
            strict
          })
        )
        .filter(Boolean);
    }
  }

  if (!outbound && !returnSeg && additionalFlights.length === 0) {
    return null;
  }

  return {
    outbound,
    return: returnSeg,
    additionalFlights
  };
}

function syncCoordinateFieldPair(body, primaryKey, aliasKey, label, min, max) {
  const hasPrimary = body[primaryKey] !== undefined;
  const hasAlias = body[aliasKey] !== undefined;
  if (!hasPrimary && !hasAlias) return;

  const raw = hasPrimary ? body[primaryKey] : body[aliasKey];
  if (raw === null || (typeof raw === 'string' && raw.trim() === '')) {
    body[primaryKey] = null;
    body[aliasKey] = null;
    return;
  }

  if (typeof raw === 'boolean' || typeof raw === 'object') {
    throw ApiError.badRequest(`${label} düzgün ədədi koordinat olmalıdır.`);
  }

  const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(num) || num < min || num > max) {
    throw ApiError.badRequest(`${label} [${min}, ${max}] aralığında olmalıdır.`);
  }

  body[primaryKey] = num;
  body[aliasKey] = num;
}

function parseOptionalItemCoord(raw, min, max) {
  if (raw === undefined || raw === null || typeof raw === 'boolean' || typeof raw === 'object') {
    return null;
  }
  if (typeof raw === 'string' && raw.trim() === '') {
    return null;
  }
  const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(num) || num < min || num > max) {
    return null;
  }
  return num;
}

function normalizeItineraryOnBody(body) {
  if (body.itinerary === undefined) return;

  const raw = body.itinerary;
  if (raw === null || (typeof raw === 'string' && raw.trim() === '')) {
    body.itinerary = [];
    return;
  }

  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw.trim());
      if (typeof parsed === 'string') {
        parsed = JSON.parse(parsed.trim());
      }
    } catch {
      throw ApiError.badRequest('Marşrut proqramı (itinerary) düzgün JSON formatında deyil.');
    }
  }

  if (!Array.isArray(parsed)) {
    throw ApiError.badRequest('Marşrut proqramı (itinerary) siyahı formatında olmalıdır.');
  }

  const normalized = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;

    const rawDay = Number(item.day);
    const day = Number.isFinite(rawDay) && rawDay >= 1 ? Math.trunc(rawDay) : 1;
    const time = item.time !== undefined && item.time !== null ? String(item.time).trim() : '';
    const title = item.title !== undefined && item.title !== null ? String(item.title).trim() : '';
    const description = item.description !== undefined && item.description !== null ? String(item.description).trim() : '';

    const entry = { day, time, title, description };

    if (item.id !== undefined && item.id !== null && String(item.id).trim() !== '') {
      entry.id = String(item.id).trim();
    }

    const rawRegionCode = item.regionCode !== undefined && item.regionCode !== null ? String(item.regionCode).trim() : '';
    const rawRegionName = item.regionName !== undefined && item.regionName !== null ? String(item.regionName).trim() : '';
    const matchedRegion = findAzRegion(rawRegionCode || rawRegionName);

    if (rawRegionCode) {
      entry.regionCode = matchedRegion ? matchedRegion.code : rawRegionCode;
    } else if (matchedRegion) {
      entry.regionCode = matchedRegion.code;
    }

    if (rawRegionName) {
      entry.regionName = rawRegionName;
    } else if (matchedRegion) {
      entry.regionName = matchedRegion.nameAz;
    }

    const itemLat = parseOptionalItemCoord(item.lat, -90, 90);
    const itemLng = parseOptionalItemCoord(item.lng, -180, 180);
    if (itemLat !== null) {
      entry.lat = itemLat;
    } else if (item.lat === undefined && matchedRegion?.lat !== undefined && (rawRegionCode || rawRegionName)) {
      entry.lat = matchedRegion.lat;
    }
    if (itemLng !== null) {
      entry.lng = itemLng;
    } else if (item.lng === undefined && matchedRegion?.lng !== undefined && (rawRegionCode || rawRegionName)) {
      entry.lng = matchedRegion.lng;
    }

    normalized.push(entry);
  }

  body.itinerary = normalized;
}

export const validateTour = (req, res, next) => {
  // Normalize frontend vs backend field names
  if (req.body.price === undefined && hasProvidedValue(req.body.basePrice)) {
    req.body.price = parseFloat(req.body.basePrice);
  }
  if (req.body.maxParticipants === undefined && req.body.capacity !== undefined) {
    req.body.maxParticipants = parseInt(req.body.capacity, 10);
  }
  if (!req.body.meetingPointAddress && req.body.meetingPoint) {
    req.body.meetingPointAddress = req.body.meetingPoint;
  }
  if (!req.body.transportType && req.body.busType) {
    req.body.transportType = req.body.busType;
  }

  normalizeRegionsOnBody(req.body, { isCreate: true });

  if (req.body.type === 'DOMESTIC') {
    const rawCap = hasProvidedValue(req.body.busCapacity)
      ? req.body.busCapacity
      : (hasProvidedValue(req.body.capacity)
        ? req.body.capacity
        : (hasProvidedValue(req.body.maxParticipants) ? req.body.maxParticipants : undefined));

    try {
      const explicitCap = rawCap !== undefined ? parseStrictBusCapacity(rawCap) : null;
      const spec = resolveVehicleSpec(req.body.transportType || req.body.busType, explicitCap);
      req.body.transportType = spec.code;
      req.body.busType = spec.code;

      const busCap = explicitCap ?? spec.defaultCapacity;
      parseStrictBusCapacity(busCap);
      req.body.busCapacity = busCap;

      const holds = req.body.vendorHoldSeats !== undefined
        ? normalizeVendorHoldSeats(req.body.vendorHoldSeats, { maxCapacity: busCap, strict: true })
        : [];
      const sellable = busCap - holds.length;
      if (sellable <= 0) {
        return next(ApiError.badRequest('Satışa çıxarıla bilən oturacaq sayı ən azı 1 olmalıdır.'));
      }

      req.body.vendorHoldSeats = holds;
      req.body.maxParticipants = sellable;
    } catch (err) {
      return next(err);
    }
  }

  if (req.body.type === 'FOREIGN') {
    if (req.body.meetingPointAddress === '') {
      req.body.meetingPointAddress = null;
    }
    if (req.body.hasVisaSupport === undefined) {
      req.body.hasVisaSupport = false;
    }

    try {
      const hasHotelOptionsInput =
        req.body.hotelOptions !== undefined &&
        req.body.hotelOptions !== null &&
        !(typeof req.body.hotelOptions === 'string' && req.body.hotelOptions.trim() === '');

      if (hasHotelOptionsInput) {
        const normalizedHotels = normalizeHotelOptionsInput(req.body.hotelOptions);
        req.body.hotelOptions = normalizedHotels;
        req.body.price = Math.min(...normalizedHotels.map((h) => h.price));
        req.body.hotelName = normalizedHotels[0].hotelName;
        req.body.hotelCategory = normalizedHotels[0].hotelCategory;
      } else {
        req.body.hotelOptions = null;
      }

      req.body.intercityTransfers = req.body.intercityTransfers !== undefined
        ? normalizeIntercityTransfersInput(req.body.intercityTransfers)
        : [];
    } catch (err) {
      return next(err);
    }

    if (!req.body.hotelName) {
      req.body.hotelName = req.body.destinationCountry || 'Standart Otel';
    }

    const primaryCountry = req.body.destinationCountry || req.body.hotelName || '';
    req.body.additionalCountries = req.body.additionalCountries !== undefined
      ? normalizeAdditionalCountries(req.body.additionalCountries, primaryCountry)
      : [];

    const flightIncluded = !!(req.body.flightIncluded ?? req.body.hasFlight);
    try {
      if (req.body.flightDetails !== undefined) {
        req.body.flightDetails = flightIncluded
          ? normalizeFlightDetailsInput(req.body.flightDetails, {
              strict: true,
              defaultFlightIncluded: true
            })
          : null;
      } else {
        req.body.flightDetails = null;
      }
    } catch (err) {
      return next(err);
    }
  } else if (req.body.type === 'DOMESTIC') {
    req.body.additionalCountries = [];
    req.body.flightDetails = null;
    req.body.hotelOptions = null;
    req.body.intercityTransfers = null;
  }

  try {
    syncCoordinateFieldPair(req.body, 'meetingPointLat', 'meetingLat', 'Toplanış enliyi (latitude)', -90, 90);
    syncCoordinateFieldPair(req.body, 'meetingPointLng', 'meetingLng', 'Toplanış uzunluğu (longitude)', -180, 180);
    normalizeItineraryOnBody(req.body);

    const isBatchRequest = req.path === '/batch' || req.originalUrl?.endsWith('/batch');
    if (req.body.departureDates !== undefined || isBatchRequest) {
      if (req.body.departureDates === undefined) {
        throw ApiError.badRequest('Toplu tur yaratmaq üçün departureDates siyahısı tələb olunur.');
      }
      const normalizedDepartures = normalizeDepartureDatesInput(req.body.departureDates);
      req.body.departureDates = normalizedDepartures;
      if (!hasProvidedValue(req.body.startDate)) {
        req.body.startDate = normalizedDepartures[0].startDate;
      }
    }
  } catch (err) {
    return next(err);
  }

  const requestedPricingMode = String(req.body.pricingMode || 'SINGLE').trim().toUpperCase();
  if (req.body.type === 'DOMESTIC' && requestedPricingMode === 'PACKAGES') {
    try {
      const normalizedPackages = normalizePackagesForWrite(req.body.packages);
      req.body.pricingMode = 'PACKAGES';
      req.body.packages = normalizedPackages;
      req.body.price = Math.min(...normalizedPackages.map((p) => p.price));
    } catch (err) {
      return next(err);
    }
  } else {
    req.body.pricingMode = 'SINGLE';
    if (req.body.packages !== undefined) {
      req.body.packages = null;
    }
  }

  const { type, title, price, maxParticipants, startDate } = req.body;

  const missing = [];
  if (!type) missing.push('Tur növü (type)');
  if (!title || !String(title).trim()) missing.push('Turun Başlığı (title)');
  if (!hasProvidedValue(price) || isNaN(Number(price))) missing.push('Qiymət (price)');
  if (!maxParticipants || isNaN(maxParticipants)) missing.push('Maksimum iştirakçı sayı (maxParticipants)');
  if (!startDate) missing.push('Başlama tarixi (startDate)');

  if (missing.length > 0) {
    return next(ApiError.badRequest(`Aşağıdakı vacib sahələr doldurulmalıdır: ${missing.join(', ')}`));
  }

  if (type !== 'DOMESTIC' && type !== 'FOREIGN') {
    return next(ApiError.badRequest("Tur növü yalnız 'DOMESTIC' və ya 'FOREIGN' ola bilər."));
  }

  next();
};

export const validateTourUpdate = (req, res, next) => {
  if (req.body.price === undefined && req.body.basePrice !== undefined) {
    req.body.price = req.body.basePrice;
  }
  if (req.body.maxParticipants === undefined && req.body.capacity !== undefined) {
    req.body.maxParticipants = req.body.capacity;
  }
  if (!req.body.transportType && req.body.busType) {
    req.body.transportType = req.body.busType;
  }
  if (req.body.meetingPointAddress === undefined && req.body.meetingPoint !== undefined) {
    req.body.meetingPointAddress = req.body.meetingPoint;
  }
  if (req.body.type && req.body.type !== 'DOMESTIC' && req.body.type !== 'FOREIGN') {
    return next(ApiError.badRequest("Tur növü yalnız 'DOMESTIC' və ya 'FOREIGN' ola bilər."));
  }

  normalizeRegionsOnBody(req.body, { isCreate: false });

  try {
    syncCoordinateFieldPair(req.body, 'meetingPointLat', 'meetingLat', 'Toplanış enliyi (latitude)', -90, 90);
    syncCoordinateFieldPair(req.body, 'meetingPointLng', 'meetingLng', 'Toplanış uzunluğu (longitude)', -180, 180);
    normalizeItineraryOnBody(req.body);

    if (req.body.type !== 'FOREIGN') {
      const hasBusCapacity = hasProvidedValue(req.body.busCapacity);
      const hasDomesticCapacity = req.body.type === 'DOMESTIC' && hasProvidedValue(req.body.capacity);

      if (hasBusCapacity) {
        req.body.busCapacity = parseStrictBusCapacity(req.body.busCapacity);
      } else if (hasDomesticCapacity) {
        req.body.busCapacity = parseStrictBusCapacity(req.body.capacity);
      }

      const rawTransport = hasProvidedValue(req.body.transportType)
        ? req.body.transportType
        : (hasProvidedValue(req.body.busType) ? req.body.busType : null);

      if (rawTransport !== null) {
        const spec = resolveVehicleSpec(
          rawTransport,
          hasProvidedValue(req.body.busCapacity)
            ? req.body.busCapacity
            : (hasProvidedValue(req.body.capacity) ? req.body.capacity : null)
        );
        req.body.transportType = spec.code;
        req.body.busType = spec.code;
      }

      if (req.body.vendorHoldSeats !== undefined) {
        const maxCap = Number.isInteger(req.body.busCapacity) ? req.body.busCapacity : 80;
        const holds = normalizeVendorHoldSeats(req.body.vendorHoldSeats, {
          maxCapacity: maxCap,
          strict: true
        });
        if (Number.isInteger(req.body.busCapacity) && req.body.busCapacity - holds.length <= 0) {
          return next(ApiError.badRequest('Satışa çıxarıla bilən oturacaq sayı ən azı 1 olmalıdır.'));
        }
        req.body.vendorHoldSeats = holds;
        if (Number.isInteger(req.body.busCapacity)) {
          req.body.maxParticipants = req.body.busCapacity - holds.length;
        }
      }
    }

    if (req.body.type === 'DOMESTIC') {
      if (req.body.additionalCountries !== undefined) {
        req.body.additionalCountries = [];
      }
      if (req.body.flightDetails !== undefined) {
        req.body.flightDetails = null;
      }
      if (req.body.hotelOptions !== undefined) {
        req.body.hotelOptions = null;
      }
      if (req.body.intercityTransfers !== undefined) {
        req.body.intercityTransfers = null;
      }
    } else {
      if (req.body.type === 'FOREIGN' && req.body.meetingPointAddress === '') {
        req.body.meetingPointAddress = null;
      }
      if (req.body.hotelOptions !== undefined) {
        if (
          req.body.hotelOptions === null ||
          (typeof req.body.hotelOptions === 'string' && req.body.hotelOptions.trim() === '')
        ) {
          req.body.hotelOptions = null;
        } else {
          const normalizedHotels = normalizeHotelOptionsInput(req.body.hotelOptions);
          req.body.hotelOptions = normalizedHotels;
          req.body.price = Math.min(...normalizedHotels.map((h) => h.price));
          if (!hasProvidedValue(req.body.hotelName)) {
            req.body.hotelName = normalizedHotels[0].hotelName;
          }
          if (!hasProvidedValue(req.body.hotelCategory)) {
            req.body.hotelCategory = normalizedHotels[0].hotelCategory;
          }
        }
      }
      if (req.body.intercityTransfers !== undefined) {
        if (
          req.body.intercityTransfers === null ||
          (typeof req.body.intercityTransfers === 'string' && req.body.intercityTransfers.trim() === '')
        ) {
          req.body.intercityTransfers = [];
        } else {
          req.body.intercityTransfers = normalizeIntercityTransfersInput(req.body.intercityTransfers);
        }
      }
      if (req.body.additionalCountries !== undefined) {
        req.body.additionalCountries = normalizeAdditionalCountries(
          req.body.additionalCountries,
          req.body.destinationCountry || req.body.hotelName || ''
        );
      }
      if (req.body.flightDetails !== undefined) {
        const hasFlightFlag = req.body.flightIncluded !== undefined || req.body.hasFlight !== undefined;
        const flightIncludedFlag = hasFlightFlag
          ? !!(req.body.flightIncluded ?? req.body.hasFlight)
          : true;

        if (hasFlightFlag && !flightIncludedFlag) {
          req.body.flightDetails = null;
        } else {
          req.body.flightDetails = normalizeFlightDetailsInput(req.body.flightDetails, {
            strict: true,
            defaultFlightIncluded: flightIncludedFlag
          });
        }
      }
    }
  } catch (err) {
    return next(err);
  }

  const hasPricingMode = req.body.pricingMode !== undefined;
  const hasPackages = req.body.packages !== undefined;
  const hasExplicitPrice =
    req.body.price !== undefined &&
    req.body.price !== null &&
    req.body.price !== '';

  if (hasPricingMode || hasPackages) {
    if (req.body.type === 'FOREIGN') {
      req.body.pricingMode = 'SINGLE';
      req.body.packages = null;
    } else {
      const requestedMode = hasPricingMode
        ? String(req.body.pricingMode || 'SINGLE').trim().toUpperCase()
        : (req.body.packages === null ? 'SINGLE' : 'PACKAGES');

      if (requestedMode !== 'PACKAGES') {
        req.body.pricingMode = 'SINGLE';
        req.body.packages = null;
      } else {
        req.body.pricingMode = 'PACKAGES';
        if (req.body.packages !== undefined) {
          try {
            const normalizedPackages = normalizePackagesForWrite(req.body.packages);
            req.body.packages = normalizedPackages;
            if (!hasExplicitPrice) {
              req.body.price = Math.min(...normalizedPackages.map((p) => p.price));
            }
          } catch (err) {
            return next(err);
          }
        }
      }
    }
  }

  next();
};

export default validateTour;
