import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  Check, 
  ArrowRight, 
  ArrowLeft, 
  Save, 
  Sparkles, 
  MapPin, 
  Bus, 
  Calendar, 
  FileText,
  Image as ImageIcon,
  UploadCloud,
  Trash2,
  FolderOpen,
  AlertCircle,
  Link2,
  Loader2,
  CheckCircle2,
  Plane,
  ShieldCheck,
  CreditCard,
  Layers,
  Plus,
  Edit3,
  Search,
  Compass,
  Navigation,
  ChevronDown,
  ChevronUp,
  X,
  CalendarDays,
  Clock,
  Globe,
  Building2,
  ExternalLink,
  ArrowRightLeft,
  Users,
  Star
} from 'lucide-react';
import {
  Card,
  Button,
  Input,
  resolveMediaUrl,
  TourRouteMap,
  TourMultiDateCalendar,
  formatLocalYmd,
  addDaysYmd,
} from '@toursales/ui';
import {
  ItineraryItem,
  TourPricingMode,
  VendorHoldSeatItem,
  AZ_REGION_GROUPS,
  AZ_DEPARTURE_CITIES,
  AzDepartureCity,
  findAzRegion,
  getAzRegionLabel,
  buildTourMapPoints,
  resolveVehicleSpec,
  FlightSegment,
  FlightSegmentDirection,
  TourFlightDetails,
  FOREIGN_COUNTRIES_CATALOG,
  AIRLINES_CATALOG,
  FLIGHT_DIRECTION_LABELS,
  formatFlightDuration,
  suggestFlightDurationMinutes,
  getFlightDirectionLabel,
  ForeignHotelOption,
  TourTransferItem,
  TRANSFER_TRANSPORT_TYPES,
  FOREIGN_HOTEL_CATEGORIES,
  FOREIGN_MEAL_PLANS,
  VAS_CONTACT_URL,
  buildForeignChronologicalTimeline,
} from '@toursales/types';
import { BusConfigurator } from '../BusConfigurator/BusConfigurator';
import { ItineraryBuilder } from '../ItineraryBuilder/ItineraryBuilder';
import { CreateTourPayload } from '../../api/tourManageApi';
import { uploadApi } from '@/shared/api/uploadApi';
import { useVendorToast } from '../../../../shared/context/VendorToastContext';
import './TourFormWizard.css';

const getFutureDateString = (daysFromNow: number): string => {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  return formatLocalYmd(date);
};

export interface RegionOption {
  value: string;
  label: string;
}

export interface RegionGroup {
  group: string;
  options: RegionOption[];
}

export interface AutoItineraryParams {
  regions: string[];
  startDate?: string;
  endDate?: string;
  durationDays?: number;
  meetingPoint?: string;
  meetingLat?: number;
  meetingLng?: number;
}

const calculateTourDayCount = (startDate?: string, endDate?: string): number => {
  if (!startDate || !endDate) return 1;
  const parseYmd = (raw: string): number | null => {
    const part = raw.split('T')[0];
    const [y, m, d] = part.split('-').map((n) => parseInt(n, 10));
    if (!y || !m || !d) return null;
    return Date.UTC(y, m - 1, d);
  };
  const sMs = parseYmd(startDate);
  const eMs = parseYmd(endDate);
  if (sMs === null || eMs === null || eMs < sMs) return 1;
  const diffDays = Math.round((eMs - sMs) / 86400000);
  return Math.max(1, diffDays + 1);
};

export function buildAutoItineraryFromRoute({
  regions,
  startDate,
  endDate,
  durationDays,
  meetingPoint,
  meetingLat,
  meetingLng,
}: AutoItineraryParams): ItineraryItem[] {
  const uniqueRegions: string[] = [];
  const seen = new Set<string>();
  for (const r of regions || []) {
    const meta = findAzRegion(r);
    const code = meta ? meta.code : r.trim();
    if (!code) continue;
    const key = code.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      uniqueRegions.push(code);
    }
  }

  if (uniqueRegions.length === 0) return [];

  const totalDays =
    durationDays && durationDays >= 1
      ? Math.trunc(durationDays)
      : calculateTourDayCount(startDate, endDate);
  const cleanMeeting = meetingPoint?.trim() || 'Müəyyən olunmuş toplanış nöqtəsi';
  const hasOriginCoords =
    Number.isFinite(meetingLat) &&
    Number.isFinite(meetingLng) &&
    meetingLat !== 0 &&
    meetingLng !== 0;

  const items: ItineraryItem[] = [];
  const mkId = (suffix: string) =>
    `auto-${suffix}-${Math.random().toString(36).slice(2, 7)}`;

  // 1. Departure stop
  items.push({
    id: mkId('dep'),
    day: 1,
    time: '07:00',
    title: 'Toplanış və Yola Düşmə',
    description: `${cleanMeeting} məntəqəsində qrupun toplanması, yerləşmə və marşrut üzrə yola düşmə.`,
    ...(hasOriginCoords ? { lat: meetingLat, lng: meetingLng } : {}),
  });

  // 2. Region stops distributed evenly across tour days
  const daySlotCounters = new Map<number, number>();
  const day1Times = ['10:30', '14:00', '16:30', '18:00'];
  const otherDayTimes = ['09:30', '13:00', '15:30', '17:30'];

  uniqueRegions.forEach((regCode, idx) => {
    const meta = findAzRegion(regCode);
    const regionName = meta?.nameAz || getAzRegionLabel(regCode);
    const dayNum =
      totalDays === 1
        ? 1
        : Math.min(totalDays, Math.floor((idx * totalDays) / uniqueRegions.length) + 1);

    const slotIdx = daySlotCounters.get(dayNum) ?? 0;
    daySlotCounters.set(dayNum, slotIdx + 1);
    const palette = dayNum === 1 ? day1Times : otherDayTimes;
    const stopTime = palette[Math.min(slotIdx, palette.length - 1)];

    items.push({
      id: mkId(`stop-${idx}`),
      day: dayNum,
      time: stopTime,
      title: meta?.popularSpot
        ? `${regionName} — ${meta.popularSpot}`
        : `${regionName} ekskursiyası`,
      description: meta?.popularSpot
        ? `Bələdçi müşayiəti ilə ${regionName} istiqamətində əsas görməli yerlərin (${meta.popularSpot}) ziyarəti və sərbəst vaxt.`
        : `Bələdçi müşayiəti ilə ${regionName} bölgəsində gəzinti və istirahət proqramı.`,
      regionCode: meta?.code || regCode,
      regionName,
      ...(meta ? { lat: meta.lat, lng: meta.lng } : {}),
    });
  });

  // If multi-day tour with only 1 destination region, add a Day 2 morning continuation stop before return
  if (totalDays >= 2 && uniqueRegions.length === 1) {
    const onlyMeta = findAzRegion(uniqueRegions[0]);
    const onlyName = onlyMeta?.nameAz || getAzRegionLabel(uniqueRegions[0]);
    items.push({
      id: mkId('cont'),
      day: 2,
      time: '09:30',
      title: `${onlyName} — Səhər gəzintisi və istirahət`,
      description: `Oteldə səhər yeməyindən sonra ${onlyName} ətrafında əlavə gəzinti, fotoçəkiliş və sərbəst vaxt.`,
      regionCode: onlyMeta?.code || uniqueRegions[0],
      regionName: onlyName,
      ...(onlyMeta ? { lat: onlyMeta.lat, lng: onlyMeta.lng } : {}),
    });
  }

  // 3. Return stop
  items.push({
    id: mkId('ret'),
    day: totalDays,
    time: totalDays === 1 ? '19:30' : '18:00',
    title: 'Geri Dönüş və Turun Yekunu',
    description: `${cleanMeeting} məntəqəsinə qayıdış və turun başa çatması.`,
    ...(hasOriginCoords ? { lat: meetingLat, lng: meetingLng } : {}),
  });

  return items;
}

const resolveInitialDomesticRegions = (
  data?: Partial<CreateTourPayload>,
  fallbackToDefault = true
): string[] => {
  if (data?.type === 'FOREIGN') return [];
  const rawList =
    Array.isArray(data?.regions) && data.regions.length > 0
      ? data.regions
      : data?.region
      ? [data.region]
      : fallbackToDefault
      ? ['Shusha']
      : [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of rawList) {
    const meta = findAzRegion(raw);
    const code = meta ? meta.code : raw?.trim();
    if (!code) continue;
    const key = code.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(code);
    }
  }
  return result;
};

export const FOREIGN_DESTINATION_GROUPS: RegionGroup[] = [
  {
    group: 'Türkiyə',
    options: [
      { value: 'Turkey-Istanbul', label: 'İstanbul (Türkiyə)' },
      { value: 'Turkey-Antalya', label: 'Antalya / Alanya (Türkiyə)' },
      { value: 'Turkey-Cappadocia', label: 'Kapadokya (Türkiyə)' },
      { value: 'Turkey-Trabzon', label: 'Trabzon & Rize (Türkiyə)' },
      { value: 'Turkey-Bodrum', label: 'Bodrum & Marmaris (Türkiyə)' },
      { value: 'Turkey-Izmir', label: 'İzmir & Çeşme (Türkiyə)' },
    ],
  },
  {
    group: 'Gürcüstan',
    options: [
      { value: 'Georgia-Tbilisi', label: 'Tbilisi (Gürcüstan)' },
      { value: 'Georgia-Batumi', label: 'Batumi (Gürcüstan)' },
      { value: 'Georgia-Kazbegi', label: 'Kazbegi & Qudauri (Gürcüstan)' },
      { value: 'Georgia-Borjomi', label: 'Borjomi & Bakuriani (Gürcüstan)' },
    ],
  },
  {
    group: 'BƏƏ və Körfəz Ölkələri',
    options: [
      { value: 'UAE-Dubai', label: 'Dubay (BƏƏ)' },
      { value: 'UAE-AbuDhabi', label: 'Əbu-Dabi (BƏƏ)' },
      { value: 'UAE-Sharjah', label: 'Şarja (BƏƏ)' },
      { value: 'Qatar-Doha', label: 'Doha (Qətər)' },
    ],
  },
  {
    group: 'Avropa',
    options: [
      { value: 'Europe-Italy', label: 'İtaliya (Roma, Milan, Venesiya)' },
      { value: 'Europe-France', label: 'Fransa (Paris, Nitsa)' },
      { value: 'Europe-Czech', label: 'Çexiya (Praqa)' },
      { value: 'Europe-Hungary', label: 'Macarıstan (Budapeşt)' },
      { value: 'Europe-Spain', label: 'İspaniya (Barselona, Madrid)' },
      { value: 'Europe-Austria', label: 'Avstriya (Vyana)' },
    ],
  },
  {
    group: 'Misir',
    options: [
      { value: 'Egypt-Sharm', label: 'Şarm əl-Şeyx (Misir)' },
      { value: 'Egypt-Hurghada', label: 'Hurqada (Misir)' },
      { value: 'Egypt-Cairo', label: 'Qahirə (Misir)' },
    ],
  },
  {
    group: 'Ekzotik & Digər Beynəlxalq',
    options: [
      { value: 'Maldives', label: 'Maldiv Adaları' },
      { value: 'Indonesia-Bali', label: 'Bali (İndoneziya)' },
      { value: 'Thailand', label: 'Tailand (Banqkok, Pxuket)' },
      { value: 'Malaysia', label: 'Malayziya (Kuala-Lumpur)' },
      { value: 'Russia-Moscow', label: 'Moskva & Sankt-Peterburq (Rusiya)' },
      { value: 'Other-Foreign', label: 'Digər Xarici İstiqamət' },
    ],
  },
];

interface PackageDraft {
  id?: string;
  localKey: string;
  name: string;
  price: string;
  inclusionsText: string;
}

const MIN_DOMESTIC_PACKAGES = 2;
const MAX_DOMESTIC_PACKAGES = 8;

const createLocalPackageKey = (): string =>
  `pkg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const parsePackageInclusions = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

const createStarterPackageDrafts = (currentBasePrice?: string): PackageDraft[] => {
  const numericBase = parseFloat(currentBasePrice || '');
  const ekonomPrice = Number.isFinite(numericBase) && numericBase > 0 ? String(numericBase) : '45';
  const standartPrice =
    Number.isFinite(numericBase) && numericBase > 0 ? String(Math.round(numericBase + 20)) : '65';

  return [
    {
      localKey: createLocalPackageKey(),
      name: 'Ekonom',
      price: ekonomPrice,
      inclusionsText: 'Komfortlu nəqliyyat\nBələdçi xidməti\nSəyahət sığortası',
    },
    {
      localKey: createLocalPackageKey(),
      name: 'Standart',
      price: standartPrice,
      inclusionsText: 'Komfortlu nəqliyyat\nBələdçi xidməti\nSəyahət sığortası\nSəhər yeməyi',
    },
  ];
};

const createTemplatePackageDrafts = (): PackageDraft[] => [
  {
    localKey: createLocalPackageKey(),
    name: 'Ekonom',
    price: '45',
    inclusionsText: 'Komfortlu nəqliyyat\nBələdçi xidməti\nSəyahət sığortası',
  },
  {
    localKey: createLocalPackageKey(),
    name: 'Standart',
    price: '65',
    inclusionsText: 'Komfortlu nəqliyyat\nBələdçi xidməti\nSəyahət sığortası\nSəhər yeməyi\nÇay süfrəsi',
  },
  {
    localKey: createLocalPackageKey(),
    name: 'Full',
    price: '95',
    inclusionsText:
      'Komfortlu nəqliyyat\nBələdçi xidməti\nSəyahət sığortası\nSəhər və nahar yeməyi\nMuzey və giriş biletləri\nFotoçəkiliş',
  },
];

const mapInitialPackagesToDrafts = (pkgs?: CreateTourPayload['packages']): PackageDraft[] => {
  if (!Array.isArray(pkgs) || pkgs.length === 0) return [];
  return [...pkgs]
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    .map((pkg, idx) => ({
      id: pkg.id,
      localKey: pkg.id || `initial-pkg-${idx}`,
      name: pkg.name || '',
      price: pkg.price !== undefined && pkg.price !== null ? String(pkg.price) : '',
      inclusionsText: Array.isArray(pkg.inclusions) ? pkg.inclusions.join('\n') : '',
    }));
};

const parseVendorHoldSeatsSafe = (raw: unknown): VendorHoldSeatItem[] => {
  if (!raw) return [];
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  const deduped = new Map<number, VendorHoldSeatItem>();
  for (const item of parsed) {
    const rawSeat = typeof item === 'object' && item !== null ? (item as any).seatNumber : item;
    const seatNumber = parseInt(String(rawSeat), 10);
    if (!Number.isInteger(seatNumber) || seatNumber <= 0) continue;
    const reason =
      typeof item === 'object' && item !== null && (item as any).reason
        ? String((item as any).reason).trim()
        : 'İstifadə olunmayacaq / Tutum limiti';
    deduped.set(seatNumber, {
      seatNumber,
      reason,
      ...(typeof item === 'object' && item !== null && (item as any).userId
        ? { userId: String((item as any).userId) }
        : {}),
      ...(typeof item === 'object' && item !== null && (item as any).lockedAt
        ? { lockedAt: String((item as any).lockedAt) }
        : {}),
    });
  }
  return Array.from(deduped.values()).sort((a, b) => a.seatNumber - b.seatNumber);
};

const resolveInitialVehicleType = (data?: Partial<CreateTourPayload>): string => {
  const rawTransport = String(data?.transportType || '').trim();
  const rawBus = String(data?.busType || '').trim();
  const hint =
    rawTransport && rawTransport.toLowerCase() !== 'bus'
      ? rawTransport
      : rawBus && rawBus.toLowerCase() !== 'bus'
      ? rawBus
      : undefined;
  return resolveVehicleSpec(hint, data?.busCapacity ?? data?.capacity).code;
};

const CUSTOM_AIRLINE_VALUE = '__CUSTOM__';
const CUSTOM_TRANSPORT_VALUE = '__CUSTOM__';

interface ForeignHotelOptionDraft {
  id: string;
  hotelName: string;
  hotelCategory: string;
  price: string;
  mealPlan: string;
  notes: string;
}

const createHotelDraftId = (): string =>
  `hotel-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const createEmptyHotelDraft = (defaultPrice = ''): ForeignHotelOptionDraft => ({
  id: createHotelDraftId(),
  hotelName: '',
  hotelCategory: FOREIGN_HOTEL_CATEGORIES[1]?.value || '4*',
  price: defaultPrice,
  mealPlan: FOREIGN_MEAL_PLANS[0]?.value || 'Səhər yeməyi (BB)',
  notes: '',
});

const mapInitialHotelsToDrafts = (data?: Partial<CreateTourPayload>): ForeignHotelOptionDraft[] => {
  if (Array.isArray(data?.hotelOptions) && data.hotelOptions.length > 0) {
    return [...data.hotelOptions]
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map((h, idx) => ({
        id: h.id || `hotel-${idx + 1}`,
        hotelName: h.hotelName || '',
        hotelCategory: h.hotelCategory || '4*',
        price: h.price !== undefined && h.price !== null && Number(h.price) > 0 ? String(h.price) : '',
        mealPlan: h.mealPlan || FOREIGN_MEAL_PLANS[0]?.value || 'Səhər yeməyi (BB)',
        notes: h.notes || '',
      }));
  }
  const fallbackPrice =
    data?.basePrice !== undefined && data?.basePrice !== null && Number(data.basePrice) > 0
      ? String(data.basePrice)
      : '65';
  return [
    {
      id: createHotelDraftId(),
      hotelName: data?.hotelName || '',
      hotelCategory: data?.hotelCategory || '4*',
      price: fallbackPrice,
      mealPlan: data?.mealPlan || FOREIGN_MEAL_PLANS[0]?.value || 'Səhər yeməyi (BB)',
      notes: '',
    },
  ];
};

const serializeHotelDraft = (draft: ForeignHotelOptionDraft, sortOrder: number): ForeignHotelOption => ({
  id: draft.id,
  hotelName: draft.hotelName.trim(),
  hotelCategory: draft.hotelCategory.trim() || '4*',
  price: Math.round((parseFloat(draft.price) || 0) * 100) / 100,
  ...(draft.mealPlan.trim() ? { mealPlan: draft.mealPlan.trim() } : {}),
  ...(draft.notes.trim() ? { notes: draft.notes.trim() } : {}),
  sortOrder,
});

interface TransferItemDraft {
  id: string;
  transportSelect: string;
  customTransport: string;
  fromLocation: string;
  toLocation: string;
  transferDate: string;
  transferTime: string;
  notes: string;
}

const createTransferDraftId = (): string =>
  `tr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const createEmptyTransferDraft = (defaultDate = ''): TransferItemDraft => ({
  id: createTransferDraftId(),
  transportSelect: '',
  customTransport: '',
  fromLocation: '',
  toLocation: '',
  transferDate: defaultDate,
  transferTime: '',
  notes: '',
});

const mapInitialTransfersToDrafts = (
  items?: TourTransferItem[] | null,
  fallbackDate = ''
): TransferItemDraft[] => {
  if (!Array.isArray(items) || items.length === 0) return [];
  return items.map((item, idx) => {
    const rawTransport = String(item.transportType || '').trim();
    const matched = TRANSFER_TRANSPORT_TYPES.find(
      (t) => t.toLowerCase() === rawTransport.toLowerCase()
    );
    return {
      id: item.id || `tr-${idx + 1}`,
      transportSelect: matched ? matched : rawTransport ? CUSTOM_TRANSPORT_VALUE : '',
      customTransport: matched ? '' : rawTransport,
      fromLocation: item.fromLocation || '',
      toLocation: item.toLocation || '',
      transferDate: item.transferDate ? item.transferDate.split('T')[0] : fallbackDate,
      transferTime: item.transferTime || '',
      notes: item.notes || '',
    };
  });
};

const resolveDraftTransportType = (draft: TransferItemDraft): string =>
  draft.transportSelect === CUSTOM_TRANSPORT_VALUE
    ? draft.customTransport.trim()
    : draft.transportSelect.trim();

const serializeTransferDraft = (draft: TransferItemDraft): TourTransferItem => ({
  id: draft.id,
  transportType: resolveDraftTransportType(draft),
  fromLocation: draft.fromLocation.trim(),
  toLocation: draft.toLocation.trim(),
  transferDate: draft.transferDate,
  transferTime: draft.transferTime,
  ...(draft.notes.trim() ? { notes: draft.notes.trim() } : {}),
});

const ADDITIONAL_FLIGHT_DIRECTION_OPTIONS: Array<{
  value: FlightSegmentDirection;
  label: string;
}> = [
  { value: 'OUTBOUND_ALT', label: 'Gediş — Alternativ saat / aviaşirkət' },
  { value: 'RETURN_ALT', label: 'Dönüş — Alternativ saat / aviaşirkət' },
  { value: 'CONNECTING', label: 'Tranzit / Ara Uçuş' },
  { value: 'OTHER', label: 'Digər' },
];

const FOREIGN_COUNTRY_GROUPS = (() => {
  const map = new Map<string, typeof FOREIGN_COUNTRIES_CATALOG>();
  for (const item of FOREIGN_COUNTRIES_CATALOG) {
    const existing = map.get(item.group) || [];
    existing.push(item);
    map.set(item.group, existing);
  }
  return Array.from(map.entries()).map(([group, options]) => ({ group, options }));
})();

interface FlightSegmentDraft {
  id: string;
  direction: FlightSegmentDirection;
  label: string;
  airlineSelect: string;
  customAirline: string;
  flightNumber: string;
  departureDate: string;
  departureTime: string;
  arrivalDate: string;
  isNextDay: boolean;
  arrivalTime: string;
  durationHours: string;
  durationMinutes: string;
  durationManualOverride: boolean;
  notes: string;
}

const createFlightDraftId = (prefix = 'flt'): string =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const createEmptyFlightDraft = (
  direction: FlightSegmentDirection,
  defaultDate = ''
): FlightSegmentDraft => ({
  id: createFlightDraftId(direction.toLowerCase()),
  direction,
  label: '',
  airlineSelect: '',
  customAirline: '',
  flightNumber: '',
  departureDate: defaultDate,
  departureTime: '',
  arrivalDate: defaultDate,
  isNextDay: false,
  arrivalTime: '',
  durationHours: '',
  durationMinutes: '',
  durationManualOverride: false,
  notes: '',
});

const mapSegmentToDraft = (
  seg: FlightSegment | undefined | null,
  fallbackDirection: FlightSegmentDirection,
  fallbackDate = ''
): FlightSegmentDraft => {
  if (!seg) {
    return createEmptyFlightDraft(fallbackDirection, fallbackDate);
  }
  const rawAirline = String(seg.airline || '').trim();
  const matchedAirline = AIRLINES_CATALOG.find(
    (a) =>
      a.name.toLowerCase() === rawAirline.toLowerCase() ||
      a.code.toLowerCase() === rawAirline.toLowerCase()
  );
  const depDate = seg.departureDate ? seg.departureDate.split('T')[0] : fallbackDate;
  const arrDateRaw = seg.arrivalDate ? seg.arrivalDate.split('T')[0] : '';
  const isNextDay = Boolean(arrDateRaw && depDate && arrDateRaw !== depDate);
  const totalMins = Math.max(0, Math.round(Number(seg.durationMinutes) || 0));

  return {
    id: seg.id || createFlightDraftId(fallbackDirection.toLowerCase()),
    direction: seg.direction || fallbackDirection,
    label: seg.label || '',
    airlineSelect: matchedAirline ? matchedAirline.name : rawAirline ? CUSTOM_AIRLINE_VALUE : '',
    customAirline: matchedAirline ? '' : rawAirline,
    flightNumber: seg.flightNumber || '',
    departureDate: depDate,
    departureTime: seg.departureTime || '',
    arrivalDate: isNextDay ? arrDateRaw : depDate,
    isNextDay,
    arrivalTime: seg.arrivalTime || '',
    durationHours: totalMins > 0 ? String(Math.floor(totalMins / 60)) : '',
    durationMinutes: totalMins > 0 ? String(totalMins % 60) : '',
    durationManualOverride: totalMins > 0,
    notes: seg.notes || '',
  };
};

const resolveDraftAirline = (draft: FlightSegmentDraft): string =>
  draft.airlineSelect === CUSTOM_AIRLINE_VALUE
    ? draft.customAirline.trim()
    : draft.airlineSelect.trim();

const resolveDraftDurationMinutes = (draft: FlightSegmentDraft): number => {
  const hrs = Math.max(0, parseInt(draft.durationHours, 10) || 0);
  const mins = Math.max(0, parseInt(draft.durationMinutes, 10) || 0);
  return hrs * 60 + mins;
};

const applyFlightTimingChange = (
  prev: FlightSegmentDraft,
  patch: Partial<FlightSegmentDraft>
): FlightSegmentDraft => {
  const next: FlightSegmentDraft = { ...prev, ...patch };
  if (patch.departureDate !== undefined && next.isNextDay && patch.arrivalDate === undefined) {
    next.arrivalDate = patch.departureDate ? addDaysYmd(patch.departureDate, 1) : '';
  }
  const effectiveArrivalDate = next.isNextDay
    ? next.arrivalDate || (next.departureDate ? addDaysYmd(next.departureDate, 1) : '')
    : next.departureDate;

  if (!next.durationManualOverride) {
    const suggested = suggestFlightDurationMinutes(
      next.departureDate,
      next.departureTime,
      effectiveArrivalDate || undefined,
      next.arrivalTime
    );
    if (suggested !== null && suggested > 0) {
      next.durationHours = String(Math.floor(suggested / 60));
      next.durationMinutes = String(suggested % 60);
    }
  }
  return next;
};

const serializeFlightDraft = (draft: FlightSegmentDraft): FlightSegment => {
  const effectiveArrivalDate = draft.isNextDay
    ? draft.arrivalDate || (draft.departureDate ? addDaysYmd(draft.departureDate, 1) : undefined)
    : undefined;
  return {
    id: draft.id,
    direction: draft.direction,
    ...(draft.label.trim() ? { label: draft.label.trim() } : {}),
    airline: resolveDraftAirline(draft),
    ...(draft.flightNumber.trim() ? { flightNumber: draft.flightNumber.trim() } : {}),
    departureDate: draft.departureDate,
    departureTime: draft.departureTime,
    ...(effectiveArrivalDate && effectiveArrivalDate !== draft.departureDate
      ? { arrivalDate: effectiveArrivalDate }
      : {}),
    arrivalTime: draft.arrivalTime,
    durationMinutes: resolveDraftDurationMinutes(draft),
    ...(draft.notes.trim() ? { notes: draft.notes.trim() } : {}),
  };
};

interface FlightSegmentEditorProps {
  title: string;
  badgeText?: string;
  draft: FlightSegmentDraft;
  isAdditional?: boolean;
  onChange: (next: FlightSegmentDraft) => void;
  onRemove?: () => void;
}

const FlightSegmentEditor: React.FC<FlightSegmentEditorProps> = ({
  title,
  badgeText,
  draft,
  isAdditional = false,
  onChange,
  onRemove,
}) => {
  const totalMinutes = resolveDraftDurationMinutes(draft);
  const formattedDuration = formatFlightDuration(totalMinutes);
  const effectiveArrivalDate = draft.isNextDay
    ? draft.arrivalDate || (draft.departureDate ? addDaysYmd(draft.departureDate, 1) : '')
    : draft.departureDate;

  const handleRecalcDuration = () => {
    const suggested = suggestFlightDurationMinutes(
      draft.departureDate,
      draft.departureTime,
      effectiveArrivalDate || undefined,
      draft.arrivalTime
    );
    if (suggested !== null && suggested > 0) {
      onChange({
        ...draft,
        durationHours: String(Math.floor(suggested / 60)),
        durationMinutes: String(suggested % 60),
        durationManualOverride: false,
      });
    } else {
      onChange({ ...draft, durationManualOverride: false });
    }
  };

  return (
    <div className={`vendor-flight-segment-card ${isAdditional ? 'is-additional' : ''}`}>
      <div className="vendor-flight-segment-header">
        <div className="vendor-flight-segment-title-wrap">
          <span className="vendor-flight-segment-icon">
            <Plane size={16} />
          </span>
          <div>
            <h4 className="vendor-flight-segment-title">{title}</h4>
            {badgeText && <span className="vendor-flight-segment-sub">{badgeText}</span>}
          </div>
        </div>

        <div className="vendor-flight-segment-head-right">
          {totalMinutes > 0 && (
            <span className="vendor-flight-duration-badge">
              <Clock size={12} />
              <span>{formattedDuration}</span>
            </span>
          )}
          {onRemove && (
            <button
              type="button"
              className="vendor-flight-remove-btn"
              onClick={onRemove}
              title="Uçuş biletini sil"
            >
              <Trash2 size={14} />
              <span>Sil</span>
            </button>
          )}
        </div>
      </div>

      <div className="vendor-flight-segment-grid">
        {isAdditional && (
          <>
            <div className="vendor-flight-field">
              <label className="vendor-field-label">Uçuş İstiqaməti / Növü</label>
              <select
                className="vendor-select-field"
                value={draft.direction}
                onChange={(e) =>
                  onChange({ ...draft, direction: e.target.value as FlightSegmentDirection })
                }
              >
                {ADDITIONAL_FLIGHT_DIRECTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="vendor-flight-field">
              <Input
                label="Qısa Başlıq / Etiket (istəyə bağlı)"
                placeholder="Məs: Türk Hava Yolları ilə axşam reysi"
                value={draft.label}
                onChange={(e) => onChange({ ...draft, label: e.target.value })}
              />
            </div>
          </>
        )}

        <div className="vendor-flight-field">
          <label className="vendor-field-label">Aviaşirkət *</label>
          <select
            className="vendor-select-field"
            value={draft.airlineSelect}
            onChange={(e) => onChange({ ...draft, airlineSelect: e.target.value })}
          >
            <option value="">Aviaşirkət seçin...</option>
            {AIRLINES_CATALOG.map((airline) => (
              <option key={airline.code} value={airline.name}>
                {airline.name} ({airline.code})
              </option>
            ))}
            <option value={CUSTOM_AIRLINE_VALUE}>Digər aviaşirkət...</option>
          </select>

          {draft.airlineSelect === CUSTOM_AIRLINE_VALUE && (
            <div className="vendor-flight-custom-airline">
              <Input
                label="Aviaşirkət adı"
                placeholder="Məs: Ryanair, Aegean Airlines..."
                value={draft.customAirline}
                onChange={(e) => onChange({ ...draft, customAirline: e.target.value })}
                required
              />
            </div>
          )}
        </div>

        <div className="vendor-flight-field">
          <Input
            label="Reys Nömrəsi (istəyə bağlı)"
            placeholder="Məs: J2 075 və ya TK 333"
            value={draft.flightNumber}
            onChange={(e) => onChange({ ...draft, flightNumber: e.target.value })}
          />
        </div>

        <div className="vendor-flight-field">
          <Input
            label="Çıxma Tarixi *"
            type="date"
            value={draft.departureDate}
            onChange={(e) =>
              onChange(applyFlightTimingChange(draft, { departureDate: e.target.value }))
            }
            required
          />
        </div>

        <div className="vendor-flight-times-row">
          <div className="vendor-flight-field">
            <Input
              label="Çıxma Saatı *"
              type="time"
              value={draft.departureTime}
              onChange={(e) =>
                onChange(applyFlightTimingChange(draft, { departureTime: e.target.value }))
              }
              required
            />
          </div>

          <div className="vendor-flight-field">
            <Input
              label="Çatma Saatı *"
              type="time"
              value={draft.arrivalTime}
              onChange={(e) =>
                onChange(applyFlightTimingChange(draft, { arrivalTime: e.target.value }))
              }
              required
            />
          </div>
        </div>

        <div className="vendor-flight-arrival-day-row">
          <label className="vendor-flight-nextday-checkbox">
            <input
              type="checkbox"
              checked={draft.isNextDay}
              onChange={(e) => {
                const checked = e.target.checked;
                const nextArrDate = checked
                  ? draft.departureDate
                    ? addDaysYmd(draft.departureDate, 1)
                    : draft.arrivalDate
                  : draft.departureDate;
                onChange(
                  applyFlightTimingChange(draft, {
                    isNextDay: checked,
                    arrivalDate: nextArrDate,
                  })
                );
              }}
            />
            <span>Ertəsi gün eniş (+1 gün / fərqli tarix)</span>
          </label>

          {draft.isNextDay && (
            <div className="vendor-flight-arrival-date-inline">
              <Input
                label="Eniş Tarixi"
                type="date"
                min={draft.departureDate || undefined}
                value={draft.arrivalDate}
                onChange={(e) =>
                  onChange(applyFlightTimingChange(draft, { arrivalDate: e.target.value }))
                }
              />
            </div>
          )}
        </div>

        <div className="vendor-flight-duration-box">
          <div className="vendor-flight-duration-head">
            <label className="vendor-field-label">Uçuş Müddəti *</label>
            <div className="vendor-flight-duration-meta">
              <span className="vendor-flight-duration-hint">
                Saat qurşağı fərqinə görə əl ilə düzəldə bilərsiniz
              </span>
              {draft.durationManualOverride && (
                <button
                  type="button"
                  className="vendor-flight-recalc-btn"
                  onClick={handleRecalcDuration}
                >
                  Avto hesabla
                </button>
              )}
            </div>
          </div>

          <div className="vendor-flight-duration-inputs">
            <div className="vendor-flight-duration-unit">
              <input
                type="number"
                className="vendor-form-input"
                min={0}
                max={48}
                placeholder="0"
                value={draft.durationHours}
                onChange={(e) =>
                  onChange({
                    ...draft,
                    durationHours: e.target.value,
                    durationManualOverride: true,
                  })
                }
              />
              <span>saat</span>
            </div>
            <div className="vendor-flight-duration-unit">
              <input
                type="number"
                className="vendor-form-input"
                min={0}
                max={59}
                placeholder="0"
                value={draft.durationMinutes}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  const clamped =
                    e.target.value === ''
                      ? ''
                      : String(Math.max(0, Math.min(59, Number.isFinite(val) ? val : 0)));
                  onChange({
                    ...draft,
                    durationMinutes: clamped,
                    durationManualOverride: true,
                  });
                }}
              />
              <span>dəq</span>
            </div>
          </div>
        </div>

        {isAdditional && (
          <div className="vendor-flight-field vendor-flight-field-full">
            <Input
              label="Qeyd (istəyə bağlı)"
              placeholder="Məs: Baqaj 23 kq daxildir, tranzit müddəti 1 saat 40 dəq..."
              value={draft.notes}
              onChange={(e) => onChange({ ...draft, notes: e.target.value })}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export type TourWizardSubmitPayload = CreateTourPayload & {
  departureDates?: Array<{ startDate: string; endDate?: string }>;
};

interface TourFormWizardProps {
  initialData?: Partial<CreateTourPayload>;
  bookedSeatNumbers?: number[];
  liveVendorHoldSeats?: VendorHoldSeatItem[];
  liveBusCapacity?: number;
  onSubmit: (data: TourWizardSubmitPayload) => Promise<void>;
  isLoading?: boolean;
  isEditMode?: boolean;
}

export const TourFormWizard: React.FC<TourFormWizardProps> = ({
  initialData,
  bookedSeatNumbers = [],
  liveVendorHoldSeats,
  liveBusCapacity,
  onSubmit,
  isLoading = false,
  isEditMode = false,
}) => {
  const toast = useVendorToast();
  const [step, setStep] = useState<number>(1);

  // Form State
  const [title, setTitle] = useState(initialData?.title || '');
  const [description, setDescription] = useState(initialData?.description || '');
  const [type, setType] = useState<'DOMESTIC' | 'FOREIGN'>(initialData?.type || 'DOMESTIC');

  // Domestic ordered multi-region route & foreign single destination
  const initialDomesticRegions = resolveInitialDomesticRegions(initialData, !isEditMode);
  const [selectedRegions, setSelectedRegions] = useState<string[]>(initialDomesticRegions);
  const [regionSearch, setRegionSearch] = useState('');
  const initialRegion =
    initialData?.type === 'FOREIGN'
      ? initialData?.region || 'Turkey-Istanbul'
      : initialDomesticRegions[0] || 'Shusha';
  const [region, setRegion] = useState(initialRegion);
  const [destinationCountry, setDestinationCountry] = useState(
    initialData?.destinationCountry || (initialData?.type === 'FOREIGN' ? 'Türkiyə, İstanbul' : '')
  );
  const [basePrice, setBasePrice] = useState(initialData?.basePrice?.toString() || '65');
  const [pricingMode, setPricingMode] = useState<TourPricingMode>(
    initialData?.type !== 'FOREIGN' && initialData?.pricingMode === 'PACKAGES' ? 'PACKAGES' : 'SINGLE'
  );
  const [packageDrafts, setPackageDrafts] = useState<PackageDraft[]>(() =>
    mapInitialPackagesToDrafts(initialData?.packages)
  );
  const todayYmd = useMemo(() => formatLocalYmd(new Date()), []);
  const [dateMode, setDateMode] = useState<'SINGLE' | 'MULTI'>('SINGLE');
  const [multiDates, setMultiDates] = useState<string[]>(() => {
    const rawStart = initialData?.startDate?.split('T')[0];
    return rawStart && rawStart >= formatLocalYmd(new Date()) ? [rawStart] : [];
  });
  const [multiDurationDays, setMultiDurationDays] = useState<number>(() =>
    initialData?.startDate && initialData?.endDate
      ? calculateTourDayCount(initialData.startDate, initialData.endDate)
      : 1
  );
  const [startDate, setStartDate] = useState(initialData?.startDate?.split('T')[0] || getFutureDateString(1));
  const [endDate, setEndDate] = useState(
    initialData?.endDate?.split('T')[0] ||
      (initialData?.startDate ? initialData.startDate.split('T')[0] : getFutureDateString(2))
  );

  const isNewDomesticDefault = !isEditMode && (initialData?.type || 'DOMESTIC') === 'DOMESTIC';
  const defaultDeparture = AZ_DEPARTURE_CITIES[0];
  const initialLatNum = initialData?.meetingLat ?? initialData?.meetingPointLat;
  const initialLngNum = initialData?.meetingLng ?? initialData?.meetingPointLng;

  const [meetingPoint, setMeetingPoint] = useState(
    initialData?.meetingPoint || (isNewDomesticDefault ? defaultDeparture.address : '')
  );
  const [meetingLatStr, setMeetingLatStr] = useState(() => {
    if (typeof initialLatNum === 'number' && Number.isFinite(initialLatNum) && initialLatNum !== 0) {
      return String(initialLatNum);
    }
    return isNewDomesticDefault && !initialData?.meetingPoint ? String(defaultDeparture.lat) : '';
  });
  const [meetingLngStr, setMeetingLngStr] = useState(() => {
    if (typeof initialLngNum === 'number' && Number.isFinite(initialLngNum) && initialLngNum !== 0) {
      return String(initialLngNum);
    }
    return isNewDomesticDefault && !initialData?.meetingPoint ? String(defaultDeparture.lng) : '';
  });
  const [showCoordFields, setShowCoordFields] = useState(false);
  const [autoGeneratedNotice, setAutoGeneratedNotice] = useState(false);
  
  // Domestic Transport & Seat Holds
  const [busType, setBusType] = useState<string>(() => resolveInitialVehicleType(initialData));
  const [busCapacity, setBusCapacity] = useState<number>(
    () =>
      initialData?.busCapacity ??
      (initialData?.type !== 'FOREIGN' ? initialData?.capacity : undefined) ??
      48
  );
  const [vendorHoldSeats, setVendorHoldSeats] = useState<VendorHoldSeatItem[]>(() =>
    initialData?.type === 'FOREIGN' ? [] : parseVendorHoldSeatsSafe(initialData?.vendorHoldSeats)
  );
  const [capacity, setCapacity] = useState<number>(
    initialData?.type === 'FOREIGN' ? (initialData?.capacity ?? 25) : 25
  );

  // Foreign Tour Specifics
  const [additionalCountries, setAdditionalCountries] = useState<string[]>(() =>
    initialData?.type === 'FOREIGN' && Array.isArray(initialData?.additionalCountries)
      ? initialData.additionalCountries.map((c) => String(c || '').trim()).filter(Boolean)
      : []
  );
  const [customCountryInput, setCustomCountryInput] = useState('');
  const [hotelOptions, setHotelOptions] = useState<ForeignHotelOptionDraft[]>(() =>
    mapInitialHotelsToDrafts(initialData)
  );
  const [intercityTransfers, setIntercityTransfers] = useState<TransferItemDraft[]>(() =>
    initialData?.type === 'FOREIGN'
      ? mapInitialTransfersToDrafts(
          initialData?.intercityTransfers,
          initialData?.startDate?.split('T')[0] || getFutureDateString(1)
        )
      : []
  );
  const [flightIncluded, setFlightIncluded] = useState<boolean>(
    initialData?.flightIncluded ?? (initialData?.hasFlight ?? true)
  );
  const [passportVisaRequired, setPassportVisaRequired] = useState<boolean>(
    initialData?.passportVisaRequired ?? (initialData?.hasVisaSupport ?? true)
  );
  const [outboundFlight, setOutboundFlight] = useState<FlightSegmentDraft>(() =>
    mapSegmentToDraft(
      initialData?.flightDetails?.outbound,
      'OUTBOUND',
      initialData?.startDate?.split('T')[0] || getFutureDateString(1)
    )
  );
  const [returnFlight, setReturnFlight] = useState<FlightSegmentDraft>(() =>
    mapSegmentToDraft(
      initialData?.flightDetails?.return,
      'RETURN',
      initialData?.endDate?.split('T')[0] ||
        initialData?.startDate?.split('T')[0] ||
        getFutureDateString(2)
    )
  );
  const [additionalFlights, setAdditionalFlights] = useState<FlightSegmentDraft[]>(() =>
    Array.isArray(initialData?.flightDetails?.additionalFlights)
      ? initialData.flightDetails.additionalFlights.map((seg) =>
          mapSegmentToDraft(
            seg,
            seg.direction || 'OUTBOUND_ALT',
            initialData?.startDate?.split('T')[0] || getFutureDateString(1)
          )
        )
      : []
  );
  const outboundDateTouchedRef = useRef<boolean>(
    Boolean(initialData?.flightDetails?.outbound?.departureDate)
  );
  const returnDateTouchedRef = useRef<boolean>(
    Boolean(initialData?.flightDetails?.return?.departureDate)
  );

  // Itinerary
  const [itinerary, setItinerary] = useState<ItineraryItem[]>(initialData?.itinerary || []);

  // Inclusions & Media
  const [inclusionsText, setInclusionsText] = useState(
    initialData?.inclusions?.join('\n') || (type === 'FOREIGN' 
      ? 'Gediş-dönüş aviabiletləri\n4* Oteldə gecələmə\nSəhər yeməyi\nHava limanı transferi\nSəyahət sığortası' 
      : 'Komfortlu nəqliyyat\nBələdçi xidməti\nSəyahət sığortası')
  );
  const [exclusionsText, setExclusionsText] = useState(
    initialData?.exclusions?.join('\n') || (type === 'FOREIGN' 
      ? 'Viza rüsumu (tələb olunarsa)\nNahar və şam yeməkləri\nŞəxsi xərclər və muzey biletləri' 
      : 'Nahar və şam yeməyi\nŞəxsi xərclər')
  );
  const [imageUrl, setImageUrl] = useState(initialData?.images?.[0] || '');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [showManualUrl, setShowManualUrl] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // FinTech & Installment Settings (Faza 2)
  const [allowInstallments, setAllowInstallments] = useState<boolean>(
    initialData?.allowInstallments ?? true
  );
  const [maxInstallmentMonths, setMaxInstallmentMonths] = useState<number>(
    initialData?.maxInstallmentMonths ?? 12
  );
  const [allowDeposit, setAllowDeposit] = useState<boolean>(
    initialData?.allowDeposit ?? true
  );
  const [depositPercentage, setDepositPercentage] = useState<number>(
    initialData?.depositPercentage ?? 30
  );
  const [depositDueDaysBefore, setDepositDueDaysBefore] = useState<number>(
    initialData?.depositDueDaysBefore ?? 5
  );

  useEffect(() => {
    if (initialData) {
      if (initialData.title !== undefined) setTitle(initialData.title);
      if (initialData.description !== undefined) setDescription(initialData.description);
      if (initialData.type !== undefined) setType(initialData.type);
      if (initialData.type === 'FOREIGN') {
        if (initialData.region !== undefined) setRegion(initialData.region);
        setSelectedRegions([]);
      } else {
        const nextRegions = resolveInitialDomesticRegions(initialData, !isEditMode);
        setSelectedRegions(nextRegions);
        if (nextRegions.length > 0) {
          setRegion(nextRegions[0]);
        } else if (initialData.region !== undefined) {
          setRegion(initialData.region);
        }
      }
      if (initialData.destinationCountry !== undefined) setDestinationCountry(initialData.destinationCountry);
      if (initialData.basePrice !== undefined) setBasePrice(initialData.basePrice.toString());
      if (initialData.type === 'FOREIGN') {
        setPricingMode('SINGLE');
        setPackageDrafts([]);
      } else {
        if (initialData.pricingMode !== undefined) {
          setPricingMode(initialData.pricingMode === 'PACKAGES' ? 'PACKAGES' : 'SINGLE');
        }
        if (initialData.packages !== undefined) {
          setPackageDrafts(mapInitialPackagesToDrafts(initialData.packages));
        }
      }
      if (initialData.startDate) {
        const nextStart = initialData.startDate.split('T')[0];
        setStartDate(nextStart);
        if (!initialData.endDate) {
          setEndDate(nextStart);
        }
        if (nextStart >= todayYmd && !isEditMode) {
          setMultiDates((prev) => (prev.length === 0 ? [nextStart] : prev));
        }
      }
      if (initialData.endDate) setEndDate(initialData.endDate.split('T')[0]);
      if (initialData.meetingPoint !== undefined) setMeetingPoint(initialData.meetingPoint || '');
      const nextLat = initialData.meetingLat ?? initialData.meetingPointLat;
      const nextLng = initialData.meetingLng ?? initialData.meetingPointLng;
      if (typeof nextLat === 'number' && Number.isFinite(nextLat) && nextLat !== 0) {
        setMeetingLatStr(String(nextLat));
      } else if (initialData.meetingLat === undefined && initialData.meetingPointLat === undefined) {
        // leave unchanged
      } else {
        setMeetingLatStr('');
      }
      if (typeof nextLng === 'number' && Number.isFinite(nextLng) && nextLng !== 0) {
        setMeetingLngStr(String(nextLng));
      } else if (initialData.meetingLng === undefined && initialData.meetingPointLng === undefined) {
        // leave unchanged
      } else {
        setMeetingLngStr('');
      }
      if (initialData.busType !== undefined || initialData.transportType !== undefined) {
        setBusType(resolveInitialVehicleType(initialData));
      }
      if (initialData.type === 'FOREIGN') {
        if (initialData.capacity !== undefined) {
          setCapacity(initialData.capacity ?? 25);
        }
        setVendorHoldSeats([]);
      } else {
        if (initialData.busCapacity !== undefined || initialData.capacity !== undefined) {
          const nextBusCap = initialData.busCapacity ?? initialData.capacity ?? 48;
          setBusCapacity(nextBusCap);
        }
        if (initialData.vendorHoldSeats !== undefined) {
          setVendorHoldSeats(parseVendorHoldSeatsSafe(initialData.vendorHoldSeats));
        }
      }
      if (initialData.flightIncluded !== undefined) setFlightIncluded(initialData.flightIncluded);
      if (initialData.passportVisaRequired !== undefined) setPassportVisaRequired(initialData.passportVisaRequired);
      if (initialData.type === 'FOREIGN') {
        const mappedHotels = mapInitialHotelsToDrafts(initialData);
        setHotelOptions(mappedHotels);
        const mappedPrices = mappedHotels
          .map((h) => parseFloat(h.price))
          .filter((p) => Number.isFinite(p) && p > 0);
        if (mappedPrices.length > 0) {
          setBasePrice(String(Math.min(...mappedPrices)));
        }
        const fallbackStartForTransfers =
          initialData.startDate?.split('T')[0] || startDate;
        setIntercityTransfers(
          mapInitialTransfersToDrafts(initialData.intercityTransfers, fallbackStartForTransfers)
        );
        if (initialData.additionalCountries !== undefined) {
          setAdditionalCountries(
            Array.isArray(initialData.additionalCountries)
              ? initialData.additionalCountries.map((c) => String(c || '').trim()).filter(Boolean)
              : []
          );
        }
        const fallbackStart = initialData.startDate?.split('T')[0] || startDate;
        const fallbackEnd = initialData.endDate?.split('T')[0] || fallbackStart || endDate;
        if (initialData.flightDetails !== undefined) {
          setOutboundFlight(
            mapSegmentToDraft(initialData.flightDetails?.outbound, 'OUTBOUND', fallbackStart)
          );
          setReturnFlight(
            mapSegmentToDraft(initialData.flightDetails?.return, 'RETURN', fallbackEnd)
          );
          setAdditionalFlights(
            Array.isArray(initialData.flightDetails?.additionalFlights)
              ? initialData.flightDetails.additionalFlights.map((seg) =>
                  mapSegmentToDraft(seg, seg.direction || 'OUTBOUND_ALT', fallbackStart)
                )
              : []
          );
          outboundDateTouchedRef.current = Boolean(
            initialData.flightDetails?.outbound?.departureDate
          );
          returnDateTouchedRef.current = Boolean(
            initialData.flightDetails?.return?.departureDate
          );
        }
      } else {
        setAdditionalCountries([]);
        setIntercityTransfers([]);
      }
      if (initialData.itinerary && initialData.itinerary.length > 0) setItinerary(initialData.itinerary);
      if (initialData.inclusions && initialData.inclusions.length > 0) setInclusionsText(initialData.inclusions.join('\n'));
      if (initialData.exclusions && initialData.exclusions.length > 0) setExclusionsText(initialData.exclusions.join('\n'));
      if (initialData.images && initialData.images[0]) setImageUrl(initialData.images[0]);
      if (initialData.allowInstallments !== undefined) setAllowInstallments(initialData.allowInstallments);
      if (initialData.maxInstallmentMonths !== undefined) setMaxInstallmentMonths(initialData.maxInstallmentMonths);
      if (initialData.allowDeposit !== undefined) setAllowDeposit(initialData.allowDeposit);
      if (initialData.depositPercentage !== undefined) setDepositPercentage(initialData.depositPercentage);
      if (initialData.depositDueDaysBefore !== undefined) setDepositDueDaysBefore(initialData.depositDueDaysBefore);
    }
  }, [initialData, isEditMode, todayYmd]);

  const prevLiveHoldsRef = useRef<VendorHoldSeatItem[] | undefined>(liveVendorHoldSeats);
  useEffect(() => {
    if (liveVendorHoldSeats === undefined || liveVendorHoldSeats === prevLiveHoldsRef.current) {
      return;
    }
    prevLiveHoldsRef.current = liveVendorHoldSeats;
    if (type !== 'FOREIGN') {
      setVendorHoldSeats(parseVendorHoldSeatsSafe(liveVendorHoldSeats));
    }
  }, [liveVendorHoldSeats, type]);

  const prevLiveCapRef = useRef<number | undefined>(liveBusCapacity);
  useEffect(() => {
    if (liveBusCapacity === undefined || liveBusCapacity === prevLiveCapRef.current) {
      return;
    }
    prevLiveCapRef.current = liveBusCapacity;
    if (type !== 'FOREIGN' && Number.isFinite(liveBusCapacity) && liveBusCapacity > 0) {
      setBusCapacity(liveBusCapacity);
    }
  }, [liveBusCapacity, type]);

  const effectiveStartDate = useMemo(() => {
    if (!isEditMode && dateMode === 'MULTI') {
      const sorted = [...multiDates].sort((a, b) => a.localeCompare(b));
      return sorted[0] || startDate;
    }
    return startDate;
  }, [isEditMode, dateMode, multiDates, startDate]);

  const effectiveEndDate = useMemo(() => {
    if (!isEditMode && dateMode === 'MULTI') {
      const days = Math.max(1, Number(multiDurationDays) || 1);
      return days > 1 && effectiveStartDate
        ? addDaysYmd(effectiveStartDate, days - 1)
        : effectiveStartDate;
    }
    return endDate;
  }, [isEditMode, dateMode, multiDurationDays, effectiveStartDate, endDate]);

  useEffect(() => {
    if (type !== 'FOREIGN') return;
    if (!outboundDateTouchedRef.current && effectiveStartDate) {
      setOutboundFlight((prev) =>
        prev.departureDate === effectiveStartDate
          ? prev
          : applyFlightTimingChange(prev, { departureDate: effectiveStartDate })
      );
    }
  }, [type, effectiveStartDate]);

  useEffect(() => {
    if (type !== 'FOREIGN') return;
    if (!returnDateTouchedRef.current && effectiveEndDate) {
      setReturnFlight((prev) =>
        prev.departureDate === effectiveEndDate
          ? prev
          : applyFlightTimingChange(prev, { departureDate: effectiveEndDate })
      );
    }
  }, [type, effectiveEndDate]);

  const handleTypeChange = (newType: 'DOMESTIC' | 'FOREIGN') => {
    setType(newType);
    if (newType === 'FOREIGN') {
      setPricingMode('SINGLE');
      setVendorHoldSeats([]);
      // Switch region to foreign default if currently domestic
      const isForeignOption = FOREIGN_DESTINATION_GROUPS.some((g) =>
        g.options.some((o) => o.value === region)
      );
      if (!isForeignOption || !region) {
        setRegion('Turkey-Istanbul');
        setDestinationCountry('Türkiyə, İstanbul');
      }
      if (AZ_DEPARTURE_CITIES.some((c) => c.address === meetingPoint)) {
        setMeetingPoint('');
        setMeetingLatStr('');
        setMeetingLngStr('');
      }
      if (capacity === 48) {
        setCapacity(25);
      }
      if (hotelOptions.length === 0) {
        setHotelOptions([createEmptyHotelDraft(basePrice || '65')]);
      } else if (hotelOptions.length === 1 && !hotelOptions[0].price && basePrice) {
        setHotelOptions((prev) => [{ ...prev[0], price: basePrice }]);
      }
      if (!outboundFlight.departureDate && effectiveStartDate) {
        setOutboundFlight((prev) =>
          applyFlightTimingChange(prev, { departureDate: effectiveStartDate })
        );
      }
      if (!returnFlight.departureDate && effectiveEndDate) {
        setReturnFlight((prev) =>
          applyFlightTimingChange(prev, { departureDate: effectiveEndDate })
        );
      }
      if (inclusionsText === 'Komfortlu nəqliyyat\nBələdçi xidməti\nSəyahət sığortası') {
        setInclusionsText('Gediş-dönüş aviabiletləri\n4* Oteldə gecələmə\nSəhər yeməyi\nHava limanı transferi\nSəyahət sığortası');
      }
      if (exclusionsText === 'Nahar və şam yeməyi\nŞəxsi xərclər') {
        setExclusionsText('Viza rüsumu (tələb olunarsa)\nNahar və şam yeməkləri\nŞəxsi xərclər və muzey biletləri');
      }
    } else {
      setStep((prev) => Math.min(prev, 4));
      // Restore domestic multi-region route and default departure city when switching back
      if (selectedRegions.length === 0) {
        setSelectedRegions(['Shusha']);
        setRegion('Shusha');
      } else {
        setRegion(selectedRegions[0]);
      }
      setDestinationCountry('');
      if (!isEditMode && !meetingPoint.trim() && !meetingLatStr && !meetingLngStr) {
        setMeetingPoint(AZ_DEPARTURE_CITIES[0].address);
        setMeetingLatStr(String(AZ_DEPARTURE_CITIES[0].lat));
        setMeetingLngStr(String(AZ_DEPARTURE_CITIES[0].lng));
      }
      if (busCapacity === 25) {
        setBusCapacity(48);
      }
      if (inclusionsText.includes('aviabilet')) {
        setInclusionsText('Komfortlu nəqliyyat\nBələdçi xidməti\nSəyahət sığortası');
      }
      if (exclusionsText.includes('Viza')) {
        setExclusionsText('Nahar və şam yeməyi\nŞəxsi xərclər');
      }
    }
  };

  const handleAddRegion = (codeOrName: string) => {
    const meta = findAzRegion(codeOrName);
    const code = meta ? meta.code : codeOrName.trim();
    if (!code) return;
    if (selectedRegions.some((r) => r.toLowerCase() === code.toLowerCase())) {
      toast.info(`“${meta?.nameAz || getAzRegionLabel(code)}” artıq marşruta əlavə edilib.`);
      return;
    }
    const next = [...selectedRegions, code];
    setSelectedRegions(next);
    setRegion(next[0]);
  };

  const handleMoveRegion = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= selectedRegions.length) return;
    const next = [...selectedRegions];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    setSelectedRegions(next);
    setRegion(next[0] || '');
  };

  const handleRemoveRegion = (index: number) => {
    const next = selectedRegions.filter((_, idx) => idx !== index);
    setSelectedRegions(next);
    setRegion(next[0] || '');
  };

  const handleSelectDepartureCity = (city: AzDepartureCity) => {
    setMeetingPoint(city.address);
    setMeetingLatStr(String(city.lat));
    setMeetingLngStr(String(city.lng));
  };

  const parsedMeetingLat = parseFloat(meetingLatStr);
  const parsedMeetingLng = parseFloat(meetingLngStr);

  const mapPoints = useMemo(() => {
    if (type !== 'DOMESTIC') return [];
    return buildTourMapPoints({
      meetingPoint: meetingPoint.trim() || undefined,
      meetingLat: Number.isFinite(parsedMeetingLat) && parsedMeetingLat !== 0 ? parsedMeetingLat : undefined,
      meetingLng: Number.isFinite(parsedMeetingLng) && parsedMeetingLng !== 0 ? parsedMeetingLng : undefined,
      regions: selectedRegions,
    });
  }, [type, meetingPoint, parsedMeetingLat, parsedMeetingLng, selectedRegions]);

  const filteredRegionGroups = useMemo(() => {
    const q = regionSearch.trim().toLowerCase();
    if (!q) return AZ_REGION_GROUPS;
    return AZ_REGION_GROUPS.map((group) => ({
      group: group.group,
      options: group.options.filter(
        (opt) =>
          opt.nameAz.toLowerCase().includes(q) ||
          opt.code.toLowerCase().includes(q) ||
          (opt.popularSpot && opt.popularSpot.toLowerCase().includes(q)) ||
          opt.group.toLowerCase().includes(q) ||
          opt.aliases.some((a) => a.toLowerCase().includes(q))
      ),
    })).filter((group) => group.options.length > 0);
  }, [regionSearch]);

  const isSelectedKarabakh = useMemo(
    () => selectedRegions.some((r) => Boolean(findAzRegion(r)?.isKarabakh)),
    [selectedRegions]
  );

  const getAutoItineraryDateParams = () => {
    if (!isEditMode && dateMode === 'MULTI') {
      const sorted = [...multiDates].sort((a, b) => a.localeCompare(b));
      const baseStart = sorted[0] || startDate;
      const days = Math.max(1, Number(multiDurationDays) || 1);
      const baseEnd = days > 1 && baseStart ? addDaysYmd(baseStart, days - 1) : baseStart;
      return {
        startDate: baseStart,
        endDate: baseEnd,
        durationDays: days,
      };
    }
    return { startDate, endDate };
  };

  const handleRegenerateItinerary = () => {
    if (selectedRegions.length === 0) {
      toast.error('Marşrut yaratmaq üçün Addım 1-də ən azı 1 region seçin.');
      return;
    }
    const generated = buildAutoItineraryFromRoute({
      regions: selectedRegions,
      ...getAutoItineraryDateParams(),
      meetingPoint: meetingPoint.trim(),
      meetingLat: Number.isFinite(parsedMeetingLat) ? parsedMeetingLat : undefined,
      meetingLng: Number.isFinite(parsedMeetingLng) ? parsedMeetingLng : undefined,
    });
    setItinerary(generated);
    setAutoGeneratedNotice(true);
    toast.success('Tur proqramı seçilmiş region ardıcıllığına uyğun yeniləndi.');
  };

  const handleGoToStep = (nextStep: number) => {
    if (
      nextStep === 3 &&
      type === 'DOMESTIC' &&
      itinerary.length === 0 &&
      selectedRegions.length > 0
    ) {
      const generated = buildAutoItineraryFromRoute({
        regions: selectedRegions,
        ...getAutoItineraryDateParams(),
        meetingPoint: meetingPoint.trim(),
        meetingLat: Number.isFinite(parsedMeetingLat) ? parsedMeetingLat : undefined,
        meetingLng: Number.isFinite(parsedMeetingLng) ? parsedMeetingLng : undefined,
      });
      setItinerary(generated);
      setAutoGeneratedNotice(true);
      toast.info('Seçilmiş regionlara əsasən ilkin marşrut qrafiki avtomatik yaradıldı.');
    }
    setStep(nextStep);
  };

  const handlePricingModeChange = (nextMode: TourPricingMode) => {
    if (type !== 'DOMESTIC') return;
    setPricingMode(nextMode);
    if (nextMode === 'PACKAGES' && packageDrafts.length === 0) {
      setPackageDrafts(createStarterPackageDrafts(basePrice));
    }
  };

  const handleFillStandardTemplate = () => {
    setPackageDrafts(createTemplatePackageDrafts());
    toast.success('Ekonom / Standart / Full paket şablonu dolduruldu.');
  };

  const handleAddPackage = () => {
    if (packageDrafts.length >= MAX_DOMESTIC_PACKAGES) {
      toast.error(`Maksimum ${MAX_DOMESTIC_PACKAGES} paket əlavə edə bilərsiniz.`);
      return;
    }
    setPackageDrafts((prev) => [
      ...prev,
      {
        localKey: createLocalPackageKey(),
        name: '',
        price: '',
        inclusionsText: '',
      },
    ]);
  };

  const handleUpdatePackage = (
    localKey: string,
    field: 'name' | 'price' | 'inclusionsText',
    value: string
  ) => {
    setPackageDrafts((prev) =>
      prev.map((pkg) => (pkg.localKey === localKey ? { ...pkg, [field]: value } : pkg))
    );
  };

  const handleRemovePackage = (localKey: string) => {
    if (packageDrafts.length <= MIN_DOMESTIC_PACKAGES) {
      toast.info(
        'Paket formasında ən azı 2 paket olmalıdır. Tək qiymət üçün yuxarıdan “Tək qiymət” rejimini seçin.'
      );
      return;
    }
    setPackageDrafts((prev) => prev.filter((pkg) => pkg.localKey !== localKey));
  };

  const handleRegionChange = (newRegion: string) => {
    setRegion(newRegion);
    if (type === 'FOREIGN') {
      for (const group of FOREIGN_DESTINATION_GROUPS) {
        const opt = group.options.find(o => o.value === newRegion);
        if (opt) {
          setDestinationCountry(opt.label);
          break;
        }
      }
    }
  };

  const handleFileSelect = async (file: File) => {
    setUploadError(null);
    setUploadSuccess(null);

    if (!file.type.startsWith('image/')) {
      setUploadError('Yalnız şəkil faylları (JPG, PNG, WEBP, AVIF və s.) qəbul olunur.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setUploadError('Şəkil ölçüsü maksimum 5MB ola bilər.');
      return;
    }

    try {
      setIsUploading(true);
      const res = await uploadApi.uploadImage(file);
      if (res && res.url) {
        setImageUrl(res.url);
        setUploadSuccess('Şəkil uğurla kompüterinizdən yükləndi!');
      }
    } catch (err: any) {
      console.error('Şəkil yüklənmə xətası:', err);
      setUploadError(err.response?.data?.message || 'Şəkil yüklənərkən xəta baş verdi. Yenidən cəhd edin.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      handleFileSelect(files[0]);
    }
  };

  const handleRemoveImage = () => {
    setImageUrl('');
    setUploadError(null);
    setUploadSuccess(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleAddAdditionalCountry = (rawCountry: string) => {
    const trimmed = rawCountry.trim();
    if (!trimmed) return;
    const normalized = trimmed.toLowerCase();
    const primaryNormalized = destinationCountry.trim().toLowerCase();

    if (primaryNormalized && normalized === primaryNormalized) {
      toast.info(`“${trimmed}” artıq əsas istiqamət kimi qeyd olunub.`);
      return;
    }
    if (additionalCountries.some((c) => c.trim().toLowerCase() === normalized)) {
      toast.info(`“${trimmed}” artıq əlavə ölkələr siyahısındadır.`);
      return;
    }
    setAdditionalCountries((prev) => [...prev, trimmed]);
    setCustomCountryInput('');
  };

  const handleRemoveAdditionalCountry = (index: number) => {
    setAdditionalCountries((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleMoveAdditionalCountry = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= additionalCountries.length) return;
    setAdditionalCountries((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const totalSteps = type === 'FOREIGN' ? 7 : 4;
  const itineraryStepNum = type === 'FOREIGN' ? 5 : 3;
  const mediaStepNum = type === 'FOREIGN' ? 6 : 4;

  const steps =
    type === 'FOREIGN'
      ? [
          { num: 1, label: 'Əsas Məlumatlar' },
          { num: 2, label: 'Hotel Məlumatları' },
          { num: 3, label: 'Uçuş Detalları' },
          { num: 4, label: 'Transferlər' },
          { num: 5, label: 'Marşrut Qrafiki' },
          { num: 6, label: 'Təminatlar & Şəkillər' },
          { num: 7, label: 'Overview' },
        ]
      : [
          { num: 1, label: 'Əsas Məlumatlar' },
          { num: 2, label: 'Avtobus & Yerlər' },
          { num: 3, label: 'Marşrut Qrafiki' },
          { num: 4, label: 'Təminatlar & Şəkillər' },
        ];

  const validHotelPrices = useMemo(
    () =>
      hotelOptions
        .map((h) => parseFloat(h.price))
        .filter((p) => Number.isFinite(p) && p > 0),
    [hotelOptions]
  );

  const minHotelPrice = useMemo(
    () => (validHotelPrices.length > 0 ? Math.min(...validHotelPrices) : null),
    [validHotelPrices]
  );

  const syncBasePriceFromHotels = (nextHotels: ForeignHotelOptionDraft[]) => {
    const prices = nextHotels
      .map((h) => parseFloat(h.price))
      .filter((p) => Number.isFinite(p) && p > 0);
    if (prices.length > 0) {
      setBasePrice(String(Math.min(...prices)));
    }
  };

  const handleAddHotelOption = () => {
    setHotelOptions((prev) => [...prev, createEmptyHotelDraft('')]);
  };

  const handleUpdateHotelOption = (
    id: string,
    field: keyof Omit<ForeignHotelOptionDraft, 'id'>,
    value: string
  ) => {
    setHotelOptions((prev) => {
      const next = prev.map((h) => (h.id === id ? { ...h, [field]: value } : h));
      if (field === 'price') {
        syncBasePriceFromHotels(next);
      }
      return next;
    });
  };

  const handleRemoveHotelOption = (id: string) => {
    if (hotelOptions.length <= 1) {
      toast.info('Ən azı 1 hotel seçimi olmalıdır.');
      return;
    }
    setHotelOptions((prev) => {
      const next = prev.filter((h) => h.id !== id);
      syncBasePriceFromHotels(next);
      return next;
    });
  };

  const handleAddTransfer = () => {
    const defaultDate = effectiveStartDate || startDate || getFutureDateString(1);
    setIntercityTransfers((prev) => [...prev, createEmptyTransferDraft(defaultDate)]);
  };

  const handleUpdateTransfer = (
    id: string,
    patch: Partial<TransferItemDraft>
  ) => {
    setIntercityTransfers((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleRemoveTransfer = (id: string) => {
    setIntercityTransfers((prev) => prev.filter((item) => item.id !== id));
  };

  const currentFlightDetails = useMemo<TourFlightDetails | null>(() => {
    if (type !== 'FOREIGN' || !flightIncluded) return null;
    return {
      outbound: serializeFlightDraft(outboundFlight),
      return: serializeFlightDraft(returnFlight),
      additionalFlights: additionalFlights.map(serializeFlightDraft),
    };
  }, [type, flightIncluded, outboundFlight, returnFlight, additionalFlights]);

  const serializedTransfers = useMemo<TourTransferItem[]>(() => {
    if (type !== 'FOREIGN') return [];
    return intercityTransfers.map(serializeTransferDraft);
  }, [type, intercityTransfers]);

  const foreignChronologicalTimeline = useMemo(() => {
    if (type !== 'FOREIGN') return [];
    return buildForeignChronologicalTimeline({
      startDate: effectiveStartDate,
      flightIncluded,
      flightDetails: currentFlightDetails,
      intercityTransfers: serializedTransfers,
      itinerary,
    });
  }, [
    type,
    effectiveStartDate,
    flightIncluded,
    currentFlightDetails,
    serializedTransfers,
    itinerary,
  ]);

  const validateStep1 = (): boolean => {
    if (!title || !title.trim()) {
      toast.error('Zəhmət olmasa turun başlığını daxil edin.');
      return false;
    }
    if (type === 'DOMESTIC' && selectedRegions.length === 0) {
      toast.error('Zəhmət olmasa ən azı 1 Azərbaycan regionu seçin.');
      return false;
    }
    if (type === 'DOMESTIC' && pricingMode === 'PACKAGES') {
      if (packageDrafts.length < MIN_DOMESTIC_PACKAGES) {
        toast.error(`Paket formasında ən azı ${MIN_DOMESTIC_PACKAGES} paket olmalıdır.`);
        return false;
      }
      if (packageDrafts.length > MAX_DOMESTIC_PACKAGES) {
        toast.error(`Maksimum ${MAX_DOMESTIC_PACKAGES} paket əlavə edə bilərsiniz.`);
        return false;
      }

      const seenNames = new Set<string>();
      for (let i = 0; i < packageDrafts.length; i += 1) {
        const pkg = packageDrafts[i];
        const trimmedName = pkg.name.trim();
        if (!trimmedName) {
          toast.error(`Zəhmət olmasa ${i + 1}-ci paketin adını daxil edin.`);
          return false;
        }
        const lowerName = trimmedName.toLowerCase();
        if (seenNames.has(lowerName)) {
          toast.error(`Paket adları təkrarsız olmalıdır: “${trimmedName}”.`);
          return false;
        }
        seenNames.add(lowerName);

        const parsedPrice = parseFloat(pkg.price);
        if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
          toast.error(`“${trimmedName}” paketinin qiyməti 0-dan böyük olmalıdır.`);
          return false;
        }

        const lines = parsePackageInclusions(pkg.inclusionsText);
        if (lines.length === 0) {
          toast.error(`“${trimmedName}” paketinə ən azı 1 xidmət/təminat daxil edin.`);
          return false;
        }
      }
    } else if (!basePrice || parseFloat(basePrice) <= 0) {
      toast.error('Zəhmət olmasa turun qiymətini daxil edin.');
      return false;
    }
    if (!isEditMode && dateMode === 'MULTI') {
      if (multiDates.length < 1) {
        toast.error('Zəhmət olmasa təqvimdən ən azı 1 çıxış tarixi seçin.');
        return false;
      }
      if (!multiDurationDays || multiDurationDays < 1) {
        toast.error('Zəhmət olmasa turun müddətini (gün sayı) düzgün daxil edin.');
        return false;
      }
    } else {
      if (!startDate || !endDate) {
        toast.error('Zəhmət olmasa turun başlama və bitmə tarixini seçin.');
        return false;
      }
      if (new Date(endDate) < new Date(startDate)) {
        toast.error('Bitmə tarixi başlama tarixindən əvvəl ola bilməz.');
        return false;
      }
    }
    return true;
  };

  const validateStep2 = (): boolean => {
    if (type === 'FOREIGN') {
      if (hotelOptions.length < 1) {
        toast.error('Ən azı 1 hotel məlumatı əlavə edilməlidir.');
        return false;
      }
      for (let i = 0; i < hotelOptions.length; i += 1) {
        const h = hotelOptions[i];
        if (!h.hotelName.trim()) {
          toast.error(`Zəhmət olmasa ${i + 1}-ci otelin adını daxil edin.`);
          return false;
        }
        if (!h.hotelCategory.trim()) {
          toast.error(`“${h.hotelName.trim()}” üçün ulduz / kateqoriya seçin.`);
          return false;
        }
        const parsedPrice = parseFloat(h.price);
        if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
          toast.error(`“${h.hotelName.trim()}” üçün turun qiyməti 0-dan böyük olmalıdır.`);
          return false;
        }
      }
      if (!capacity || capacity < 1) {
        toast.error('Zəhmət olmasa maksimum qrup tutumunu daxil edin.');
        return false;
      }
      return true;
    }

    if (!busCapacity || busCapacity < 1) {
      toast.error('Zəhmət olmasa nəqliyyat vasitəsinin oturacaq sayını təyin edin.');
      return false;
    }

    const bookedList = (bookedSeatNumbers || []).filter((n) => Number.isInteger(n) && n > 0);
    if (bookedList.length > 0) {
      const maxBooked = Math.max(...bookedList);
      if (maxBooked > busCapacity) {
        toast.error(
          `Bu turda #${maxBooked} nömrəli oturacaqda artıq bron var. Nəqliyyat tutumu ən azı ${maxBooked} yer olmalıdır.`
        );
        return false;
      }
    }

    const bookedSet = new Set(bookedList);
    const activeHolds = vendorHoldSeats.filter(
      (h) => h.seatNumber >= 1 && h.seatNumber <= busCapacity && !bookedSet.has(h.seatNumber)
    );
    const sellable = busCapacity - activeHolds.length;
    if (sellable < 1) {
      toast.error('Satış üçün ən azı 1 açıq yer qalmalıdır. Bloklanmış oturacaqlardan bəzilərini açın.');
      return false;
    }
    return true;
  };

  const validateFlightSegment = (draft: FlightSegmentDraft, segmentName: string): boolean => {
    if (!resolveDraftAirline(draft)) {
      toast.error(`${segmentName}: zəhmət olmasa aviaşirkəti seçin və ya daxil edin.`);
      return false;
    }
    if (!draft.departureDate) {
      toast.error(`${segmentName}: zəhmət olmasa çıxma tarixini seçin.`);
      return false;
    }
    if (!draft.departureTime || !draft.arrivalTime) {
      toast.error(`${segmentName}: zəhmət olmasa çıxma və çatma saatlarını daxil edin.`);
      return false;
    }
    if (draft.isNextDay && draft.arrivalDate && draft.arrivalDate < draft.departureDate) {
      toast.error(`${segmentName}: eniş tarixi çıxma tarixindən əvvəl ola bilməz.`);
      return false;
    }
    if (resolveDraftDurationMinutes(draft) <= 0) {
      toast.error(`${segmentName}: uçuş müddəti 0-dan böyük olmalıdır.`);
      return false;
    }
    return true;
  };

  const validateStep3 = (): boolean => {
    if (type !== 'FOREIGN' || !flightIncluded) {
      return true;
    }
    if (!validateFlightSegment(outboundFlight, 'Gediş bileti')) {
      return false;
    }
    if (!validateFlightSegment(returnFlight, 'Dönüş bileti')) {
      return false;
    }
    for (let i = 0; i < additionalFlights.length; i += 1) {
      const seg = additionalFlights[i];
      const segTitle = seg.label.trim()
        ? `Əlavə uçuş (${seg.label.trim()})`
        : `Əlavə uçuş #${i + 1} (${getFlightDirectionLabel(seg.direction)})`;
      if (!validateFlightSegment(seg, segTitle)) {
        return false;
      }
    }
    return true;
  };

  const validateStep4 = (): boolean => {
    if (type !== 'FOREIGN' || intercityTransfers.length === 0) {
      return true;
    }
    for (let i = 0; i < intercityTransfers.length; i += 1) {
      const tr = intercityTransfers[i];
      const prefix = `Transfer #${i + 1}`;
      if (!resolveDraftTransportType(tr)) {
        toast.error(`${prefix}: zəhmət olmasa nəqliyyat növünü seçin və ya daxil edin.`);
        return false;
      }
      if (!tr.fromLocation.trim()) {
        toast.error(`${prefix}: zəhmət olmasa haradan çıxış məntəqəsini daxil edin.`);
        return false;
      }
      if (!tr.toLocation.trim()) {
        toast.error(`${prefix}: zəhmət olmasa haraya çatma məntəqəsini daxil edin.`);
        return false;
      }
      if (!tr.transferDate.trim()) {
        toast.error(`${prefix}: zəhmət olmasa transfer tarixini seçin.`);
        return false;
      }
      if (!tr.transferTime.trim()) {
        toast.error(`${prefix}: zəhmət olmasa transfer saatını daxil edin.`);
        return false;
      }
    }
    return true;
  };

  const validateStep5 = (): boolean => true;

  const validateStep6 = (): boolean => {
    if (!imageUrl || !imageUrl.trim()) {
      toast.error(
        `Zəhmət olmasa ${mediaStepNum}-cı mərhələdə turun əsas şəklini kompüterinizdən yükləyin və ya URL daxil edin.`
      );
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 1 && !validateStep1()) {
      return;
    }
    if (step === 2 && !validateStep2()) {
      return;
    }
    if (step === 3 && type === 'FOREIGN' && !validateStep3()) {
      return;
    }
    if (step === 4 && type === 'FOREIGN' && !validateStep4()) {
      return;
    }
    if (step === 5 && type === 'FOREIGN' && !validateStep5()) {
      return;
    }
    if (step === 6 && type === 'FOREIGN' && !validateStep6()) {
      return;
    }
    // Yalnız sonuncu mərhələdə form submit oluna bilər
    if (step < totalSteps) {
      handleGoToStep(step + 1);
      return;
    }
    if (!validateStep1()) {
      setStep(1);
      return;
    }
    if (!validateStep2()) {
      setStep(2);
      return;
    }
    if (type === 'FOREIGN' && !validateStep3()) {
      setStep(3);
      return;
    }
    if (type === 'FOREIGN' && !validateStep4()) {
      setStep(4);
      return;
    }
    if (type === 'FOREIGN' && !validateStep5()) {
      setStep(5);
      return;
    }
    if (!imageUrl || !imageUrl.trim()) {
      toast.error(
        `Zəhmət olmasa ${mediaStepNum}-cı mərhələdə turun əsas şəklini kompüterinizdən yükləyin və ya URL daxil edin.`
      );
      setStep(mediaStepNum);
      return;
    }

    const isForeign = type === 'FOREIGN';
    const isDomesticPackages = !isForeign && pricingMode === 'PACKAGES';
    const normalizedPackages = isDomesticPackages
      ? packageDrafts.map((pkg, idx) => ({
          ...(pkg.id ? { id: pkg.id } : {}),
          name: pkg.name.trim(),
          price: Math.round((parseFloat(pkg.price) || 0) * 100) / 100,
          inclusions: parsePackageInclusions(pkg.inclusionsText),
          sortOrder: idx,
        }))
      : undefined;

    const minPackagePrice =
      normalizedPackages && normalizedPackages.length > 0
        ? Math.min(...normalizedPackages.map((p) => p.price))
        : 0;

    const derivedInclusions =
      isDomesticPackages && normalizedPackages
        ? Array.from(new Set(normalizedPackages.flatMap((p) => p.inclusions)))
        : inclusionsText.split('\n').filter((s) => s.trim().length > 0);

    const hasValidCoords =
      !isForeign &&
      Number.isFinite(parsedMeetingLat) &&
      Number.isFinite(parsedMeetingLng) &&
      parsedMeetingLat !== 0 &&
      parsedMeetingLng !== 0;

    const bookedSet = new Set(
      (bookedSeatNumbers || []).filter((n) => Number.isInteger(n) && n > 0)
    );
    const activeHolds = isForeign
      ? []
      : vendorHoldSeats
          .filter(
            (h) =>
              Number.isInteger(h.seatNumber) &&
              h.seatNumber >= 1 &&
              h.seatNumber <= busCapacity &&
              !bookedSet.has(h.seatNumber)
          )
          .sort((a, b) => a.seatNumber - b.seatNumber);
    const sellableCapacity = isForeign
      ? parseInt(capacity.toString(), 10) || 20
      : Math.max(1, busCapacity - activeHolds.length);

    const isMultiMode = !isEditMode && dateMode === 'MULTI';
    const sortedMultiDates = isMultiMode
      ? [...multiDates].sort((a, b) => a.localeCompare(b))
      : [];
    const normalizedMultiDays = Math.max(1, Number(multiDurationDays) || 1);
    const departureDatesPayload = isMultiMode
      ? sortedMultiDates.map((ymd) => {
          const endYmd =
            normalizedMultiDays > 1 ? addDaysYmd(ymd, normalizedMultiDays - 1) : ymd;
          return {
            startDate: new Date(ymd).toISOString(),
            endDate: new Date(endYmd).toISOString(),
          };
        })
      : undefined;

    const primaryStartDateIso = isMultiMode
      ? departureDatesPayload![0].startDate
      : new Date(startDate).toISOString();
    const primaryEndDateIso = isMultiMode
      ? (departureDatesPayload![0].endDate || departureDatesPayload![0].startDate)
      : new Date(endDate).toISOString();

    const primaryRegion = isForeign ? region : selectedRegions[0] || region || 'Shusha';
    const serializedHotels: ForeignHotelOption[] | undefined = isForeign
      ? hotelOptions.map((h, idx) => serializeHotelDraft(h, idx))
      : undefined;
    const computedForeignBasePrice =
      isForeign && serializedHotels && serializedHotels.length > 0
        ? Math.min(...serializedHotels.map((h) => h.price).filter((p) => p > 0))
        : parseFloat(basePrice) || 0;
    const primaryHotel = serializedHotels?.[0];

    const payload: TourWizardSubmitPayload = {
      title,
      description,
      type,
      region: primaryRegion,
      regions: isForeign ? undefined : selectedRegions,
      destinationCountry: isForeign ? destinationCountry : undefined,
      additionalCountries: isForeign ? additionalCountries : undefined,
      basePrice: isDomesticPackages
        ? minPackagePrice
        : isForeign
        ? computedForeignBasePrice
        : (parseFloat(basePrice) || 0),
      pricingMode: isForeign ? 'SINGLE' : pricingMode,
      packages: isDomesticPackages ? normalizedPackages : (isForeign ? undefined : []),
      startDate: primaryStartDateIso,
      endDate: primaryEndDateIso,
      ...(departureDatesPayload ? { departureDates: departureDatesPayload } : {}),
      ...(isForeign ? {} : { meetingPoint: meetingPoint.trim() }),
      meetingLat: hasValidCoords ? parsedMeetingLat : undefined,
      meetingLng: hasValidCoords ? parsedMeetingLng : undefined,
      meetingPointLat: hasValidCoords ? parsedMeetingLat : undefined,
      meetingPointLng: hasValidCoords ? parsedMeetingLng : undefined,
      images: [imageUrl],
      capacity: sellableCapacity,
      busCapacity: isForeign ? undefined : busCapacity,
      busType: isForeign ? undefined : busType,
      transportType: isForeign ? undefined : busType,
      vendorHoldSeats: isForeign ? undefined : activeHolds,
      hotelName: isForeign
        ? (primaryHotel?.hotelName || destinationCountry || 'Standart Otel')
        : undefined,
      hotelCategory: isForeign ? (primaryHotel?.hotelCategory || '4*') : undefined,
      mealPlan: isForeign ? primaryHotel?.mealPlan : undefined,
      hotelOptions: serializedHotels,
      intercityTransfers: isForeign ? serializedTransfers : undefined,
      flightIncluded: isForeign ? flightIncluded : false,
      flightDetails: currentFlightDetails,
      passportVisaRequired: isForeign ? passportVisaRequired : false,
      hasFlight: isForeign ? flightIncluded : false,
      hasVisaSupport: false,
      inclusions: derivedInclusions,
      exclusions: exclusionsText.split('\n').filter((s) => s.trim().length > 0),
      itinerary,
      isKarabakh: !isForeign && isSelectedKarabakh,
      allowInstallments,
      maxInstallmentMonths: allowInstallments ? maxInstallmentMonths : undefined,
      allowDeposit,
      depositPercentage: allowDeposit ? depositPercentage : undefined,
      depositDueDaysBefore: allowDeposit ? depositDueDaysBefore : undefined,
    };
    await onSubmit(payload);
  };

  const validPackagePrices = packageDrafts
    .map((pkg) => parseFloat(pkg.price))
    .filter((val) => Number.isFinite(val) && val > 0);
  const startingPackagePrice = validPackagePrices.length > 0 ? Math.min(...validPackagePrices) : null;
  const maxPackagePrice = validPackagePrices.length > 0 ? Math.max(...validPackagePrices) : null;

  const renderScheduleSection = () => (
    <div className="vendor-grid-full vendor-schedule-section">
      <div className="vendor-schedule-header">
        <div>
          <label className="vendor-field-label">Tur Tarixləri</label>
          <p className="vendor-schedule-sub">
            {isEditMode
              ? 'Turun başlama və bitmə tarixini yeniləyin'
              : 'Tək səfər və ya təqvimlə birdən çox həftəsonu / seriya tarixi seçin'}
          </p>
        </div>

        {!isEditMode && (
          <div className="vendor-date-mode-toggle" role="tablist" aria-label="Tarix rejimi">
            <button
              type="button"
              role="tab"
              aria-selected={dateMode === 'SINGLE'}
              className={`vendor-date-mode-btn ${dateMode === 'SINGLE' ? 'active' : ''}`}
              onClick={() => setDateMode('SINGLE')}
            >
              <Calendar size={14} />
              <span>Tək tarix</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={dateMode === 'MULTI'}
              className={`vendor-date-mode-btn ${dateMode === 'MULTI' ? 'active' : ''}`}
              onClick={() => setDateMode('MULTI')}
            >
              <CalendarDays size={14} />
              <span>Çoxlu tarix (Təqvim / Həftəsonu)</span>
            </button>
          </div>
        )}
      </div>

      {!isEditMode && dateMode === 'MULTI' ? (
        <div className="vendor-multi-date-panel">
          <div className="vendor-multi-duration-row">
            <div className="vendor-multi-duration-input-wrap">
              <Input
                label="Turun müddəti (gün)"
                type="number"
                min={1}
                max={30}
                value={String(multiDurationDays)}
                onChange={(e) =>
                  setMultiDurationDays(
                    Math.max(1, Math.min(30, parseInt(e.target.value, 10) || 1))
                  )
                }
              />
            </div>
            <div className="vendor-multi-duration-hint">
              <Clock size={15} />
              <span>
                Seçilən hər başlanğıc tarixi üçün bitmə tarixi avtomatik{' '}
                <strong>{multiDurationDays} gün</strong> üzərindən hesablanacaq (Addım 3 marşrutu da buna uyğun qurulur).
              </span>
            </div>
          </div>

          <TourMultiDateCalendar
            selectedDates={multiDates}
            onChange={setMultiDates}
            minDate={todayYmd}
            durationDays={multiDurationDays}
            showPresets
            showSelectedSummary
          />
        </div>
      ) : (
        <div className="vendor-single-dates-grid">
          <Input
            label="Başlama Tarixi"
            type="date"
            min={!isEditMode ? todayYmd : undefined}
            value={startDate}
            onChange={(e) => {
              const nextStart = e.target.value;
              setStartDate(nextStart);
              if (endDate && nextStart && endDate < nextStart) {
                setEndDate(nextStart);
              }
            }}
            required
          />
          <Input
            label="Bitmə Tarixi"
            type="date"
            min={!isEditMode ? (startDate || todayYmd) : (startDate || undefined)}
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            required
          />
        </div>
      )}
    </div>
  );

  return (
    <form 
      onSubmit={handleSubmit} 
      onKeyDown={(e) => {
        // Input sahələrində Enter basıldıqda səhvən submit olmasının qarşısını alırıq
        if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
          e.preventDefault();
        }
      }}
      className="vendor-wizard-form"
    >
      {/* Step Indicator Header */}
      <div className="vendor-wizard-steps">
        {steps.map((s) => (
          <div
            key={s.num}
            className={`vendor-wizard-step-item ${step === s.num ? 'active' : ''} ${
              step > s.num ? 'completed' : ''
            }`}
            onClick={() => s.num < step && setStep(s.num)}
          >
            <div className="vendor-step-bubble">
              {step > s.num ? <Check size={14} /> : s.num}
            </div>
            <span className="vendor-step-label">{s.label}</span>
          </div>
        ))}
      </div>

      {/* Step 1: Core Details */}
      {step === 1 && (
        <Card variant="default" className="vendor-wizard-card">
          <div className="vendor-wizard-card-header">
            <FileText size={20} className="vendor-wizard-header-icon" />
            <div>
              <h3>1. Əsas Tur Təfərrüatları</h3>
              <p className="vendor-wizard-header-sub">Turun növünü, istiqamətini və əsas qiymətini təyin edin</p>
            </div>
          </div>

          <div className="vendor-wizard-grid">
            {/* Category Selector Cards */}
            <div className="vendor-grid-full">
              <label className="vendor-field-label">Tur Kateqoriyasını Seçin</label>
              <div className="vendor-category-selector">
                <div
                  className={`vendor-category-card ${type === 'DOMESTIC' ? 'selected' : ''}`}
                  onClick={() => handleTypeChange('DOMESTIC')}
                >
                  <div className="vendor-category-icon-wrap domestic">
                    <MapPin size={22} />
                  </div>
                  <div className="vendor-category-text">
                    <div className="vendor-category-header-row">
                      <span className="vendor-category-title">Daxili Tur</span>
                      <span className="vendor-category-flag">AZ</span>
                    </div>
                    <p className="vendor-category-desc">Azərbaycan və Qarabağ bölgələrinə avtobus və mikroavtobus səfərləri</p>
                  </div>
                  <div className="vendor-category-radio">
                    <div className="vendor-category-radio-inner" />
                  </div>
                </div>

                <div
                  className={`vendor-category-card ${type === 'FOREIGN' ? 'selected' : ''}`}
                  onClick={() => handleTypeChange('FOREIGN')}
                >
                  <div className="vendor-category-icon-wrap foreign">
                    <Plane size={22} />
                  </div>
                  <div className="vendor-category-text">
                    <div className="vendor-category-header-row">
                      <span className="vendor-category-title">Xarici Tur</span>
                      <span className="vendor-category-flag">INTL</span>
                    </div>
                    <p className="vendor-category-desc">Beynəlxalq ölkələrə, otel qonaqlamalı və aviabiletli paket turlar</p>
                  </div>
                  <div className="vendor-category-radio">
                    <div className="vendor-category-radio-inner" />
                  </div>
                </div>
              </div>
            </div>

            <div className="vendor-grid-full">
              <Input
                label="Turun Başlığı"
                placeholder={type === 'DOMESTIC' ? "Məs: Şuşa Zəfər Turu (2 Gün / 1 Gecə)" : "Məs: İstanbul Möcüzələri (4 Gün / 3 Gecə)"}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            {type === 'FOREIGN' ? (
              <>
                {/* Foreign Single Region Dropdown */}
                <div className="vendor-grid-half">
                  <label className="vendor-field-label">Xarici Ölkə / İstiqamət</label>
                  <select
                    className="vendor-select-field"
                    value={region}
                    onChange={(e) => handleRegionChange(e.target.value)}
                  >
                    {FOREIGN_DESTINATION_GROUPS.map((group) => (
                      <optgroup key={group.group} label={group.group}>
                        {group.options.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                <div className="vendor-grid-half">
                  <Input
                    label="Dəqiq Ölkə və Şəhər"
                    placeholder="Məs: Türkiyə, İstanbul və ya BƏƏ, Dubay"
                    value={destinationCountry}
                    onChange={(e) => setDestinationCountry(e.target.value)}
                    required
                  />
                </div>

                <div className="vendor-grid-half">
                  <Input
                    label={
                      hotelOptions.length > 1
                        ? 'Başlanğıc Qiymət (AZN / ən sərfəli otel)'
                        : 'Paket Qiyməti (AZN / 1 nəfər)'
                    }
                    type="number"
                    min="1"
                    step="any"
                    value={
                      hotelOptions.length > 1 && minHotelPrice !== null
                        ? String(minHotelPrice)
                        : basePrice
                    }
                    disabled={hotelOptions.length > 1}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBasePrice(val);
                      setHotelOptions((prev) =>
                        prev.length === 0
                          ? [createEmptyHotelDraft(val)]
                          : prev.map((h, idx) => (idx === 0 ? { ...h, price: val } : h))
                      );
                    }}
                    required
                  />
                  {hotelOptions.length > 1 ? (
                    <div className="vendor-foreign-price-sync-note">
                      <span>
                        Addım 2-də {hotelOptions.length} hotel əlavə edilib. Başlanğıc qiymət ən sərfəli otelə görə avtomatik hesablanır.
                      </span>
                      <button
                        type="button"
                        className="vendor-foreign-price-jump-btn"
                        onClick={() => {
                          if (validateStep1()) handleGoToStep(2);
                        }}
                      >
                        Addım 2-yə keç
                      </button>
                    </div>
                  ) : (
                    <span className="vendor-foreign-price-helper">
                      Bu qiymət Addım 2-dəki 1-ci otel seçimi ilə avtomatik sinxronlaşdırılır.
                    </span>
                  )}
                </div>

                {/* Additional Foreign Countries (Multi-Country Tour Support) */}
                <div className="vendor-grid-full vendor-additional-countries-section">
                  <div className="vendor-additional-countries-header">
                    <div>
                      <label className="vendor-field-label">
                        Əlavə Ölkələr (əgər başqa ölkələr də varsa)
                      </label>
                      <p className="vendor-multi-region-sub">
                        Tur bir neçə ölkəni əhatə edirsə (məs: İtaliya → Fransa → İsveçrə), digər ölkələri ardıcıllıqla əlavə edin
                      </p>
                    </div>
                    {additionalCountries.length > 0 && (
                      <span className="vendor-additional-countries-badge">
                        <Globe size={13} />
                        <span>+{additionalCountries.length} əlavə ölkə</span>
                      </span>
                    )}
                  </div>

                  <div className="vendor-additional-countries-controls">
                    <select
                      className="vendor-select-field"
                      value=""
                      onChange={(e) => {
                        if (e.target.value) {
                          handleAddAdditionalCountry(e.target.value);
                        }
                      }}
                    >
                      <option value="">+ Kataloqdan ölkə seçin...</option>
                      {FOREIGN_COUNTRY_GROUPS.map((group) => (
                        <optgroup key={group.group} label={group.group}>
                          {group.options.map((country) => {
                            const lowerName = country.nameAz.toLowerCase();
                            const alreadyPicked =
                              additionalCountries.some(
                                (c) => c.trim().toLowerCase() === lowerName
                              ) ||
                              (destinationCountry.trim().toLowerCase() === lowerName &&
                                Boolean(destinationCountry.trim()));
                            return (
                              <option
                                key={country.code}
                                value={country.nameAz}
                                disabled={alreadyPicked}
                              >
                                {country.nameAz}
                                {alreadyPicked ? ' ✓' : ''}
                              </option>
                            );
                          })}
                        </optgroup>
                      ))}
                    </select>

                    <div className="vendor-custom-country-input-group">
                      <input
                        type="text"
                        className="vendor-form-input"
                        placeholder="Digər ölkə əlavə et (məs: Portuqaliya)"
                        value={customCountryInput}
                        onChange={(e) => setCustomCountryInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddAdditionalCountry(customCountryInput);
                          }
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleAddAdditionalCountry(customCountryInput)}
                        disabled={!customCountryInput.trim()}
                      >
                        <Plus size={14} />
                        <span>Əlavə et</span>
                      </Button>
                    </div>
                  </div>

                  {additionalCountries.length > 0 && (
                    <div className="vendor-additional-countries-list">
                      {additionalCountries.map((countryName, idx) => (
                        <div key={`${countryName}-${idx}`} className="vendor-country-pill">
                          <span className="vendor-country-pill-num">{idx + 1}.</span>
                          <span className="vendor-country-pill-name">{countryName}</span>
                          <div className="vendor-country-pill-actions">
                            <button
                              type="button"
                              className="vendor-region-ctrl-btn"
                              onClick={() => handleMoveAdditionalCountry(idx, -1)}
                              disabled={idx === 0}
                              title="Əvvələ çək"
                              aria-label={`${countryName} ölkəsini əvvələ çək`}
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              className="vendor-region-ctrl-btn"
                              onClick={() => handleMoveAdditionalCountry(idx, 1)}
                              disabled={idx === additionalCountries.length - 1}
                              title="Sonraya çək"
                              aria-label={`${countryName} ölkəsini sonraya çək`}
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              className="vendor-region-ctrl-btn remove"
                              onClick={() => handleRemoveAdditionalCountry(idx)}
                              title="Ölkəni sil"
                              aria-label={`${countryName} ölkəsini sil`}
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {renderScheduleSection()}
              </>
            ) : (
              <>
                {/* Ordered Multi-Region Route Selector (Domestic) */}
                <div className="vendor-grid-full vendor-multi-region-section">
                  <div className="vendor-multi-region-header">
                    <div>
                      <label className="vendor-field-label">
                        Azərbaycan Marşrutu (Sıralı Region Seçimi)
                      </label>
                      <p className="vendor-multi-region-sub">
                        Gediləcək bölgələri səfər ardıcıllığı ilə seçin (məs: 1. İsmayıllı → 2. Qəbələ → 3. Qax)
                      </p>
                    </div>
                    {isSelectedKarabakh && (
                      <span className="vendor-karabakh-auto-badge">
                        <Compass size={13} />
                        <span>Qarabağ / Şərqi Zəngəzur marşrutu</span>
                      </span>
                    )}
                  </div>

                  <div className="vendor-region-picker-controls">
                    <div className="vendor-region-search-wrap">
                      <Search size={16} className="vendor-region-search-icon" />
                      <input
                        type="text"
                        className="vendor-region-search-input"
                        placeholder="Rayon, şəhər və ya məşhur məkan axtar (məs: İsmayıllı, Lahıc, Şuşa)..."
                        value={regionSearch}
                        onChange={(e) => setRegionSearch(e.target.value)}
                      />
                      {regionSearch && (
                        <button
                          type="button"
                          className="vendor-region-search-clear"
                          onClick={() => setRegionSearch('')}
                          title="Axtarışı təmizlə"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>

                    <select
                      className="vendor-select-field vendor-region-add-select"
                      value=""
                      onChange={(e) => {
                        if (e.target.value) {
                          handleAddRegion(e.target.value);
                        }
                      }}
                    >
                      <option value="">+ Siyahıdan region əlavə et...</option>
                      {filteredRegionGroups.map((group) => (
                        <optgroup key={group.group} label={group.group}>
                          {group.options.map((opt) => {
                            const alreadyPicked = selectedRegions.some(
                              (r) => r.toLowerCase() === opt.code.toLowerCase()
                            );
                            return (
                              <option
                                key={opt.code}
                                value={opt.code}
                                disabled={alreadyPicked}
                              >
                                {opt.nameAz}
                                {opt.popularSpot ? ` — ${opt.popularSpot}` : ''}
                                {alreadyPicked ? ' ✓' : ''}
                              </option>
                            );
                          })}
                        </optgroup>
                      ))}
                    </select>
                  </div>

                  {/* Quick-click search matches when typing */}
                  {regionSearch.trim().length > 0 && (
                    <div className="vendor-region-search-results">
                      {filteredRegionGroups.length === 0 ? (
                        <span className="vendor-region-search-empty">
                          Axtarışa uyğun Azərbaycan regionu tapılmadı.
                        </span>
                      ) : (
                        filteredRegionGroups.flatMap((g) => g.options).map((opt) => {
                          const alreadyPicked = selectedRegions.some(
                            (r) => r.toLowerCase() === opt.code.toLowerCase()
                          );
                          return (
                            <button
                              key={`match-${opt.code}`}
                              type="button"
                              disabled={alreadyPicked}
                              className={`vendor-region-match-pill ${alreadyPicked ? 'picked' : ''}`}
                              onClick={() => handleAddRegion(opt.code)}
                            >
                              <span>{opt.nameAz}</span>
                              {opt.popularSpot && (
                                <small>{opt.popularSpot}</small>
                              )}
                              <span className="vendor-region-match-action">
                                {alreadyPicked ? '✓ Seçilib' : '+ Əlavə et'}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}

                  {/* Selected Ordered Stops */}
                  <div className="vendor-selected-regions-box">
                    <div className="vendor-selected-regions-top">
                      <span className="vendor-selected-regions-count">
                        Seçilmiş dayanacaqlar ({selectedRegions.length})
                      </span>
                      {selectedRegions.length > 0 && (
                        <span className="vendor-selected-regions-flow">
                          {selectedRegions.map((r) => getAzRegionLabel(r)).join(' → ')}
                        </span>
                      )}
                    </div>

                    {selectedRegions.length === 0 ? (
                      <div className="vendor-selected-regions-empty">
                        <AlertCircle size={15} />
                        <span>
                          Ən azı 1 region seçilməlidir. Yuxarıdakı siyahıdan və ya axtarışdan region əlavə edin.
                        </span>
                      </div>
                    ) : (
                      <div className="vendor-selected-regions-chips">
                        {selectedRegions.map((regCode, idx) => {
                          const meta = findAzRegion(regCode);
                          const label = meta?.nameAz || getAzRegionLabel(regCode);
                          return (
                            <div
                              key={regCode}
                              className={`vendor-region-stop-chip ${meta?.isKarabakh ? 'karabakh' : ''}`}
                            >
                              <span className="vendor-region-stop-num">{idx + 1}.</span>
                              <div className="vendor-region-stop-text">
                                <span className="vendor-region-stop-name">{label}</span>
                                {meta?.popularSpot && (
                                  <span className="vendor-region-stop-spot">{meta.popularSpot}</span>
                                )}
                              </div>
                              <div className="vendor-region-stop-controls">
                                <button
                                  type="button"
                                  className="vendor-region-ctrl-btn"
                                  onClick={() => handleMoveRegion(idx, -1)}
                                  disabled={idx === 0}
                                  title="Əvvələ çək"
                                  aria-label={`${label} regionunu əvvələ çək`}
                                >
                                  ↑
                                </button>
                                <button
                                  type="button"
                                  className="vendor-region-ctrl-btn"
                                  onClick={() => handleMoveRegion(idx, 1)}
                                  disabled={idx === selectedRegions.length - 1}
                                  title="Sonraya çək"
                                  aria-label={`${label} regionunu sonraya çək`}
                                >
                                  ↓
                                </button>
                                <button
                                  type="button"
                                  className="vendor-region-ctrl-btn remove"
                                  onClick={() => handleRemoveRegion(idx)}
                                  title="Marşrutdan çıxar"
                                  aria-label={`${label} regionunu sil`}
                                >
                                  ×
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Departure City Presets, Meeting Point & Optional Coordinates */}
                <div className="vendor-grid-full vendor-departure-section">
                  <div className="vendor-departure-header">
                    <div>
                      <label className="vendor-field-label">Toplanış Şəhəri & Koordinatı</label>
                      <p className="vendor-departure-sub">
                        Hazır çıxış nöqtələrindən birini seçin və ya dəqiq toplanış ünvanı daxil edin
                      </p>
                    </div>
                  </div>

                  <div className="vendor-departure-presets">
                    {AZ_DEPARTURE_CITIES.map((city) => {
                      const isActivePreset =
                        meetingPoint.trim() === city.address ||
                        (Number.isFinite(parsedMeetingLat) &&
                          Number.isFinite(parsedMeetingLng) &&
                          Math.abs(parsedMeetingLat - city.lat) < 0.0008 &&
                          Math.abs(parsedMeetingLng - city.lng) < 0.0008);
                      return (
                        <button
                          key={city.id}
                          type="button"
                          className={`vendor-departure-pill ${isActivePreset ? 'active' : ''}`}
                          onClick={() => handleSelectDepartureCity(city)}
                        >
                          <Navigation size={12} />
                          <span>{city.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="vendor-departure-input-row">
                    <Input
                      label="Toplanış və Minik Yeri"
                      placeholder="Məs: Bakı, Gənclik m/s, Caspian Shopping qarşısı"
                      value={meetingPoint}
                      onChange={(e) => setMeetingPoint(e.target.value)}
                    />
                  </div>

                  <div className="vendor-coords-accordion">
                    <button
                      type="button"
                      className="vendor-coords-toggle-btn"
                      onClick={() => setShowCoordFields((prev) => !prev)}
                    >
                      <MapPin size={13} />
                      <span>
                        {showCoordFields
                          ? 'Koordinat sahələrini gizlət'
                          : 'Koordinatları dəqiqləşdir (Enlik / Uzunluq)'}
                      </span>
                      {Number.isFinite(parsedMeetingLat) &&
                        Number.isFinite(parsedMeetingLng) &&
                        parsedMeetingLat !== 0 &&
                        parsedMeetingLng !== 0 && (
                          <span className="vendor-coords-badge">
                            {parsedMeetingLat.toFixed(4)}, {parsedMeetingLng.toFixed(4)}
                          </span>
                        )}
                      {showCoordFields ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>

                    {showCoordFields && (
                      <div className="vendor-coords-grid">
                        <Input
                          label="Enlik (Lat)"
                          type="number"
                          step="any"
                          placeholder="40.4002"
                          value={meetingLatStr}
                          onChange={(e) => setMeetingLatStr(e.target.value)}
                        />
                        <Input
                          label="Uzunluq (Lng)"
                          type="number"
                          step="any"
                          placeholder="49.8524"
                          value={meetingLngStr}
                          onChange={(e) => setMeetingLngStr(e.target.value)}
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Live Route Map Preview */}
                <div className="vendor-grid-full vendor-route-map-preview-box">
                  <TourRouteMap
                    points={mapPoints}
                    fallbackAddress={meetingPoint}
                    title="Canlı Marşrut Xəritəsi"
                    height={270}
                    showCoordinates
                  />
                </div>

                {renderScheduleSection()}

                {/* Domestic Pricing Mode Selector & Package Builder */}
                <div className="vendor-grid-full vendor-pricing-mode-section">
                  <label className="vendor-field-label">Qiymətləndirmə Rejimi</label>
                  <div className="vendor-pricing-mode-grid">
                    <button
                      type="button"
                      className={`vendor-pricing-mode-card ${pricingMode === 'SINGLE' ? 'selected' : ''}`}
                      onClick={() => handlePricingModeChange('SINGLE')}
                    >
                      <div className="vendor-pricing-mode-icon">
                        <CreditCard size={18} />
                      </div>
                      <div className="vendor-pricing-mode-text">
                        <strong>Tək qiymət</strong>
                        <span>Bütün sərnişinlər üçün vahid bilet qiyməti</span>
                      </div>
                      <div className="vendor-category-radio">
                        <div className="vendor-category-radio-inner" />
                      </div>
                    </button>

                    <button
                      type="button"
                      className={`vendor-pricing-mode-card ${pricingMode === 'PACKAGES' ? 'selected' : ''}`}
                      onClick={() => handlePricingModeChange('PACKAGES')}
                    >
                      <div className="vendor-pricing-mode-icon packages">
                        <Layers size={18} />
                      </div>
                      <div className="vendor-pricing-mode-text">
                        <strong>Paket forması (Ekonom / Standart / Full)</strong>
                        <span>Fərqli xidmət və qiymət səviyyələri yaradın</span>
                      </div>
                      <div className="vendor-category-radio">
                        <div className="vendor-category-radio-inner" />
                      </div>
                    </button>
                  </div>

                  {pricingMode === 'SINGLE' ? (
                    <div className="vendor-single-price-wrap">
                      <Input
                        label="Baza Qiymət (AZN / 1 nəfər)"
                        type="number"
                        min="1"
                        step="any"
                        value={basePrice}
                        onChange={(e) => setBasePrice(e.target.value)}
                        required
                      />
                    </div>
                  ) : (
                    <div className="vendor-package-builder">
                      <div className="vendor-package-builder-header">
                        <div className="vendor-package-builder-title-wrap">
                          <h4 className="vendor-package-builder-title">
                            <Layers size={17} />
                            <span>Paket Konstruktoru</span>
                          </h4>
                          <p className="vendor-package-builder-sub">
                            Minimum 2, maksimum {MAX_DOMESTIC_PACKAGES} paket əlavə edə bilərsiniz. Sərnişinlər bron zamanı paket seçəcək.
                          </p>
                        </div>

                        <div className="vendor-package-builder-actions">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleFillStandardTemplate}
                          >
                            <Sparkles size={14} />
                            <span>Ekonom / Standart / Full şablonunu doldur</span>
                          </Button>
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={handleAddPackage}
                            disabled={packageDrafts.length >= MAX_DOMESTIC_PACKAGES}
                            title={
                              packageDrafts.length >= MAX_DOMESTIC_PACKAGES
                                ? `Maksimum ${MAX_DOMESTIC_PACKAGES} paket əlavə etmək olar`
                                : 'Yeni paket əlavə et'
                            }
                          >
                            <Plus size={14} />
                            <span>Yeni paket əlavə et</span>
                          </Button>
                        </div>
                      </div>

                      <div className="vendor-package-cards-list">
                        {packageDrafts.map((pkg, idx) => {
                          const inclusionCount = parsePackageInclusions(pkg.inclusionsText).length;
                          const cannotDelete = packageDrafts.length <= MIN_DOMESTIC_PACKAGES;

                          return (
                            <div key={pkg.localKey} className="vendor-package-card">
                              <div className="vendor-package-card-head">
                                <div className="vendor-package-card-badge">
                                  <span>Paket #{idx + 1}</span>
                                  {pkg.name.trim() && (
                                    <strong className="vendor-package-card-name-preview">
                                      • {pkg.name.trim()}
                                    </strong>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  className={`vendor-package-remove-btn ${cannotDelete ? 'is-guarded' : ''}`}
                                  onClick={() => handleRemovePackage(pkg.localKey)}
                                  title={
                                    cannotDelete
                                      ? 'Minimum 2 paket olmalıdır. 1 qiymət üçün Tək qiymət rejiminə keçin.'
                                      : 'Paketi sil'
                                  }
                                >
                                  <Trash2 size={14} />
                                  <span>Sil</span>
                                </button>
                              </div>

                              <div className="vendor-package-fields-row">
                                <div>
                                  <Input
                                    label="Paket adı"
                                    placeholder="Məs: Ekonom, Standart, Full"
                                    value={pkg.name}
                                    onChange={(e) => handleUpdatePackage(pkg.localKey, 'name', e.target.value)}
                                    required
                                  />
                                </div>
                                <div>
                                  <Input
                                    label="Paket qiyməti (AZN / 1 nəfər)"
                                    type="number"
                                    min="1"
                                    step="any"
                                    placeholder="65"
                                    value={pkg.price}
                                    onChange={(e) => handleUpdatePackage(pkg.localKey, 'price', e.target.value)}
                                    required
                                  />
                                </div>
                              </div>

                              <div className="vendor-package-inclusions-wrap">
                                <div className="vendor-package-inclusions-label-row">
                                  <label className="vendor-field-label">
                                    Pakete nələr daxildir (Hər bir sətirdə bir məlumat)
                                  </label>
                                  <span
                                    className={`vendor-package-line-count ${
                                      inclusionCount === 0 ? 'empty' : ''
                                    }`}
                                  >
                                    {inclusionCount} bənd
                                  </span>
                                </div>
                                <textarea
                                  className="vendor-textarea-field vendor-package-textarea"
                                  rows={4}
                                  placeholder={'Komfortlu nəqliyyat\nBələdçi xidməti\nSəhər yeməyi'}
                                  value={pkg.inclusionsText}
                                  onChange={(e) =>
                                    handleUpdatePackage(pkg.localKey, 'inclusionsText', e.target.value)
                                  }
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="vendor-package-builder-footer">
                        <div className="vendor-package-footer-preview">
                          <span>
                            Başlanğıc qiymət:{' '}
                            <strong>
                              {startingPackagePrice !== null ? `${startingPackagePrice} AZN` : '—'}
                            </strong>
                          </span>
                          {startingPackagePrice !== null &&
                            maxPackagePrice !== null &&
                            maxPackagePrice > startingPackagePrice && (
                              <span className="vendor-package-range-pill">
                                Aralıq: {startingPackagePrice} – {maxPackagePrice} AZN
                              </span>
                            )}
                        </div>
                        <div className="vendor-package-footer-meta">
                          <span className="vendor-package-count-pill">
                            {packageDrafts.length} paket
                          </span>
                          {packageDrafts.length <= MIN_DOMESTIC_PACKAGES && (
                            <span className="vendor-package-min-hint">
                              Tək qiymət üçün yuxarıdan “Tək qiymət” rejimini seçin
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="vendor-grid-full">
              <label className="vendor-field-label">Tur Haqqında Ətraflı Məlumat</label>
              <textarea
                className="vendor-textarea-field"
                rows={4}
                placeholder="Tur haqqında ümumi məlumat, görməli yerlər, üstünlüklər və qaydalar..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            {/* FinTech & Taksit Parametrləri (Faza 2) */}
            <div className="vendor-grid-full vendor-fintech-config-box">
              <div className="vendor-fintech-header">
                <div className="vendor-fintech-icon-wrap">
                  <CreditCard size={20} />
                </div>
                <div>
                  <h4 className="vendor-fintech-title">FinTech və Ödəniş Modelləri</h4>
                  <p className="vendor-fintech-desc">
                    Müştərilər üçün bank taksit kartları (Birkart, Tamkart, Bolkart) və 30/70 depozit sistemini tənzimləyin.
                  </p>
                </div>
              </div>

              <div className="vendor-fintech-settings-grid">
                {/* Taksit Tənzimləməsi */}
                <div className="vendor-fintech-setting-card">
                  <div className="vendor-fintech-toggle-row">
                    <label className="vendor-fintech-switch-label">
                      <input
                        type="checkbox"
                        checked={allowInstallments}
                        onChange={(e) => setAllowInstallments(e.target.checked)}
                      />
                      <span className="vendor-fintech-switch-slider" />
                    </label>
                    <div className="vendor-fintech-text-group">
                      <strong>Taksitlə Satış (Birkart / Tamkart / Bolkart)</strong>
                      <small>Müştərilərə faizsiz 2-12 ay taksit imkanı verin</small>
                    </div>
                  </div>

                  {allowInstallments && (
                    <div className="vendor-fintech-subfield">
                      <label className="vendor-field-label">Maksimum Taksit Müddəti</label>
                      <select
                        className="vendor-select-field"
                        value={maxInstallmentMonths}
                        onChange={(e) => setMaxInstallmentMonths(parseInt(e.target.value, 10))}
                      >
                        <option value={3}>3 Ay</option>
                        <option value={6}>6 Ay</option>
                        <option value={12}>12 Ay</option>
                      </select>
                    </div>
                  )}
                </div>

                {/* 30/70 Depozit Tənzimləməsi */}
                <div className="vendor-fintech-setting-card">
                  <div className="vendor-fintech-toggle-row">
                    <label className="vendor-fintech-switch-label">
                      <input
                        type="checkbox"
                        checked={allowDeposit}
                        onChange={(e) => setAllowDeposit(e.target.checked)}
                      />
                      <span className="vendor-fintech-switch-slider" />
                    </label>
                    <div className="vendor-fintech-text-group">
                      <strong>30/70 Depozit Modeli</strong>
                      <small>İlkin depozit ödənişi, qalan hissə tura bir neçə gün qalmış</small>
                    </div>
                  </div>

                  {allowDeposit && (
                    <div className="vendor-fintech-subfield-grid">
                      <div>
                        <label className="vendor-field-label">İlkin Depozit (%)</label>
                        <input
                          type="number"
                          className="vendor-select-field"
                          min={10}
                          max={90}
                          value={depositPercentage}
                          onChange={(e) => setDepositPercentage(parseInt(e.target.value, 10) || 30)}
                        />
                      </div>
                      <div>
                        <label className="vendor-field-label">Qalıq Ödəniş (gün əvvəl)</label>
                        <input
                          type="number"
                          className="vendor-select-field"
                          min={1}
                          max={30}
                          value={depositDueDaysBefore}
                          onChange={(e) => setDepositDueDaysBefore(parseInt(e.target.value, 10) || 5)}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Step 2: Transport & Seats (Domestic) */}
      {step === 2 && type === 'DOMESTIC' && (
        <Card variant="default" className="vendor-wizard-card">
          <div className="vendor-wizard-card-header">
            <Bus size={20} className="vendor-wizard-header-icon" />
            <div>
              <h3>2. Nəqliyyat və Oturacaq Konfiqurasiyası</h3>
              <p className="vendor-wizard-header-sub">Avtobus növünü və sərnişin yerlərinin sayını seçin</p>
            </div>
          </div>

          <BusConfigurator
            selectedType={busType}
            busCapacity={busCapacity}
            vendorHoldSeats={vendorHoldSeats}
            bookedSeatNumbers={bookedSeatNumbers}
            onVehicleChange={(nextType, defaultCap) => {
              setBusType(nextType);
              setBusCapacity(defaultCap);
              setVendorHoldSeats((prev) => prev.filter((h) => h.seatNumber <= defaultCap));
            }}
            onCapacityChange={(nextCap) => {
              setBusCapacity(nextCap);
              setVendorHoldSeats((prev) => prev.filter((h) => h.seatNumber <= nextCap));
            }}
            onVendorHoldSeatsChange={setVendorHoldSeats}
          />
        </Card>
      )}

      {/* Step 2: Hotel & Conditions (Foreign) */}
      {step === 2 && type === 'FOREIGN' && (
        <Card variant="default" className="vendor-wizard-card">
          <div className="vendor-wizard-card-header">
            <Building2 size={20} className="vendor-wizard-header-icon" />
            <div>
              <h3>2. Hotel Məlumatları & Şərtlər</h3>
              <p className="vendor-wizard-header-sub">
                Birdən çox otel seçimi əlavə edə bilərsiniz; turun başlanğıc qiyməti ən sərfəli otelə görə avtomatik hesablanır
              </p>
            </div>
          </div>

          <div className="vendor-wizard-grid">
            {/* Computed Lowest Hotel Price Banner */}
            <div className="vendor-grid-full">
              <div className="vendor-foreign-min-price-banner">
                <div className="vendor-foreign-min-price-left">
                  <Sparkles size={18} />
                  <span>
                    Turun başlanğıc qiyməti (ən sərfəli otel):{' '}
                    <strong>{minHotelPrice !== null ? `${minHotelPrice} AZN` : '—'}</strong>
                  </span>
                </div>
                <span className="vendor-foreign-hotel-count-pill">
                  {hotelOptions.length} hotel seçimi
                </span>
              </div>
            </div>

            {/* Multi-Hotel Options List */}
            <div className="vendor-grid-full vendor-foreign-hotels-section">
              <div className="vendor-foreign-hotels-header">
                <div>
                  <label className="vendor-field-label">Hotellər Siyahısı (Minimum 1 hotel)</label>
                  <p className="vendor-multi-region-sub">
                    Hər hotel üçün ulduz dərəcəsi, qidalanma rejimi və həmin otellə turun qiymətini qeyd edin
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddHotelOption}
                >
                  <Plus size={15} />
                  <span>+ Yeni Hotel Əlavə Et</span>
                </Button>
              </div>

              <div className="vendor-foreign-hotels-list">
                {hotelOptions.map((hotel, idx) => (
                  <div key={hotel.id} className="vendor-foreign-hotel-card">
                    <div className="vendor-foreign-hotel-card-head">
                      <div className="vendor-foreign-hotel-badge">
                        <Building2 size={15} />
                        <span>Hotel #{idx + 1}</span>
                        {hotel.hotelName.trim() && (
                          <strong className="vendor-foreign-hotel-name-preview">
                            • {hotel.hotelName.trim()}
                          </strong>
                        )}
                        {minHotelPrice !== null &&
                          parseFloat(hotel.price) === minHotelPrice &&
                          hotelOptions.length > 1 && (
                            <span className="vendor-foreign-lowest-badge">Ən sərfəli</span>
                          )}
                      </div>

                      {hotelOptions.length > 1 && (
                        <button
                          type="button"
                          className="vendor-flight-remove-btn"
                          onClick={() => handleRemoveHotelOption(hotel.id)}
                          title="Hoteli sil"
                        >
                          <Trash2 size={14} />
                          <span>Sil</span>
                        </button>
                      )}
                    </div>

                    <div className="vendor-foreign-hotel-grid">
                      <div>
                        <Input
                          label="Hotelin adı *"
                          placeholder="Məs: Rixos Premium Belek və ya Ramada Plaza"
                          value={hotel.hotelName}
                          onChange={(e) =>
                            handleUpdateHotelOption(hotel.id, 'hotelName', e.target.value)
                          }
                          required
                        />
                      </div>

                      <div>
                        <label className="vendor-field-label">Ulduzu *</label>
                        <select
                          className="vendor-select-field"
                          value={hotel.hotelCategory}
                          onChange={(e) =>
                            handleUpdateHotelOption(hotel.id, 'hotelCategory', e.target.value)
                          }
                        >
                          {FOREIGN_HOTEL_CATEGORIES.map((cat) => (
                            <option key={cat.value} value={cat.value}>
                              {cat.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <Input
                          label="Bu hoteli seçdikdə turun qiyməti (AZN) *"
                          type="number"
                          min="1"
                          step="any"
                          placeholder="Məs: 850"
                          value={hotel.price}
                          onChange={(e) =>
                            handleUpdateHotelOption(hotel.id, 'price', e.target.value)
                          }
                          required
                        />
                      </div>

                      <div>
                        <label className="vendor-field-label">Qidalanma rejimi</label>
                        <select
                          className="vendor-select-field"
                          value={hotel.mealPlan}
                          onChange={(e) =>
                            handleUpdateHotelOption(hotel.id, 'mealPlan', e.target.value)
                          }
                        >
                          {FOREIGN_MEAL_PLANS.map((mp) => (
                            <option key={mp.value} value={mp.value}>
                              {mp.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="vendor-foreign-hotel-notes">
                        <Input
                          label="Qeyd (otaq tipi / şərhlər — istəyə bağlı)"
                          placeholder="Məs: Standard Room, dəniz mənzərəsi və ya şəhər mərkəzinə yaxın"
                          value={hotel.notes}
                          onChange={(e) =>
                            handleUpdateHotelOption(hotel.id, 'notes', e.target.value)
                          }
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="vendor-grid-half">
              <Input
                label="Maksimum Qrup Tutumu (Nəfər sayı)"
                type="number"
                min="1"
                max="500"
                value={capacity.toString()}
                onChange={(e) => setCapacity(parseInt(e.target.value, 10) || 20)}
                required
              />
            </div>

            {/* Foreign Package Features (Flight, Passport/Visa) + VAS Contact Card */}
            <div className="vendor-grid-full">
              <label className="vendor-field-label">Xarici Tur Paketinin Şərtləri</label>
              <div className="vendor-foreign-features-grid two-cols">
                <div
                  className={`vendor-feature-toggle-card ${flightIncluded ? 'active' : ''}`}
                  onClick={() => setFlightIncluded(!flightIncluded)}
                >
                  <div className="vendor-feature-icon">
                    <Plane size={20} />
                  </div>
                  <div className="vendor-feature-content">
                    <span className="vendor-feature-title">Aviabilet / Uçuş Daxildir</span>
                    <span className="vendor-feature-desc">
                      Bakıdan birbaşa və ya tranzit gediş-dönüş uçuş biletləri daxildir
                    </span>
                  </div>
                  <div className={`vendor-switch ${flightIncluded ? 'on' : 'off'}`}>
                    <div className="vendor-switch-knob" />
                  </div>
                </div>

                <div
                  className={`vendor-feature-toggle-card ${passportVisaRequired ? 'active' : ''}`}
                  onClick={() => setPassportVisaRequired(!passportVisaRequired)}
                >
                  <div className="vendor-feature-icon">
                    <ShieldCheck size={20} />
                  </div>
                  <div className="vendor-feature-content">
                    <span className="vendor-feature-title">Xarici Pasport / Viza Tələb Olunur</span>
                    <span className="vendor-feature-desc">
                      Səyahətçilər etibarlı xarici pasport və ya giriş vizasına sahib olmalıdır
                    </span>
                  </div>
                  <div className={`vendor-switch ${passportVisaRequired ? 'on' : 'off'}`}>
                    <div className="vendor-switch-knob" />
                  </div>
                </div>
              </div>

              <div className="vendor-vas-contact-card">
                <div className="vendor-vas-contact-left">
                  <div className="vendor-vas-contact-icon">
                    <ShieldCheck size={20} />
                  </div>
                  <div>
                    <h4 className="vendor-vas-contact-title">
                      VAS Contact (Viza Müraciəti və Məsləhət)
                    </h4>
                    <p className="vendor-vas-contact-desc">
                      Viza sənədlərinin hazırlanması, səfirlik görüşləri və viza məsləhəti üçün rəsmi VAS müraciət kanalı
                    </p>
                  </div>
                </div>
                <a
                  href={VAS_CONTACT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="vendor-vas-contact-link"
                >
                  <span>VAS Contact</span>
                  <ExternalLink size={14} />
                </a>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Step 3: Flight Details (Foreign) */}
      {step === 3 && type === 'FOREIGN' && (
        <Card variant="default" className="vendor-wizard-card">
          <div className="vendor-wizard-card-header">
            <Plane size={20} className="vendor-wizard-header-icon" />
            <div>
              <h3>3. Uçuş Detalları Məlumatları</h3>
              <p className="vendor-wizard-header-sub">
                Gediş, dönüş və əlavə/alternativ reys məlumatlarını ətraflı daxil edin
              </p>
            </div>
          </div>

          <div className="vendor-flight-step-wrapper">
            <div
              className={`vendor-flight-included-banner ${flightIncluded ? 'active' : ''}`}
              onClick={() => setFlightIncluded(!flightIncluded)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setFlightIncluded(!flightIncluded);
                }
              }}
            >
              <div className="vendor-flight-included-info">
                <div className="vendor-feature-icon">
                  <Plane size={20} />
                </div>
                <div>
                  <span className="vendor-feature-title">Aviabilet / Uçuş Daxildir</span>
                  <span className="vendor-feature-desc">
                    Addım 2-dəki parametrlə sinxronlaşdırılıb. İstəyə görə buradan da dəyişə bilərsiniz.
                  </span>
                </div>
              </div>
              <div className={`vendor-switch ${flightIncluded ? 'on' : 'off'}`}>
                <div className="vendor-switch-knob" />
              </div>
            </div>

            {!flightIncluded ? (
              <div className="vendor-flight-excluded-card">
                <AlertCircle size={22} />
                <div>
                  <strong>Bu turda aviabilet daxil deyil</strong>
                  <p>
                    Bu turda aviabilet daxil deyil (quru/avtobusla səfər). Uçuş bileti əlavə etmək üçün yuxarıdakı açarı aktivləşdirin.
                  </p>
                </div>
              </div>
            ) : (
              <div className="vendor-flight-segments-stack">
                <FlightSegmentEditor
                  title="1. Gediş Bileti Məlumatları"
                  badgeText="Bakıdan gediş üzrə əsas uçuş"
                  draft={outboundFlight}
                  onChange={(next) => {
                    if (next.departureDate !== outboundFlight.departureDate) {
                      outboundDateTouchedRef.current = true;
                    }
                    setOutboundFlight(next);
                  }}
                />

                <FlightSegmentEditor
                  title="2. Dönüş Bileti Məlumatları"
                  badgeText="Azərbaycana qayıdış üzrə əsas uçuş"
                  draft={returnFlight}
                  onChange={(next) => {
                    if (next.departureDate !== returnFlight.departureDate) {
                      returnDateTouchedRef.current = true;
                    }
                    setReturnFlight(next);
                  }}
                />

                <div className="vendor-additional-flights-section">
                  <div className="vendor-additional-flights-header">
                    <div>
                      <h4>3. Əlavə / Alternativ Uçuş Biletləri</h4>
                      <p>
                        Alternativ saatlı reyslər, tranzit/ara uçuşlar və ya əlavə marşrut biletləri (istəyə bağlı)
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setAdditionalFlights((prev) => [
                          ...prev,
                          createEmptyFlightDraft(
                            'OUTBOUND_ALT',
                            outboundFlight.departureDate || effectiveStartDate
                          ),
                        ])
                      }
                    >
                      <Plus size={15} />
                      <span>Başqa Uçuş Bileti Əlavə Et</span>
                    </Button>
                  </div>

                  {additionalFlights.length === 0 ? (
                    <div className="vendor-additional-flights-empty">
                      <span>
                        Əlavə və ya alternativ uçuş bileti əlavə edilməyib. Lazım olduqda yuxarıdakı düymə ilə əlavə edə bilərsiniz.
                      </span>
                    </div>
                  ) : (
                    <div className="vendor-additional-flights-list">
                      {additionalFlights.map((seg, idx) => (
                        <FlightSegmentEditor
                          key={seg.id}
                          title={`Əlavə Uçuş #${idx + 1}${seg.label.trim() ? ` — ${seg.label.trim()}` : ''}`}
                          badgeText={FLIGHT_DIRECTION_LABELS[seg.direction]}
                          draft={seg}
                          isAdditional
                          onChange={(next) =>
                            setAdditionalFlights((prev) =>
                              prev.map((item) => (item.id === seg.id ? next : item))
                            )
                          }
                          onRemove={() =>
                            setAdditionalFlights((prev) =>
                              prev.filter((item) => item.id !== seg.id)
                            )
                          }
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Step 4: Intercity Transfers (Foreign) */}
      {step === 4 && type === 'FOREIGN' && (
        <Card variant="default" className="vendor-wizard-card">
          <div className="vendor-wizard-card-header">
            <ArrowRightLeft size={20} className="vendor-wizard-header-icon" />
            <div>
              <h3>4. Şəhərlər Arası Transfer Məlumatları</h3>
              <p className="vendor-wizard-header-sub">
                Tur bir neçə şəhəri əhatə edirsə transferləri əlavə edin (1 şəhərli turlar üçün 0 transferlə davam edə bilərsiniz)
              </p>
            </div>
          </div>

          <div className="vendor-transfers-step-wrapper">
            <div className="vendor-transfers-toolbar">
              <div>
                <h4 className="vendor-transfers-section-title">
                  Transfer Planı ({intercityTransfers.length})
                </h4>
                <p className="vendor-transfers-section-sub">
                  Hər transfer səfər tarixinə və saatına görə son təsdiq xronikasına avtomatik yerləşdiriləcək
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddTransfer}
              >
                <Plus size={15} />
                <span>+ Yeni Transfer Əlavə Et</span>
              </Button>
            </div>

            {intercityTransfers.length === 0 ? (
              <div className="vendor-transfers-empty-card">
                <ArrowRightLeft size={22} />
                <div>
                  <strong>Şəhərlərarası transfer əlavə edilməyib</strong>
                  <p>
                    Tur yalnız bir şəhəri əhatə edirsə, transfer əlavə etmədən “Növbəti” düyməsi ilə davam edə bilərsiniz. Şəhərlər arası gediş-gəliş varsa yuxarıdakı düymə ilə əlavə edin.
                  </p>
                </div>
              </div>
            ) : (
              <div className="vendor-transfers-list">
                {intercityTransfers.map((tr, idx) => (
                  <div key={tr.id} className="vendor-transfer-card">
                    <div className="vendor-transfer-card-head">
                      <div className="vendor-transfer-card-title-wrap">
                        <span className="vendor-transfer-card-icon">
                          <ArrowRightLeft size={15} />
                        </span>
                        <div>
                          <h4 className="vendor-transfer-card-title">
                            Transfer #{idx + 1}
                            {tr.fromLocation.trim() && tr.toLocation.trim()
                              ? ` — ${tr.fromLocation.trim()} → ${tr.toLocation.trim()}`
                              : ''}
                          </h4>
                          {resolveDraftTransportType(tr) && (
                            <span className="vendor-transfer-card-sub">
                              {resolveDraftTransportType(tr)}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        className="vendor-flight-remove-btn"
                        onClick={() => handleRemoveTransfer(tr.id)}
                        title="Transferi sil"
                      >
                        <Trash2 size={14} />
                        <span>Sil</span>
                      </button>
                    </div>

                    <div className="vendor-transfer-grid">
                      <div className="vendor-transfer-field">
                        <label className="vendor-field-label">Nəqliyyat növü *</label>
                        <select
                          className="vendor-select-field"
                          value={tr.transportSelect}
                          onChange={(e) =>
                            handleUpdateTransfer(tr.id, {
                              transportSelect: e.target.value,
                              ...(e.target.value !== CUSTOM_TRANSPORT_VALUE
                                ? { customTransport: '' }
                                : {}),
                            })
                          }
                        >
                          <option value="">Nəqliyyat növü seçin...</option>
                          {TRANSFER_TRANSPORT_TYPES.map((tType) => (
                            <option key={tType} value={tType}>
                              {tType}
                            </option>
                          ))}
                          <option value={CUSTOM_TRANSPORT_VALUE}>Digər (əl ilə yaz)</option>
                        </select>

                        {tr.transportSelect === CUSTOM_TRANSPORT_VALUE && (
                          <div className="vendor-transfer-custom-input">
                            <Input
                              label="Nəqliyyat növünü daxil edin *"
                              placeholder="Məs: Regional qatar, Helikopter, Katamaran..."
                              value={tr.customTransport}
                              onChange={(e) =>
                                handleUpdateTransfer(tr.id, { customTransport: e.target.value })
                              }
                              required
                            />
                          </div>
                        )}
                      </div>

                      <div className="vendor-transfer-date-time-row">
                        <div>
                          <Input
                            label="Tarix *"
                            type="date"
                            value={tr.transferDate}
                            onChange={(e) =>
                              handleUpdateTransfer(tr.id, { transferDate: e.target.value })
                            }
                            required
                          />
                        </div>
                        <div>
                          <Input
                            label="Saat *"
                            type="time"
                            value={tr.transferTime}
                            onChange={(e) =>
                              handleUpdateTransfer(tr.id, { transferTime: e.target.value })
                            }
                            required
                          />
                        </div>
                      </div>

                      <div>
                        <Input
                          label="Haradan *"
                          placeholder="Məs: İstanbul Havalimanı / Roma Termini"
                          value={tr.fromLocation}
                          onChange={(e) =>
                            handleUpdateTransfer(tr.id, { fromLocation: e.target.value })
                          }
                          required
                        />
                      </div>

                      <div>
                        <Input
                          label="Haraya *"
                          placeholder="Məs: Kapadokya Oteli / Florensiya Mərkəzi"
                          value={tr.toLocation}
                          onChange={(e) =>
                            handleUpdateTransfer(tr.id, { toLocation: e.target.value })
                          }
                          required
                        />
                      </div>

                      <div className="vendor-transfer-field-full">
                        <Input
                          label="Qeyd (istəyə bağlı)"
                          placeholder="Məs: Bələdçi və baqaj xidməti daxildir..."
                          value={tr.notes}
                          onChange={(e) =>
                            handleUpdateTransfer(tr.id, { notes: e.target.value })
                          }
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Step 3 (Domestic) / Step 5 (Foreign): Itinerary */}
      {step === itineraryStepNum && (
        <Card variant="default" className="vendor-wizard-card">
          <div className="vendor-wizard-card-header">
            <Calendar size={20} className="vendor-wizard-header-icon" />
            <div>
              <h3>{itineraryStepNum}. Günbəgün Tur Qrafiki</h3>
              <p className="vendor-wizard-header-sub">Səyahətçilər üçün günbəgün və saatbasaat planlanan tədbirləri əlavə edin</p>
            </div>
          </div>

          {type === 'DOMESTIC' && autoGeneratedNotice && (
            <div className="vendor-auto-itinerary-hint">
              <Sparkles size={16} />
              <span>
                Seçdiyiniz region ardıcıllığına və tur müddətinə uyğun ilkin proqram avtomatik yaradıldı. İstənilən bəndi redaktə edə bilərsiniz.
              </span>
              <button
                type="button"
                className="vendor-auto-itinerary-hint-close"
                onClick={() => setAutoGeneratedNotice(false)}
                aria-label="Bildirişi bağla"
              >
                <X size={14} />
              </button>
            </div>
          )}

          <ItineraryBuilder
            items={itinerary}
            onChange={setItinerary}
            selectedRegions={type === 'DOMESTIC' ? selectedRegions : undefined}
            mapPoints={type === 'DOMESTIC' ? mapPoints : undefined}
            fallbackAddress={type === 'DOMESTIC' ? meetingPoint : undefined}
            onGenerateFromRegions={type === 'DOMESTIC' ? handleRegenerateItinerary : undefined}
          />
        </Card>
      )}

      {/* Step 4 (Domestic) / Step 5 (Foreign): Inclusions & Media */}
      {step === mediaStepNum && (
        <Card variant="default" className="vendor-wizard-card">
          <div className="vendor-wizard-card-header">
            <ImageIcon size={20} className="vendor-wizard-header-icon" />
            <div>
              <h3>{mediaStepNum}. Daxildir / Daxil Deyil və Şəkillər</h3>
              <p className="vendor-wizard-header-sub">Qiymətə daxil olan xidmətləri qeyd edin və kompüterinizdən şəkil əlavə edin</p>
            </div>
          </div>

          <div className="vendor-wizard-grid">
            <div className="vendor-grid-full">
              <label className="vendor-field-label">Turun Əsas Şəkli (Kompüterdən və ya URL)</label>
              
              {imageUrl ? (
                <div className="vendor-image-preview-card">
                  <div className="vendor-image-preview-wrapper">
                    <img 
                      src={resolveMediaUrl(imageUrl)} 
                      alt="Tur Şəkli" 
                      className="vendor-image-preview-img"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=800';
                      }}
                    />
                    <div className="vendor-image-preview-badge">Əsas Şəkil</div>
                  </div>
                  <div className="vendor-image-preview-info">
                    <div className="vendor-image-preview-meta">
                      <span className="vendor-image-preview-title">Seçilmiş Şəkil</span>
                      <span className="vendor-image-preview-path" title={imageUrl}>{imageUrl}</span>
                      {uploadSuccess && (
                        <div className="vendor-upload-success-inline">
                          <CheckCircle2 size={13} />
                          <span>{uploadSuccess}</span>
                        </div>
                      )}
                    </div>
                    <div className="vendor-image-preview-actions">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isUploading}
                      >
                        <FolderOpen size={14} />
                        <span>Kompüterdən Dəyişdir</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="vendor-remove-img-btn"
                        onClick={handleRemoveImage}
                        disabled={isUploading}
                      >
                        <Trash2 size={14} />
                        <span>Sil</span>
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <div 
                  className={`vendor-upload-dropzone ${dragOver ? 'drag-over' : ''} ${isUploading ? 'uploading' : ''}`}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={handleDrop}
                  onClick={() => !isUploading && fileInputRef.current?.click()}
                >
                  {isUploading ? (
                    <div className="vendor-upload-loading">
                      <Loader2 size={36} className="vendor-spin-icon" />
                      <p className="vendor-upload-loading-text">Şəkil kompüterdən serverə yüklənir...</p>
                      <span className="vendor-upload-subtext">Zəhmət olmasa gözləyin</span>
                    </div>
                  ) : (
                    <div className="vendor-upload-placeholder">
                      <div className="vendor-upload-icon-circle">
                        <UploadCloud size={28} />
                      </div>
                      <p className="vendor-upload-title">
                        Kompüterinizin diskindən şəkil seçmək üçün <span>klikləyin</span> və ya bura sürükləyin
                      </p>
                      <p className="vendor-upload-hint">PNG, JPG, WEBP və ya AVIF (Maksimum 5 MB)</p>
                      <Button 
                        type="button" 
                        variant="secondary" 
                        size="sm" 
                        className="vendor-file-select-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          fileInputRef.current?.click();
                        }}
                      >
                        <FolderOpen size={14} />
                        <span>Kompüterdən Şəkil Seç</span>
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* Native file input for local computer disk picker */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/jpg,image/avif"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileSelect(file);
                }}
              />

              {uploadError && (
                <div className="vendor-upload-error">
                  <AlertCircle size={14} />
                  <span>{uploadError}</span>
                </div>
              )}

              {/* Collapsible option for direct external URL input */}
              <div className="vendor-url-input-accordion">
                <button
                  type="button"
                  className="vendor-toggle-url-btn"
                  onClick={() => setShowManualUrl(!showManualUrl)}
                >
                  <Link2 size={13} />
                  <span>{showManualUrl ? 'Xarici URL daxiletməsini bağla' : 'Və ya birbaşa xarici şəkil linki (URL) daxil edin'}</span>
                </button>
                {showManualUrl && (
                  <div className="vendor-url-field-wrap">
                    <Input
                      label="Xarici Şəkil URL-i"
                      placeholder="https://images.unsplash.com/..."
                      value={imageUrl}
                      onChange={(e) => {
                        setImageUrl(e.target.value);
                        setUploadSuccess(null);
                      }}
                    />
                  </div>
                )}
              </div>
            </div>

            {type === 'DOMESTIC' && pricingMode === 'PACKAGES' ? (
              <div className="vendor-grid-half">
                <div className="vendor-packages-step4-summary">
                  <div className="vendor-packages-step4-header">
                    <div>
                      <span className="vendor-packages-step4-title">
                        Paketlər üzrə təminatlar Addım 1-də idarə olunur
                      </span>
                      <p className="vendor-packages-step4-sub">
                        Sərnişinlər seçdikləri paketə uyğun xidmət siyahısını görəcəklər.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setStep(1)}
                    >
                      <Edit3 size={14} />
                      <span>Paketləri redaktə et</span>
                    </Button>
                  </div>

                  <div className="vendor-packages-step4-list">
                    {packageDrafts.map((pkg, idx) => {
                      const lines = parsePackageInclusions(pkg.inclusionsText);
                      const numericPrice = parseFloat(pkg.price);
                      return (
                        <div key={pkg.localKey} className="vendor-packages-step4-item">
                          <div className="vendor-packages-step4-item-top">
                            <strong>{pkg.name.trim() || `Paket #${idx + 1}`}</strong>
                            <span className="vendor-packages-step4-price">
                              {Number.isFinite(numericPrice) && numericPrice > 0
                                ? `${numericPrice} AZN`
                                : 'Qiymət yoxdur'}
                            </span>
                          </div>
                          {lines.length > 0 ? (
                            <ul className="vendor-packages-step4-inclusions">
                              {lines.map((line, lineIdx) => (
                                <li key={lineIdx}>{line}</li>
                              ))}
                            </ul>
                          ) : (
                            <p className="vendor-packages-step4-empty">Təminat bəndi əlavə edilməyib</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="vendor-grid-half">
                <label className="vendor-field-label">Qiymətə Daxildir (Hər sətirdə biri):</label>
                <textarea
                  className="vendor-textarea-field"
                  rows={5}
                  value={inclusionsText}
                  onChange={(e) => setInclusionsText(e.target.value)}
                />
              </div>
            )}

            <div className="vendor-grid-half">
              <label className="vendor-field-label">Qiymətə Daxil Deyil (Hər sətirdə biri):</label>
              <textarea
                className="vendor-textarea-field"
                rows={5}
                value={exclusionsText}
                onChange={(e) => setExclusionsText(e.target.value)}
              />
            </div>
          </div>
        </Card>
      )}

      {/* Step 7: Overview — Final Confirmation Page (Foreign) */}
      {step === 7 && type === 'FOREIGN' && (
        <Card variant="default" className="vendor-wizard-card">
          <div className="vendor-wizard-card-header">
            <CheckCircle2 size={20} className="vendor-wizard-header-icon" />
            <div>
              <h3>7. Overview — Yekun Təsdiq Səhifəsi</h3>
              <p className="vendor-wizard-header-sub">
                Dərc etməzdən əvvəl turun bütün məlumatlarını, otel qiymətlərini və xronoloji cədvəlini yoxlayın
              </p>
            </div>
          </div>

          <div className="vendor-overview-stack">
            {/* Top Summary Card */}
            <div className="vendor-overview-hero-card">
              <div className="vendor-overview-hero-img-wrap">
                <img
                  src={
                    imageUrl
                      ? resolveMediaUrl(imageUrl)
                      : 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=800'
                  }
                  alt={title || 'Tur Şəkli'}
                  className="vendor-overview-hero-img"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src =
                      'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=800';
                  }}
                />
                <button
                  type="button"
                  className="vendor-overview-img-edit-btn"
                  onClick={() => setStep(6)}
                >
                  <Edit3 size={12} />
                  <span>Şəkli dəyiş</span>
                </button>
              </div>

              <div className="vendor-overview-hero-body">
                <div className="vendor-overview-hero-top">
                  <div>
                    <span className="vendor-overview-type-pill">Xarici Tur Paket</span>
                    <h4 className="vendor-overview-tour-title">{title || 'Adsız Tur'}</h4>
                  </div>
                  <div className="vendor-overview-hero-actions">
                    <div className="vendor-overview-price-box">
                      <span className="vendor-overview-price-label">Başlanğıc qiymət</span>
                      <strong className="vendor-overview-price-value">
                        {minHotelPrice ?? (parseFloat(basePrice) || 0)} AZN
                      </strong>
                    </div>
                    <button
                      type="button"
                      className="vendor-overview-edit-btn"
                      onClick={() => setStep(1)}
                    >
                      <Edit3 size={13} />
                      <span>Düzəliş et</span>
                    </button>
                  </div>
                </div>

                {description.trim() && (
                  <p className="vendor-overview-desc">{description.trim()}</p>
                )}

                <div className="vendor-overview-meta-grid">
                  <div className="vendor-overview-meta-item">
                    <Globe size={16} />
                    <div>
                      <span className="vendor-overview-meta-label">Əhatə olunan ölkələr</span>
                      <strong className="vendor-overview-meta-val">
                        {[destinationCountry.trim(), ...additionalCountries]
                          .filter(Boolean)
                          .join(' → ') || region}
                      </strong>
                    </div>
                  </div>

                  <div className="vendor-overview-meta-item">
                    <Calendar size={16} />
                    <div>
                      <span className="vendor-overview-meta-label">Tarix aralığı</span>
                      <strong className="vendor-overview-meta-val">
                        {effectiveStartDate || '—'} — {effectiveEndDate || '—'}
                        {!isEditMode && dateMode === 'MULTI' && multiDates.length > 1
                          ? ` (${multiDates.length} fərqli çıxış)`
                          : ''}
                      </strong>
                    </div>
                  </div>

                  <div className="vendor-overview-meta-item">
                    <Users size={16} />
                    <div>
                      <span className="vendor-overview-meta-label">Qrup tutumu</span>
                      <strong className="vendor-overview-meta-val">{capacity} nəfər</strong>
                    </div>
                  </div>

                  <div className="vendor-overview-meta-item">
                    <ShieldCheck size={16} />
                    <div>
                      <span className="vendor-overview-meta-label">Viza / Pasport statusu</span>
                      <strong className="vendor-overview-meta-val">
                        {passportVisaRequired
                          ? 'Xarici pasport / viza tələb olunur'
                          : 'Viza tələb olunmur'}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="vendor-overview-vas-bar">
                  <div className="vendor-overview-vas-info">
                    <ShieldCheck size={15} />
                    <span>Viza Müraciəti və Məsləhət dəstəyi üçün rəsmi keçid:</span>
                  </div>
                  <a
                    href={VAS_CONTACT_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="vendor-vas-contact-link compact"
                  >
                    <span>VAS Contact</span>
                    <ExternalLink size={13} />
                  </a>
                </div>
              </div>
            </div>

            {/* Hotels & Prices Section */}
            <div className="vendor-overview-section-card">
              <div className="vendor-overview-section-head">
                <div className="vendor-overview-section-title">
                  <Building2 size={18} />
                  <div>
                    <h4>Hotellər & Qiymətlər ({hotelOptions.length})</h4>
                    <span>Səyahətçilər bron zamanı aşağıdakı otel seçimlərindən birini seçəcək</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="vendor-overview-edit-btn"
                  onClick={() => setStep(2)}
                >
                  <Edit3 size={13} />
                  <span>Düzəliş et</span>
                </button>
              </div>

              <div className="vendor-overview-hotels-grid">
                {hotelOptions.map((h, idx) => {
                  const p = parseFloat(h.price);
                  const isLowest =
                    minHotelPrice !== null && Number.isFinite(p) && p === minHotelPrice;
                  return (
                    <div
                      key={h.id}
                      className={`vendor-overview-hotel-card ${isLowest ? 'lowest' : ''}`}
                    >
                      <div className="vendor-overview-hotel-top">
                        <div className="vendor-overview-hotel-name-wrap">
                          <strong>{h.hotelName.trim() || `Hotel #${idx + 1}`}</strong>
                          <span className="vendor-overview-star-pill">
                            <Star size={12} />
                            <span>{h.hotelCategory}</span>
                          </span>
                        </div>
                        <div className="vendor-overview-hotel-price">
                          <strong>{Number.isFinite(p) && p > 0 ? `${p} AZN` : '—'}</strong>
                          {isLowest && hotelOptions.length > 1 && (
                            <span className="vendor-foreign-lowest-badge">Başlanğıc</span>
                          )}
                        </div>
                      </div>
                      <div className="vendor-overview-hotel-meta">
                        <span>Qidalanma: {h.mealPlan || '—'}</span>
                        {h.notes.trim() && <span>Qeyd: {h.notes.trim()}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Chronological Travel Timeline */}
            <div className="vendor-overview-section-card">
              <div className="vendor-overview-section-head">
                <div className="vendor-overview-section-title">
                  <Clock size={18} />
                  <div>
                    <h4>
                      Xronoloji Səyahət Xronikası ({foreignChronologicalTimeline.length} mərhələ)
                    </h4>
                    <span>
                      Bütün uçuş, şəhərlərarası transfer və günbəgün proqram bəndləri tarix və saata görə sıralanıb
                    </span>
                  </div>
                </div>
                <div className="vendor-overview-quick-jumps">
                  <button
                    type="button"
                    className="vendor-overview-edit-btn"
                    onClick={() => setStep(3)}
                  >
                    <Plane size={12} />
                    <span>Uçuşlar</span>
                  </button>
                  <button
                    type="button"
                    className="vendor-overview-edit-btn"
                    onClick={() => setStep(4)}
                  >
                    <ArrowRightLeft size={12} />
                    <span>Transferlər</span>
                  </button>
                  <button
                    type="button"
                    className="vendor-overview-edit-btn"
                    onClick={() => setStep(5)}
                  >
                    <Calendar size={12} />
                    <span>Proqram</span>
                  </button>
                </div>
              </div>

              {foreignChronologicalTimeline.length === 0 ? (
                <div className="vendor-overview-timeline-empty">
                  Uçuş, transfer və ya proqram bəndi hələ daxil edilməyib.
                </div>
              ) : (
                <div className="vendor-overview-timeline">
                  {foreignChronologicalTimeline.map((ev) => {
                    const kindLabel =
                      ev.kind === 'FLIGHT'
                        ? 'Uçuş'
                        : ev.kind === 'TRANSFER'
                        ? 'Transfer'
                        : 'Proqram';
                    const kindClass =
                      ev.kind === 'FLIGHT'
                        ? 'flight'
                        : ev.kind === 'TRANSFER'
                        ? 'transfer'
                        : 'program';
                    return (
                      <div key={ev.id} className={`vendor-overview-timeline-item ${kindClass}`}>
                        <div className="vendor-overview-timeline-marker">
                          {ev.kind === 'FLIGHT' ? (
                            <Plane size={14} />
                          ) : ev.kind === 'TRANSFER' ? (
                            <ArrowRightLeft size={14} />
                          ) : (
                            <Calendar size={14} />
                          )}
                        </div>
                        <div className="vendor-overview-timeline-content">
                          <div className="vendor-overview-timeline-head">
                            <span className={`vendor-overview-kind-badge ${kindClass}`}>
                              {kindLabel}
                            </span>
                            {ev.badgeText && (
                              <span className="vendor-overview-sub-badge">{ev.badgeText}</span>
                            )}
                            <span className="vendor-overview-datetime">
                              {ev.dateYmd ? `${ev.dateYmd} • ` : ''}
                              {ev.timeHHmm}
                              {ev.endTimeHHmm ? ` → ${ev.endTimeHHmm}` : ''}
                              {ev.endDateYmd ? ` (${ev.endDateYmd})` : ''}
                            </span>
                            {ev.durationText && (
                              <span className="vendor-overview-duration-pill">
                                {ev.durationText}
                              </span>
                            )}
                          </div>
                          <strong className="vendor-overview-timeline-title">{ev.title}</strong>
                          {ev.subtitle && (
                            <p className="vendor-overview-timeline-sub">{ev.subtitle}</p>
                          )}
                          {ev.notes && (
                            <p className="vendor-overview-timeline-notes">Qeyd: {ev.notes}</p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Services Summary */}
            <div className="vendor-overview-section-card">
              <div className="vendor-overview-section-head">
                <div className="vendor-overview-section-title">
                  <CheckCircle2 size={18} />
                  <div>
                    <h4>Xidmətlər Xülasəsi</h4>
                    <span>Qiymətə daxil olan və olmayan xidmətlər</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="vendor-overview-edit-btn"
                  onClick={() => setStep(6)}
                >
                  <Edit3 size={13} />
                  <span>Düzəliş et</span>
                </button>
              </div>

              <div className="vendor-overview-services-grid">
                <div className="vendor-overview-service-col included">
                  <h5>Qiymətə Daxildir</h5>
                  <ul>
                    {inclusionsText
                      .split('\n')
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .map((item, idx) => (
                        <li key={idx}>
                          <Check size={14} />
                          <span>{item}</span>
                        </li>
                      ))}
                  </ul>
                </div>

                <div className="vendor-overview-service-col excluded">
                  <h5>Qiymətə Daxil Deyil</h5>
                  <ul>
                    {exclusionsText
                      .split('\n')
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .map((item, idx) => (
                        <li key={idx}>
                          <X size={14} />
                          <span>{item}</span>
                        </li>
                      ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Wizard Footer Navigation Actions */}
      <div className="vendor-wizard-actions">
        {step > 1 && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => setStep((s) => s - 1)}
          >
            <ArrowLeft size={16} />
            <span>Əvvəlki</span>
          </Button>
        )}

        <div className="vendor-wizard-actions-right">
          {step < totalSteps ? (
            <Button
              key={`wizard-next-step-${step}`}
              type="button"
              variant="primary"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (step === 1 && !validateStep1()) return;
                if (step === 2 && !validateStep2()) return;
                if (step === 3 && type === 'FOREIGN' && !validateStep3()) return;
                if (step === 4 && type === 'FOREIGN' && !validateStep4()) return;
                if (step === 5 && type === 'FOREIGN' && !validateStep5()) return;
                if (step === 6 && type === 'FOREIGN' && !validateStep6()) return;
                handleGoToStep(Math.min(totalSteps, step + 1));
              }}
            >
              <span>Növbəti</span>
              <ArrowRight size={16} />
            </Button>
          ) : (
            <Button
              key="wizard-submit-tour-btn"
              type="submit"
              variant="primary"
              isLoading={isLoading}
            >
              <Save size={16} />
              <span>
                {type === 'FOREIGN'
                  ? isEditMode
                    ? 'Təsdiqlə və Dəyişiklikləri Yadda Saxla'
                    : 'Təsdiqlə və Turu Dərc Et'
                  : isEditMode
                  ? 'Dəyişiklikləri Yadda Saxla'
                  : 'Turu Dərc Et və Satışa Burax'}
              </span>
            </Button>
          )}
        </div>
      </div>
    </form>
  );
};
