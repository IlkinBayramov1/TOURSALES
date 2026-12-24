import {
  findAzRegion,
  formatTourRouteText,
  formatVehicleDisplayName,
  getAzRegionLabel,
  getTourRouteRegionLabels,
  resolveVehicleSpec,
  type FlightSegment,
  type FlightSegmentDirection,
  type ForeignHotelOption,
  type TourFlightDetails,
  type TourPackage,
  type TourPricingMode,
  type TourRouteStop,
  type TourTransferItem,
  type VehicleSeatLayout,
  type VehicleSpec,
  type VendorHoldSeatItem,
} from '@toursales/types';
import { adminAxiosClient } from '../../shared/api/adminAxiosClient';
import { ADMIN_ENDPOINTS } from '../../shared/api/adminEndpoints';
import { formatCurrency } from '../../shared/utils/errorUtils';

export interface AdminPassengerItem {
  seatNumber: number;
  fullName: string;
  phone?: string;
  finCode?: string;
  isCheckedIn?: boolean;
}

export interface AdminBookingTransaction {
  id: string;
  type: string;
  amount: number;
  commission?: number | null;
  netAmount?: number | null;
  status: string;
  description?: string | null;
  createdAt: string;
}

export interface AdminTourItem {
  id: string;
  title: string;
  type?: 'DOMESTIC' | 'FOREIGN' | string;
  destination?: string;
  destinationCountry?: string;
  additionalCountries?: string[];
  allCountries?: string[];
  region?: string;
  regions?: string[];
  routeStops?: TourRouteStop[];
  city?: string;
  category?: string;
  price: number;
  dynamicPrice?: number;
  pricingMode?: TourPricingMode;
  packages?: TourPackage[];
  minPrice?: number;
  maxPrice?: number;
  currency?: string;
  status: string;
  startDate?: string;
  endDate?: string | null;
  durationDays?: number;
  images?: string[];
  description?: string;
  meetingPoint?: string;
  meetingPointAddress?: string;
  meetingLat?: number | null;
  meetingLng?: number | null;
  meetingPointLat?: number | null;
  meetingPointLng?: number | null;
  hotelName?: string;
  hotelCategory?: string;
  mealPlan?: string | null;
  hotelOptions?: ForeignHotelOption[];
  intercityTransfers?: TourTransferItem[];
  flightIncluded?: boolean;
  flightDetails?: TourFlightDetails | null;
  passportVisaRequired?: boolean;
  transportType?: string;
  busType?: string;
  vehicleLabel?: string;
  seatLayout?: VehicleSeatLayout;
  busCapacity?: number;
  capacity?: number;
  sellableCapacity?: number;
  maxParticipants?: number;
  vendorHoldCount?: number;
  vendorHoldSeats?: VendorHoldSeatItem[];
  soldSeats?: number;
  availableSeats?: number;
  seriesId?: string | null;
  inclusions?: string[];
  exclusions?: string[];
  itinerary?: Array<Record<string, any> | string>;
  driverName?: string | null;
  driverPhone?: string | null;
  busPlateNumber?: string | null;
  departureNotes?: string | null;
  allowInstallments?: boolean;
  maxInstallmentMonths?: number;
  allowDeposit?: boolean;
  depositPercentage?: number;
  depositDueDaysBefore?: number;
  guide?: {
    id: string;
    name?: string;
    email?: string;
    phoneNumber?: string;
    agencyRole?: string;
  } | null;
  company?: {
    id: string;
    name: string;
    legalName?: string;
    logoUrl?: string | null;
    rating?: number;
    phoneNumber?: string;
    email?: string;
    city?: string;
    voen?: string;
    isVerified?: boolean;
  };
  companyName?: string;
  createdAt?: string;
}

export interface AdminBookingItem {
  id: string;
  bookingCode?: string;
  bookingNumber?: string;
  status: string;
  totalPrice: number;
  totalAmount?: number;
  paidAmount: number;
  remainingAmount: number;
  paymentStatus: string;
  paymentType: string;
  busSeatNumber: string | null;
  seats: number;
  passengerName?: string;
  passengerSurname?: string;
  passengerPassport?: string;
  contactEmail?: string;
  contactNumber?: string;
  bookingChannel?: string;
  qrToken?: string | null;
  isCheckedIn?: boolean;
  checkedInAt?: string | null;
  depositDueDate?: string | null;
  depositPaidAt?: string | null;
  balancePaidAt?: string | null;
  installmentMonths?: number;
  installmentCardType?: string | null;
  currency?: string;
  guestsCount?: number;
  passengerCount?: number;
  passengers?: AdminPassengerItem[];
  documents?: string[];
  transactions?: AdminBookingTransaction[];
  promoCode?: string | null;
  discountAmount?: number;
  packageId?: string | null;
  packageName?: string | null;
  packageUnitPrice?: number | null;
  packageInclusions?: string[];
  createdAt: string;
  bookingDate?: string;
  user?: { id: string; name?: string; email?: string; phoneNumber?: string } | null;
  tour?: {
    id: string;
    title?: string;
    type?: string;
    startDate?: string;
    endDate?: string | null;
    meetingPointAddress?: string;
    busPlateNumber?: string;
    driverName?: string;
    driverPhone?: string;
    departureNotes?: string;
    guide?: { id: string; name?: string; email?: string; phoneNumber?: string } | null;
  } | null;
  company?: {
    id: string;
    name?: string;
    legalName?: string;
    logoUrl?: string | null;
    phoneNumber?: string;
    email?: string;
    voen?: string;
  } | null;
}

export interface AdminTourManifestRow {
  seatNumber: number;
  fullName: string;
  phone?: string;
  finCode?: string;
  isCheckedIn?: boolean;
  bookingId?: string | null;
  bookingStatus?: string;
  paymentStatus?: string | null;
  userId?: string | null;
  isVendorHold?: boolean;
  holdReason?: string;
}

export interface AdminSeatCell {
  seatNumber: number;
  row: number;
  column: number;
  side?: 'LEFT' | 'RIGHT' | string;
  status: 'AVAILABLE' | 'BOOKED' | 'LOCKED';
  isVendorHold?: boolean;
  holdReason?: string | null;
  occupant?: {
    bookingId: string;
    bookingStatus: string;
    paymentStatus: string;
    fullName: string;
    phone?: string;
    finCode?: string;
    isCheckedIn?: boolean;
  };
}

export interface AdminTourDetailResponse {
  tour: AdminTourItem;
  bookings: AdminBookingItem[];
  manifest: AdminTourManifestRow[];
  seatMatrix: {
    tourId: string;
    busCapacity: number;
    totalSeats: number;
    sellableCapacity: number;
    vendorHoldCount: number;
    availableSeats: number;
    busType: string;
    transportType?: string;
    vehicleLabel?: string;
    seatLayout?: VehicleSeatLayout;
    seats: AdminSeatCell[];
  } | null;
  stats: {
    totalBookingsCount: number;
    confirmedCount: number;
    partialCount: number;
    pendingCount: number;
    cancelledCount: number;
    totalRevenue: number;
    paidTotal: number;
    remainingTotal: number;
    checkedInPassengers: number;
    totalConfirmedPassengers: number;
  };
}

export interface TourPriceRangeInfo {
  isPackages: boolean;
  packageCount: number;
  packages: TourPackage[];
  min: number;
  max: number;
}

export function parseStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item ?? '').trim()).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item ?? '').trim()).filter(Boolean);
      }
    } catch {
      return [];
    }
  }
  return [];
}

export function parseTourPackages(raw: unknown): TourPackage[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        list = parsed;
      }
    } catch {
      return [];
    }
  }

  return list
    .filter((item): item is Record<string, any> => Boolean(item) && typeof item === 'object')
    .map((item, idx) => {
      const priceNum = Number(item.price ?? 0);
      const rawDynamic = item.dynamicPrice;
      const dynamicNum =
        rawDynamic !== undefined && rawDynamic !== null && rawDynamic !== '' && Number.isFinite(Number(rawDynamic))
          ? Number(rawDynamic)
          : undefined;
      const sortNum =
        item.sortOrder !== undefined && item.sortOrder !== null && Number.isFinite(Number(item.sortOrder))
          ? Number(item.sortOrder)
          : idx;

      return {
        id: String(item.id || `PKG-${idx + 1}`),
        name: String(item.name || '').trim(),
        price: Number.isFinite(priceNum) ? priceNum : 0,
        ...(dynamicNum !== undefined ? { dynamicPrice: dynamicNum } : {}),
        inclusions: parseStringArray(item.inclusions),
        sortOrder: sortNum,
      };
    })
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

export function getTourPriceRange(tour: {
  price?: number | string | null;
  dynamicPrice?: number | string | null;
  pricingMode?: string | null;
  packages?: unknown;
  minPrice?: number | string | null;
  maxPrice?: number | string | null;
}): TourPriceRangeInfo {
  const packages = parseTourPackages(tour.packages);
  const isPackages =
    String(tour.pricingMode || 'SINGLE').toUpperCase() === 'PACKAGES' &&
    packages.length > 0;

  if (isPackages) {
    const pkgPrices = packages
      .map((p) => Number(p.dynamicPrice ?? p.price))
      .filter((n) => Number.isFinite(n));
    const fallbackPrice = Number(tour.dynamicPrice ?? tour.price ?? 0);
    const computedMin = pkgPrices.length > 0 ? Math.min(...pkgPrices) : fallbackPrice;
    const computedMax = pkgPrices.length > 0 ? Math.max(...pkgPrices) : fallbackPrice;
    const rawMin =
      tour.minPrice !== undefined &&
      tour.minPrice !== null &&
      tour.minPrice !== '' &&
      Number.isFinite(Number(tour.minPrice))
        ? Number(tour.minPrice)
        : computedMin;
    const rawMax =
      tour.maxPrice !== undefined &&
      tour.maxPrice !== null &&
      tour.maxPrice !== '' &&
      Number.isFinite(Number(tour.maxPrice))
        ? Number(tour.maxPrice)
        : computedMax;

    return {
      isPackages: true,
      packageCount: packages.length,
      packages,
      min: Math.min(rawMin, rawMax),
      max: Math.max(rawMin, rawMax),
    };
  }

  const single = Number(tour.dynamicPrice ?? tour.price ?? 0);
  const safeSingle = Number.isFinite(single) ? single : 0;
  return {
    isPackages: false,
    packageCount: packages.length,
    packages,
    min: safeSingle,
    max: safeSingle,
  };
}

export function formatTourPriceRange(min: number, max: number, currency = 'AZN'): string {
  const safeMin = Number.isFinite(min) ? min : 0;
  const safeMax = Number.isFinite(max) ? max : 0;
  if (safeMin === safeMax) {
    return formatCurrency(safeMin, currency);
  }
  const formatBound = (val: number) =>
    val.toLocaleString('az-AZ', {
      minimumFractionDigits: Number.isInteger(val) ? 0 : 2,
      maximumFractionDigits: 2,
    });
  return `${formatBound(safeMin)} - ${formatBound(safeMax)} ${currency}`;
}

function parseOptionalCoordinate(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

export function normalizeRouteStops(raw: unknown): TourRouteStop[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        list = parsed;
      }
    } catch {
      return [];
    }
  }

  return list
    .filter((item): item is Record<string, any> => Boolean(item) && typeof item === 'object')
    .map((item, idx) => {
      const rawCodeOrName = String(item.code || item.name || item.label || '').trim();
      const meta = findAzRegion(rawCodeOrName);
      const code = String(item.code || meta?.code || item.name || '').trim();
      const name = String(item.name || meta?.nameAz || item.code || '').trim();
      const label = String(item.label || meta?.nameAz || getAzRegionLabel(code || name) || '').trim();
      const latNum = Number(item.lat ?? meta?.lat ?? 0);
      const lngNum = Number(item.lng ?? meta?.lng ?? 0);
      const sortNum = Number(item.sortOrder ?? idx);
      return {
        code: code || label,
        name: name || label || code,
        label: label || name || code,
        popularSpot: item.popularSpot ?? meta?.popularSpot ?? null,
        group: item.group ?? meta?.group ?? null,
        lat: Number.isFinite(latNum) ? latNum : 0,
        lng: Number.isFinite(lngNum) ? lngNum : 0,
        sortOrder: Number.isFinite(sortNum) ? sortNum : idx,
        ...(item.isKarabakh !== undefined || meta?.isKarabakh !== undefined
          ? { isKarabakh: Boolean(item.isKarabakh ?? meta?.isKarabakh) }
          : {}),
      };
    })
    .filter((stop) => Boolean(stop.label || stop.name || stop.code))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function normalizeTourRegions(rawRegions: unknown, routeStops: TourRouteStop[] = []): string[] {
  const items: string[] = [];
  const pushValue = (val: unknown) => {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed) items.push(trimmed);
    } else if (val && typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      const candidate = obj.code ?? obj.name ?? obj.label;
      if (typeof candidate === 'string' && candidate.trim()) {
        items.push(candidate.trim());
      }
    }
  };

  if (Array.isArray(rawRegions)) {
    rawRegions.forEach(pushValue);
  } else if (typeof rawRegions === 'string' && rawRegions.trim()) {
    try {
      const parsed = JSON.parse(rawRegions);
      if (Array.isArray(parsed)) {
        parsed.forEach(pushValue);
      } else {
        pushValue(rawRegions);
      }
    } catch {
      rawRegions.split(',').forEach(pushValue);
    }
  }

  if (items.length === 0 && routeStops.length > 0) {
    routeStops.forEach((stop) => {
      const candidate = stop.code || stop.name || stop.label;
      if (candidate) items.push(candidate);
    });
  }

  const seen = new Set<string>();
  return items.filter((item) => {
    const key = item.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function parseVendorHoldSeats(raw: unknown): VendorHoldSeatItem[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        list = parsed;
      }
    } catch {
      return [];
    }
  }

  const deduped = new Map<number, VendorHoldSeatItem>();
  for (const item of list) {
    const rawSeat =
      typeof item === 'object' && item !== null ? (item as Record<string, unknown>).seatNumber : item;
    const seatNumber = Number(rawSeat);
    if (!Number.isInteger(seatNumber) || seatNumber <= 0) continue;

    const obj = typeof item === 'object' && item !== null ? (item as Record<string, unknown>) : null;
    const reason = obj?.reason ? String(obj.reason).trim() : null;
    const userId =
      obj?.userId !== undefined && obj?.userId !== null && String(obj.userId).trim() !== ''
        ? String(obj.userId)
        : null;
    const lockedAt =
      obj?.lockedAt !== undefined && obj?.lockedAt !== null && String(obj.lockedAt).trim() !== ''
        ? String(obj.lockedAt)
        : null;

    deduped.set(seatNumber, {
      seatNumber,
      ...(reason ? { reason } : {}),
      ...(userId ? { userId } : {}),
      ...(lockedAt ? { lockedAt } : {}),
    });
  }

  return Array.from(deduped.values()).sort((a, b) => a.seatNumber - b.seatNumber);
}

function normalizeSeatLayout(raw: unknown): VehicleSeatLayout | undefined {
  let obj: Record<string, unknown> | null = null;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    obj = raw as Record<string, unknown>;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      }
    } catch {
      return undefined;
    }
  }
  if (!obj) return undefined;

  const leftCols = Number(obj.leftCols);
  const rightCols = Number(obj.rightCols);
  if (!Number.isFinite(leftCols) || !Number.isFinite(rightCols) || leftCols < 1 || rightCols < 1) {
    return undefined;
  }
  const perRowRaw = Number(obj.perRow);
  const perRow =
    Number.isFinite(perRowRaw) && perRowRaw >= leftCols + rightCols ? perRowRaw : leftCols + rightCols;
  const code = typeof obj.code === 'string' && obj.code.trim() ? obj.code.trim() : `${leftCols}+${rightCols}`;
  const label = typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim() : `${code} Dəhlizli`;

  return {
    code,
    label,
    leftCols,
    rightCols,
    perRow,
  };
}

function parseItineraryItems(raw: unknown): Array<Record<string, any> | string> {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      return [];
    }
  }
  return [];
}

function normalizeCountryList(raw: unknown): string[] {
  const items: string[] = [];
  const pushItem = (val: unknown) => {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed) items.push(trimmed);
    } else if (val && typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      const candidate = obj.nameAz ?? obj.name ?? obj.label ?? obj.code;
      if (typeof candidate === 'string' && candidate.trim()) {
        items.push(candidate.trim());
      }
    }
  };

  if (Array.isArray(raw)) {
    raw.forEach(pushItem);
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach(pushItem);
      } else {
        pushItem(raw);
      }
    } catch {
      raw.split(',').forEach(pushItem);
    }
  }

  const seen = new Set<string>();
  return items.filter((item) => {
    const key = item.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const VALID_FLIGHT_DIRECTIONS = new Set<FlightSegmentDirection>([
  'OUTBOUND',
  'RETURN',
  'OUTBOUND_ALT',
  'RETURN_ALT',
  'CONNECTING',
  'OTHER',
]);

function normalizeFlightSegment(
  raw: unknown,
  fallbackDirection: FlightSegmentDirection,
  fallbackId: string
): FlightSegment | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const airline = typeof obj.airline === 'string' ? obj.airline.trim() : '';
  const flightNumber = typeof obj.flightNumber === 'string' ? obj.flightNumber.trim() : '';
  const departureDate = typeof obj.departureDate === 'string' ? obj.departureDate.trim() : '';
  const departureTime = typeof obj.departureTime === 'string' ? obj.departureTime.trim() : '';
  const arrivalDate = typeof obj.arrivalDate === 'string' ? obj.arrivalDate.trim() : '';
  const arrivalTime = typeof obj.arrivalTime === 'string' ? obj.arrivalTime.trim() : '';
  const label = typeof obj.label === 'string' ? obj.label.trim() : '';
  const notes = typeof obj.notes === 'string' ? obj.notes.trim() : '';
  const rawDuration = Number(obj.durationMinutes);
  const durationMinutes =
    Number.isFinite(rawDuration) && rawDuration > 0 ? Math.round(rawDuration) : 0;

  if (
    !airline &&
    !flightNumber &&
    !departureDate &&
    !departureTime &&
    !arrivalTime &&
    durationMinutes <= 0
  ) {
    return null;
  }

  const rawDir = String(obj.direction || fallbackDirection).toUpperCase() as FlightSegmentDirection;
  const direction = VALID_FLIGHT_DIRECTIONS.has(rawDir) ? rawDir : fallbackDirection;
  const id =
    typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : fallbackId;

  return {
    id,
    direction,
    ...(label ? { label } : {}),
    airline,
    ...(flightNumber ? { flightNumber } : {}),
    departureDate,
    departureTime,
    ...(arrivalDate ? { arrivalDate } : {}),
    arrivalTime,
    durationMinutes,
    ...(notes ? { notes } : {}),
  };
}

function createEmptyFlightSegment(direction: FlightSegmentDirection, id: string): FlightSegment {
  return {
    id,
    direction,
    airline: '',
    departureDate: '',
    departureTime: '',
    arrivalTime: '',
    durationMinutes: 0,
  };
}

function parseFlightDetails(raw: unknown): TourFlightDetails | null {
  let obj: Record<string, unknown> | null = null;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    obj = raw as Record<string, unknown>;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }
  if (!obj) return null;

  const outbound = normalizeFlightSegment(obj.outbound, 'OUTBOUND', 'outbound');
  const returnSeg = normalizeFlightSegment(obj.return, 'RETURN', 'return');
  const rawAdditional = Array.isArray(obj.additionalFlights) ? obj.additionalFlights : [];
  const additionalFlights = rawAdditional
    .map((item, idx) => normalizeFlightSegment(item, 'OTHER', `additional-${idx + 1}`))
    .filter((item): item is FlightSegment => Boolean(item));

  if (!outbound && !returnSeg && additionalFlights.length === 0) {
    return null;
  }

  return {
    outbound: outbound || createEmptyFlightSegment('OUTBOUND', 'outbound'),
    return: returnSeg || createEmptyFlightSegment('RETURN', 'return'),
    additionalFlights,
  };
}

function parseJsonArray(raw: unknown): unknown[] {
  if (Array.isArray(raw)) {
    return raw;
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    } catch {
      return [];
    }
  }
  return [];
}

function parseForeignHotelOptions(raw: unknown): ForeignHotelOption[] {
  const list = parseJsonArray(raw);
  return list
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && !Array.isArray(item))
    .map((item, idx) => {
      const hotelName = typeof item.hotelName === 'string' ? item.hotelName.trim() : '';
      const hotelCategory = typeof item.hotelCategory === 'string' ? item.hotelCategory.trim() : '';
      const priceNum = Number(item.price ?? 0);
      const price = Number.isFinite(priceNum) && priceNum >= 0 ? priceNum : 0;
      const mealPlan = typeof item.mealPlan === 'string' && item.mealPlan.trim() ? item.mealPlan.trim() : undefined;
      const notes = typeof item.notes === 'string' && item.notes.trim() ? item.notes.trim() : undefined;
      const rawSort = item.sortOrder;
      const sortOrder =
        rawSort !== undefined && rawSort !== null && rawSort !== '' && Number.isFinite(Number(rawSort))
          ? Number(rawSort)
          : idx;
      const id =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim()
          : `HOTEL-${idx + 1}`;

      return {
        id,
        hotelName,
        hotelCategory,
        price,
        ...(mealPlan ? { mealPlan } : {}),
        ...(notes ? { notes } : {}),
        sortOrder,
      };
    })
    .filter((hotel) => Boolean(hotel.hotelName || hotel.hotelCategory))
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

function parseIntercityTransfers(raw: unknown): TourTransferItem[] {
  const list = parseJsonArray(raw);
  return list
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && !Array.isArray(item))
    .map((item, idx) => {
      const id =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim()
          : `TRANSFER-${idx + 1}`;
      const transportType = typeof item.transportType === 'string' ? item.transportType.trim() : '';
      const fromLocation = typeof item.fromLocation === 'string' ? item.fromLocation.trim() : '';
      const toLocation = typeof item.toLocation === 'string' ? item.toLocation.trim() : '';
      const transferDate = typeof item.transferDate === 'string' ? item.transferDate.trim() : '';
      const transferTime = typeof item.transferTime === 'string' ? item.transferTime.trim() : '';
      const notes = typeof item.notes === 'string' && item.notes.trim() ? item.notes.trim() : undefined;

      return {
        id,
        transportType,
        fromLocation,
        toLocation,
        transferDate,
        transferTime,
        ...(notes ? { notes } : {}),
      };
    })
    .filter((tr) => Boolean(tr.transportType || tr.fromLocation || tr.toLocation));
}

export function formatAdminTourDestination(
  tour: Pick<
    AdminTourItem,
    | 'type'
    | 'destinationCountry'
    | 'additionalCountries'
    | 'allCountries'
    | 'region'
    | 'regions'
    | 'routeStops'
    | 'destination'
    | 'city'
  >,
  maxStops?: number
): string {
  if (tour.type === 'FOREIGN') {
    return (
      formatTourRouteText(tour, maxStops) ||
      tour.destinationCountry ||
      tour.region ||
      tour.destination ||
      tour.city ||
      '—'
    );
  }
  return formatTourRouteText(tour, maxStops) || tour.destination || tour.city || '—';
}

export function getTourSearchText(tour: Partial<AdminTourItem> & Record<string, any>): string {
  const routeStops = normalizeRouteStops(tour?.routeStops);
  const regions = normalizeTourRegions(tour?.regions, routeStops);
  const additionalCountries = normalizeCountryList(tour?.additionalCountries);
  const allCountries = normalizeCountryList(tour?.allCountries);
  const flightDetails = parseFlightDetails(tour?.flightDetails);
  const regionLabels = getTourRouteRegionLabels({
    type: tour?.type,
    destinationCountry: tour?.destinationCountry,
    additionalCountries,
    allCountries: allCountries.length > 0 ? allCountries : undefined,
    region: tour?.region,
    regions,
    routeStops,
  });

  const tokens = new Set<string>();
  const addToken = (val?: string | null) => {
    if (!val) return;
    const trimmed = String(val).trim();
    if (!trimmed) return;
    tokens.add(trimmed);
    const azLower = trimmed.toLocaleLowerCase('az-AZ');
    if (azLower !== trimmed) {
      tokens.add(azLower);
    }
  };

  [tour?.region, ...regions].forEach((r) => {
    if (!r) return;
    addToken(r);
    const meta = findAzRegion(r);
    if (meta) {
      addToken(meta.code);
      addToken(meta.nameAz);
    }
  });

  routeStops.forEach((stop) => {
    addToken(stop.code);
    addToken(stop.name);
    addToken(stop.label);
    const meta = findAzRegion(stop.code || stop.name || stop.label);
    if (meta) {
      addToken(meta.code);
      addToken(meta.nameAz);
    }
  });

  regionLabels.forEach((label) => addToken(label));
  additionalCountries.forEach((country) => addToken(country));
  allCountries.forEach((country) => addToken(country));
  if (flightDetails) {
    [flightDetails.outbound, flightDetails.return, ...flightDetails.additionalFlights].forEach((seg) => {
      addToken(seg.airline);
      addToken(seg.flightNumber);
    });
  }

  return [
    tour?.id,
    tour?.title,
    tour?.name,
    tour?.destinationCountry,
    tour?.destination,
    tour?.city,
    tour?.category,
    tour?.company?.name,
    tour?.companyName,
    ...Array.from(tokens),
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Resolves a vehicle display label dynamically from sellable capacity while upgrading stale
 * static catalog labels (e.g. "Mercedes Sprinter (18 Yer)" when 1 seat is held -> 17 Yer).
 */
export function resolveAdminVehicleLabel(
  rawLabel: unknown,
  spec: VehicleSpec,
  busCap: number,
  sellableCapacity: number,
  short = true
): string {
  const effectiveCap = Number.isFinite(Number(sellableCapacity))
    ? Math.max(0, Number(sellableCapacity))
    : busCap;
  const dynamicLabel = formatVehicleDisplayName(spec, effectiveCap, short);
  const trimmed = typeof rawLabel === 'string' ? rawLabel.trim() : '';
  if (!trimmed) {
    return dynamicLabel;
  }

  const dynamicAlt = formatVehicleDisplayName(spec, effectiveCap, !short);
  if (trimmed === dynamicLabel || trimmed === dynamicAlt) {
    return trimmed;
  }

  const physicalCap = Number.isFinite(Number(busCap))
    ? Math.max(0, Number(busCap))
    : spec.defaultCapacity;
  const staleLabels = new Set([
    spec.name,
    spec.shortLabel,
    formatVehicleDisplayName(spec, physicalCap, false),
    formatVehicleDisplayName(spec, physicalCap, true),
  ]);

  return staleLabels.has(trimmed) ? dynamicLabel : trimmed;
}

export function normalizeTour(t: any): AdminTourItem {
  const pricingMode: TourPricingMode =
    String(t?.pricingMode || 'SINGLE').toUpperCase() === 'PACKAGES' ? 'PACKAGES' : 'SINGLE';
  const packages = parseTourPackages(t?.packages);
  const price = Number(t?.price ?? t?.basePrice ?? 0);
  const dynamicPrice =
    t?.dynamicPrice !== undefined && t?.dynamicPrice !== null && t?.dynamicPrice !== '' && Number.isFinite(Number(t.dynamicPrice))
      ? Number(t.dynamicPrice)
      : undefined;
  const rangeInfo = getTourPriceRange({
    price,
    dynamicPrice,
    pricingMode,
    packages,
    minPrice: t?.minPrice,
    maxPrice: t?.maxPrice,
  });

  const minPrice =
    t?.minPrice !== undefined && t?.minPrice !== null && t?.minPrice !== '' && Number.isFinite(Number(t.minPrice))
      ? Number(t.minPrice)
      : rangeInfo.isPackages
      ? rangeInfo.min
      : undefined;
  const maxPrice =
    t?.maxPrice !== undefined && t?.maxPrice !== null && t?.maxPrice !== '' && Number.isFinite(Number(t.maxPrice))
      ? Number(t.maxPrice)
      : rangeInfo.isPackages
      ? rangeInfo.max
      : undefined;

  const routeStops = normalizeRouteStops(t?.routeStops);
  const regions = normalizeTourRegions(t?.regions, routeStops);
  const additionalCountries = normalizeCountryList(t?.additionalCountries);
  const rawAllCountries = normalizeCountryList(t?.allCountries);
  const primaryForeignCountry =
    typeof t?.destinationCountry === 'string' && t.destinationCountry.trim()
      ? t.destinationCountry.trim()
      : typeof t?.region === 'string' && t.region.trim()
        ? t.region.trim()
        : '';
  const allCountries =
    String(t?.type || '').toUpperCase() === 'FOREIGN'
      ? rawAllCountries.length > 0
        ? rawAllCountries
        : normalizeCountryList([primaryForeignCountry, ...additionalCountries])
      : rawAllCountries.length > 0
        ? rawAllCountries
        : undefined;
  const flightDetails = parseFlightDetails(t?.flightDetails);
  const hotelOptions = parseForeignHotelOptions(t?.hotelOptions);
  const intercityTransfers = parseIntercityTransfers(t?.intercityTransfers);
  const mealPlan = typeof t?.mealPlan === 'string' && t.mealPlan.trim() ? t.mealPlan.trim() : null;
  const meetingPointLat = parseOptionalCoordinate(t?.meetingPointLat ?? t?.meetingLat);
  const meetingPointLng = parseOptionalCoordinate(t?.meetingPointLng ?? t?.meetingLng);
  const meetingLat = parseOptionalCoordinate(t?.meetingLat ?? t?.meetingPointLat);
  const meetingLng = parseOptionalCoordinate(t?.meetingLng ?? t?.meetingPointLng);
  const itinerary = parseItineraryItems(t?.itinerary);
  const vendorHoldSeats = parseVendorHoldSeats(t?.vendorHoldSeats);
  const vendorHoldCount =
    t?.vendorHoldCount !== undefined &&
    t?.vendorHoldCount !== null &&
    Number.isFinite(Number(t.vendorHoldCount))
      ? Math.max(0, Number(t.vendorHoldCount))
      : vendorHoldSeats.length;
  const rawBusCap = t?.busCapacity ?? t?.capacity ?? t?.maxParticipants;
  const vehicleSpec = resolveVehicleSpec(t?.transportType || t?.busType, rawBusCap);
  const hasExplicitBusOnlyCap =
    t?.busCapacity !== undefined &&
    t?.busCapacity !== null &&
    t?.busCapacity !== '' &&
    Number.isFinite(Number(t.busCapacity));
  const hasExplicitBusCap =
    rawBusCap !== undefined &&
    rawBusCap !== null &&
    rawBusCap !== '' &&
    Number.isFinite(Number(rawBusCap));
  const busCap = hasExplicitBusCap ? Math.max(0, Number(rawBusCap)) : vehicleSpec.defaultCapacity;
  const hasExplicitSellable =
    t?.sellableCapacity !== undefined &&
    t?.sellableCapacity !== null &&
    t?.sellableCapacity !== '' &&
    Number.isFinite(Number(t.sellableCapacity));
  const sellableCapacity = hasExplicitSellable
    ? Math.max(0, Number(t.sellableCapacity))
    : Math.max(0, busCap - vendorHoldCount);
  const seatLayout = normalizeSeatLayout(t?.seatLayout) || vehicleSpec.seatLayout;
  const vehicleLabel = resolveAdminVehicleLabel(
    t?.vehicleLabel,
    vehicleSpec,
    busCap,
    sellableCapacity,
    true
  );
  const soldSeats =
    t?.soldSeats !== undefined && t?.soldSeats !== null && Number.isFinite(Number(t.soldSeats))
      ? Math.max(0, Number(t.soldSeats))
      : undefined;
  const rawAvailable =
    t?.availableSeats !== undefined &&
    t?.availableSeats !== null &&
    t?.availableSeats !== '' &&
    Number.isFinite(Number(t.availableSeats))
      ? Math.max(0, Number(t.availableSeats))
      : undefined;
  const availableSeats =
    rawAvailable !== undefined
      ? Math.min(rawAvailable, Math.max(0, sellableCapacity - (soldSeats ?? 0)))
      : soldSeats !== undefined
        ? Math.max(0, sellableCapacity - soldSeats)
        : undefined;

  return {
    ...t,
    seriesId: t?.seriesId ?? null,
    additionalCountries,
    ...(allCountries ? { allCountries } : {}),
    flightDetails,
    hotelOptions,
    intercityTransfers,
    mealPlan,
    regions,
    routeStops,
    meetingPoint: t?.meetingPoint || t?.meetingPointAddress || '',
    meetingPointAddress: t?.meetingPointAddress || t?.meetingPoint || '',
    meetingLat,
    meetingLng,
    meetingPointLat,
    meetingPointLng,
    itinerary,
    vehicleLabel,
    seatLayout,
    ...(hasExplicitBusOnlyCap ? { busCapacity: Number(t.busCapacity) } : {}),
    ...(hasExplicitBusCap ? { capacity: sellableCapacity } : {}),
    sellableCapacity,
    ...(soldSeats !== undefined ? { soldSeats } : {}),
    ...(availableSeats !== undefined ? { availableSeats } : {}),
    vendorHoldSeats,
    vendorHoldCount,
    price: Number.isFinite(price) ? price : 0,
    dynamicPrice,
    pricingMode,
    packages,
    ...(minPrice !== undefined ? { minPrice } : {}),
    ...(maxPrice !== undefined ? { maxPrice } : {}),
    currency: t?.currency || 'AZN',
  };
}

function normalizeBooking(b: any): AdminBookingItem {
  const rawPackageUnitPrice = b.packageUnitPrice;
  const packageUnitPrice =
    rawPackageUnitPrice !== undefined &&
    rawPackageUnitPrice !== null &&
    rawPackageUnitPrice !== '' &&
    Number.isFinite(Number(rawPackageUnitPrice))
      ? Number(rawPackageUnitPrice)
      : null;
  const packageName = b.packageName ? String(b.packageName).trim() || null : null;

  return {
    ...b,
    bookingCode: b.bookingCode || b.bookingNumber || b.id,
    bookingNumber: b.bookingNumber || b.id,
    totalPrice: Number(b.totalAmount ?? b.totalPrice ?? b.amount ?? 0),
    paidAmount: Number(b.paidAmount ?? 0),
    remainingAmount: Number(b.remainingAmount ?? 0),
    paymentStatus: b.paymentStatus || 'PENDING',
    paymentType: b.paymentType || 'FULL',
    busSeatNumber: b.busSeatNumber || null,
    seats: Number(b.seats ?? b.guestsCount ?? 1),
    passengerName: b.passengerName,
    passengerSurname: b.passengerSurname,
    passengerPassport: b.passengerPassport,
    contactEmail: b.contactEmail,
    contactNumber: b.contactNumber,
    passengers: Array.isArray(b.passengers) ? b.passengers : [],
    documents: Array.isArray(b.documents) ? b.documents : [],
    transactions: Array.isArray(b.transactions) ? b.transactions : [],
    packageId: b.packageId ?? null,
    packageName,
    packageUnitPrice,
    packageInclusions: parseStringArray(b.packageInclusions),
    currency: b.currency || 'AZN',
    createdAt: b.createdAt || b.bookingDate,
  };
}

export const moderationApi = {
  getTours: async (): Promise<AdminTourItem[]> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.TOURS.LIST, {
      params: { limit: 100, includeInactive: true },
    });
    const raw = res.data?.data ?? res.data;
    const list = Array.isArray(raw)
      ? raw
      : Array.isArray(raw?.tours)
      ? raw.tours
      : Array.isArray(raw?.items)
      ? raw.items
      : [];
    return list.map(normalizeTour);
  },

  getTourDetail: async (id: string): Promise<AdminTourDetailResponse> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.TOURS.DETAIL(id));
    const data = res.data?.data ?? res.data;
    const tour = normalizeTour(data.tour || {});
    const rawSeatMatrix = data.seatMatrix ?? null;
    const seatMatrix = rawSeatMatrix
      ? (() => {
          const seats = Array.isArray(rawSeatMatrix.seats) ? rawSeatMatrix.seats : [];
          const rawMatrixCap =
            rawSeatMatrix.busCapacity ??
            rawSeatMatrix.totalSeats ??
            tour.busCapacity ??
            (seats.length > 0 ? seats.length : undefined) ??
            tour.capacity ??
            tour.maxParticipants;
          const spec = resolveVehicleSpec(
            rawSeatMatrix.transportType || tour.transportType || tour.busType || rawSeatMatrix.busType,
            rawMatrixCap
          );
          const busCapacity =
            rawMatrixCap !== undefined &&
            rawMatrixCap !== null &&
            rawMatrixCap !== '' &&
            Number.isFinite(Number(rawMatrixCap))
              ? Math.max(0, Number(rawMatrixCap))
              : spec.defaultCapacity;
          const matrixHoldCount =
            seats.length > 0
              ? seats.filter(
                  (s: any) => Boolean(s?.isVendorHold || String(s?.status || '').toUpperCase() === 'VENDOR_HOLD')
                ).length
              : undefined;
          const vendorHoldCount =
            rawSeatMatrix.vendorHoldCount !== undefined &&
            rawSeatMatrix.vendorHoldCount !== null &&
            Number.isFinite(Number(rawSeatMatrix.vendorHoldCount))
              ? Math.max(0, Number(rawSeatMatrix.vendorHoldCount))
              : Array.isArray(rawSeatMatrix.vendorHoldSeats)
                ? parseVendorHoldSeats(rawSeatMatrix.vendorHoldSeats).length
                : matrixHoldCount !== undefined
                  ? matrixHoldCount
                  : (tour.vendorHoldCount ?? 0);
          const sellableCapacity =
            rawSeatMatrix.sellableCapacity !== undefined &&
            rawSeatMatrix.sellableCapacity !== null &&
            rawSeatMatrix.sellableCapacity !== '' &&
            Number.isFinite(Number(rawSeatMatrix.sellableCapacity))
              ? Math.max(0, Number(rawSeatMatrix.sellableCapacity))
              : Math.max(0, busCapacity - vendorHoldCount);
          const seatLayout =
            normalizeSeatLayout(rawSeatMatrix.seatLayout) || tour.seatLayout || spec.seatLayout;
          const vehicleLabel = resolveAdminVehicleLabel(
            rawSeatMatrix.vehicleLabel || tour.vehicleLabel,
            spec,
            busCapacity,
            sellableCapacity,
            true
          );
          const availableSeatsFromCells =
            seats.length > 0
              ? seats.filter((s: any) => s?.status === 'AVAILABLE' && !s?.isVendorHold).length
              : undefined;
          const availableSeats =
            rawSeatMatrix.availableSeats !== undefined &&
            rawSeatMatrix.availableSeats !== null &&
            rawSeatMatrix.availableSeats !== '' &&
            Number.isFinite(Number(rawSeatMatrix.availableSeats))
              ? Math.min(Math.max(0, Number(rawSeatMatrix.availableSeats)), sellableCapacity)
              : (availableSeatsFromCells ?? Math.max(0, sellableCapacity - (tour.soldSeats ?? 0)));

          return {
            ...rawSeatMatrix,
            busCapacity,
            totalSeats: rawSeatMatrix.totalSeats ?? busCapacity,
            sellableCapacity,
            vendorHoldCount,
            availableSeats,
            transportType: rawSeatMatrix.transportType || tour.transportType || rawSeatMatrix.busType,
            vehicleLabel,
            seatLayout,
            seats,
          };
        })()
      : null;

    const syncedTour: AdminTourItem = seatMatrix
      ? (() => {
          const syncedBusCap = tour.busCapacity ?? seatMatrix.busCapacity;
          const syncedHoldCount =
            data.tour?.vendorHoldCount !== undefined || data.tour?.vendorHoldSeats !== undefined
              ? (tour.vendorHoldCount ?? seatMatrix.vendorHoldCount)
              : seatMatrix.vendorHoldCount;
          const syncedSellable =
            data.tour?.sellableCapacity !== undefined
              ? tour.sellableCapacity
              : data.tour?.busCapacity !== undefined
                ? tour.sellableCapacity
                : seatMatrix.sellableCapacity;
          const syncedSpec = resolveVehicleSpec(
            tour.transportType || tour.busType || seatMatrix.transportType || seatMatrix.busType,
            syncedBusCap
          );
          return {
            ...tour,
            busCapacity: syncedBusCap,
            vendorHoldCount: syncedHoldCount,
            sellableCapacity: syncedSellable ?? seatMatrix.sellableCapacity,
            vehicleLabel: resolveAdminVehicleLabel(
              tour.vehicleLabel || seatMatrix.vehicleLabel,
              syncedSpec,
              syncedBusCap,
              syncedSellable ?? seatMatrix.sellableCapacity,
              true
            ),
          };
        })()
      : tour;

    return {
      ...data,
      tour: syncedTour,
      seatMatrix,
      bookings: Array.isArray(data.bookings) ? data.bookings.map(normalizeBooking) : [],
      manifest: Array.isArray(data.manifest) ? data.manifest : [],
    };
  },

  updateTourStatus: async (id: string, status: 'Active' | 'Inactive'): Promise<AdminTourItem> => {
    const res = await adminAxiosClient.patch(ADMIN_ENDPOINTS.TOURS.UPDATE_STATUS(id), { status });
    return res.data?.data ?? res.data;
  },

  getBookings: async (): Promise<AdminBookingItem[]> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.BOOKINGS.LIST, {
      params: { limit: 100 },
    });
    const raw = res.data?.data ?? res.data;
    const list = Array.isArray(raw)
      ? raw
      : Array.isArray(raw?.bookings)
      ? raw.bookings
      : Array.isArray(raw?.items)
      ? raw.items
      : [];
    return list.map(normalizeBooking);
  },

  getBookingDetail: async (id: string): Promise<AdminBookingItem> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.BOOKINGS.DETAIL(id));
    return normalizeBooking(res.data?.data ?? res.data);
  },
};
