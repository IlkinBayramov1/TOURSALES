export type FlightSegmentDirection =
  | 'OUTBOUND'
  | 'RETURN'
  | 'OUTBOUND_ALT'
  | 'RETURN_ALT'
  | 'CONNECTING'
  | 'OTHER';

export interface FlightSegment {
  id: string;
  direction: FlightSegmentDirection;
  label?: string;
  airline: string;
  flightNumber?: string;
  departureDate: string; // YYYY-MM-DD
  departureTime: string; // HH:mm
  arrivalDate?: string;  // YYYY-MM-DD (gecə uçuşu və ya ertəsi gün eniş üçün)
  arrivalTime: string;   // HH:mm
  durationMinutes: number;
  notes?: string;
}

export interface TourFlightDetails {
  outbound: FlightSegment;
  return: FlightSegment;
  additionalFlights: FlightSegment[];
}

export interface ForeignCountryCatalogItem {
  code: string;
  nameAz: string;
  group: string;
}

export interface AirlineCatalogItem {
  code: string;
  name: string;
}

export const FOREIGN_COUNTRIES_CATALOG: ForeignCountryCatalogItem[] = [
  { code: 'Turkey', nameAz: 'Türkiyə', group: 'Türkiyə və Qafqaz' },
  { code: 'Georgia', nameAz: 'Gürcüstan', group: 'Türkiyə və Qafqaz' },
  { code: 'UAE', nameAz: 'BƏƏ (Dubay)', group: 'Yaxın Şərq' },
  { code: 'Qatar', nameAz: 'Qətər', group: 'Yaxın Şərq' },
  { code: 'SaudiArabia', nameAz: 'Səudiyyə Ərəbistanı', group: 'Yaxın Şərq' },
  { code: 'Egypt', nameAz: 'Misir', group: 'Yaxın Şərq və Afrika' },
  { code: 'Morocco', nameAz: 'Mərakeş', group: 'Yaxın Şərq və Afrika' },
  { code: 'Italy', nameAz: 'İtaliya', group: 'Avropa' },
  { code: 'France', nameAz: 'Fransa', group: 'Avropa' },
  { code: 'Switzerland', nameAz: 'İsveçrə', group: 'Avropa' },
  { code: 'Germany', nameAz: 'Almaniya', group: 'Avropa' },
  { code: 'Spain', nameAz: 'İspaniya', group: 'Avropa' },
  { code: 'Austria', nameAz: 'Avstriya', group: 'Avropa' },
  { code: 'Czechia', nameAz: 'Çexiya', group: 'Avropa' },
  { code: 'Hungary', nameAz: 'Macarıstan', group: 'Avropa' },
  { code: 'Netherlands', nameAz: 'Niderland', group: 'Avropa' },
  { code: 'Greece', nameAz: 'Yunanıstan', group: 'Avropa' },
  { code: 'UK', nameAz: 'Böyük Britaniya', group: 'Avropa' },
  { code: 'Poland', nameAz: 'Polşa', group: 'Avropa' },
  { code: 'Montenegro', nameAz: 'Monteneqro', group: 'Avropa' },
  { code: 'Serbia', nameAz: 'Serbiya', group: 'Avropa' },
  { code: 'Russia', nameAz: 'Rusiya', group: 'MDB və Asiya' },
  { code: 'Uzbekistan', nameAz: 'Özbəkistan', group: 'MDB və Asiya' },
  { code: 'Kazakhstan', nameAz: 'Qazaxıstan', group: 'MDB və Asiya' },
  { code: 'Maldives', nameAz: 'Maldiv Adaları', group: 'Ekzotik və Asiya' },
  { code: 'Indonesia', nameAz: 'İndoneziya (Bali)', group: 'Ekzotik və Asiya' },
  { code: 'Thailand', nameAz: 'Tailand', group: 'Ekzotik və Asiya' },
  { code: 'Malaysia', nameAz: 'Malayziya', group: 'Ekzotik və Asiya' },
  { code: 'Singapore', nameAz: 'Sinqapur', group: 'Ekzotik və Asiya' },
  { code: 'Japan', nameAz: 'Yaponiya', group: 'Ekzotik və Asiya' },
  { code: 'SouthKorea', nameAz: 'Cənubi Koreya', group: 'Ekzotik və Asiya' },
];

export const AIRLINES_CATALOG: AirlineCatalogItem[] = [
  { code: 'J2', name: 'AZAL (Azerbaijan Airlines)' },
  { code: 'TK', name: 'Turkish Airlines' },
  { code: 'PC', name: 'Pegasus Airlines' },
  { code: 'VF', name: 'AJet (AnadoluJet)' },
  { code: 'FZ', name: 'FlyDubai' },
  { code: 'G9', name: 'Air Arabia' },
  { code: 'W6', name: 'Wizz Air' },
  { code: 'QR', name: 'Qatar Airways' },
  { code: 'LH', name: 'Lufthansa' },
  { code: 'EK', name: 'Emirates' },
  { code: 'EY', name: 'Etihad Airways' },
  { code: 'KC', name: 'Air Astana' },
  { code: 'HY', name: 'Uzbekistan Airways' },
  { code: 'J9', name: 'Jazeera Airways' },
  { code: 'XY', name: 'Flynas' },
];

export const FLIGHT_DIRECTION_LABELS: Record<FlightSegmentDirection, string> = {
  OUTBOUND: 'Gediş Bileti',
  RETURN: 'Dönüş Bileti',
  OUTBOUND_ALT: 'Gediş (Alternativ saat / aviaşirkət)',
  RETURN_ALT: 'Dönüş (Alternativ saat / aviaşirkət)',
  CONNECTING: 'Tranzit / Ara Uçuş',
  OTHER: 'Əlavə Uçuş',
};

export function formatFlightDuration(totalMinutes?: number | null): string {
  const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hours > 0 && rem > 0) return `${hours} saat ${rem} dəq`;
  if (hours > 0) return `${hours} saat`;
  if (rem > 0) return `${rem} dəq`;
  return '0 dəq';
}

export function suggestFlightDurationMinutes(
  departureDate: string,
  departureTime: string,
  arrivalDate: string | undefined,
  arrivalTime: string
): number | null {
  if (!departureTime || !arrivalTime) return null;
  const depMatch = /^(\d{1,2}):(\d{2})$/.exec(departureTime.trim());
  const arrMatch = /^(\d{1,2}):(\d{2})$/.exec(arrivalTime.trim());
  if (!depMatch || !arrMatch) return null;

  const depTimeMins = Number(depMatch[1]) * 60 + Number(depMatch[2]);
  const arrTimeMins = Number(arrMatch[1]) * 60 + Number(arrMatch[2]);

  if (departureDate && arrivalDate && arrivalDate !== departureDate) {
    const d1 = new Date(`${departureDate}T00:00:00Z`).getTime();
    const d2 = new Date(`${arrivalDate}T00:00:00Z`).getTime();
    if (!Number.isNaN(d1) && !Number.isNaN(d2)) {
      const diffDays = Math.round((d2 - d1) / 86400000);
      const total = diffDays * 1440 + (arrTimeMins - depTimeMins);
      return total > 0 && total <= 72 * 60 ? total : null;
    }
  }

  let diff = arrTimeMins - depTimeMins;
  if (diff <= 0) diff += 1440; // Ertəsi günə keçən gecə uçuşu kimi qiymətləndir
  return diff > 0 && diff <= 48 * 60 ? diff : null;
}

export function getFlightDirectionLabel(direction?: FlightSegmentDirection | string): string {
  if (!direction) return FLIGHT_DIRECTION_LABELS.OTHER;
  return FLIGHT_DIRECTION_LABELS[direction as FlightSegmentDirection] || FLIGHT_DIRECTION_LABELS.OTHER;
}

export interface ForeignHotelOption {
  id: string;
  hotelName: string;
  hotelCategory: string;
  price: number;
  mealPlan?: string;
  notes?: string;
  sortOrder?: number;
}

export interface TourTransferItem {
  id: string;
  transportType: string;
  fromLocation: string;
  toLocation: string;
  transferDate: string; // YYYY-MM-DD
  transferTime: string; // HH:mm
  notes?: string;
}

export const TRANSFER_TRANSPORT_TYPES: string[] = [
  'VIP Mercedes Vito / Minivan',
  'Mercedes Sprinter (Mikroavtobus)',
  'Böyük Turizm Avtobusu',
  'Sürətli Qatar (High-Speed Rail)',
  'Şəxsi Avtomobil (Sedan / SUV)',
  'Bərə / Dəniz Nəqliyyatı',
];

export const FOREIGN_HOTEL_CATEGORIES: { value: string; label: string }[] = [
  { value: '5*', label: '5 Ulduz (Lüks / 5*)' },
  { value: '4*', label: '4 Ulduz (Komfort / 4*)' },
  { value: '3*', label: '3 Ulduz (Standart / 3*)' },
  { value: 'Resort', label: 'Resort / Çimərlik Oteli' },
  { value: 'Boutique', label: 'Butik / Tarixi Otel' },
  { value: 'Apart', label: 'Apart-Otel' },
];

export const FOREIGN_MEAL_PLANS: { value: string; label: string }[] = [
  { value: 'Səhər yeməyi (BB)', label: 'Səhər yeməyi (BB - Bed & Breakfast)' },
  { value: 'Yarım pansion (HB)', label: 'Yarım pansion (HB - Səhər və Şam yeməyi)' },
  { value: 'Tam pansion (FB)', label: 'Tam pansion (FB - 3 dəfə yemək)' },
  { value: 'Hər şey daxil (All Inclusive)', label: 'Hər şey daxil (All Inclusive)' },
  { value: 'Ultra All Inclusive (UAI)', label: 'Ultra All Inclusive (UAI - 24 saat)' },
  { value: 'Yeməksiz (RO)', label: 'Yeməksiz (RO - Yalnız otaq)' },
];

export const VAS_CONTACT_URL = '/contact?topic=visa';

export function resolveVasContactUrl(overrideUrl?: string | null): string {
  const candidate = typeof overrideUrl === 'string' ? overrideUrl.trim() : '';
  return candidate || VAS_CONTACT_URL;
}

export type ForeignTimelineEventKind = 'FLIGHT' | 'TRANSFER' | 'ITINERARY';

export interface ChronologicalTimelineEvent {
  id: string;
  kind: ForeignTimelineEventKind;
  dateYmd: string;
  timeHHmm: string;
  endTimeHHmm?: string;
  endDateYmd?: string;
  title: string;
  subtitle?: string;
  badgeText?: string;
  durationText?: string;
  notes?: string;
}

function toYmdOnly(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  const direct = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  if (direct) return direct[1];
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return '';
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysYmdSafe(ymd: string, deltaDays: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return '';
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(dt.getTime())) return '';
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const y = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${mo}-${day}`;
}

function normalizeTimeKey(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '09:00';
  const m = /(\d{1,2}):(\d{2})/.exec(raw.trim());
  if (!m) return '09:00';
  return `${String(Number(m[1])).padStart(2, '0')}:${m[2]}`;
}

export function buildForeignChronologicalTimeline(input: {
  startDate?: string | null;
  flightIncluded?: boolean;
  flightDetails?: TourFlightDetails | null;
  intercityTransfers?: TourTransferItem[] | null;
  itinerary?: Array<{
    id?: string;
    day?: number;
    time?: string;
    title?: string;
    description?: string;
  }> | null;
}): ChronologicalTimelineEvent[] {
  const bucket: Array<{ sortKey: string; priority: number; event: ChronologicalTimelineEvent }> = [];
  const baseStartYmd = toYmdOnly(input.startDate);

  if (input.flightIncluded !== false && input.flightDetails) {
    const pushFlight = (seg: FlightSegment | null | undefined, fallbackBadge: string, prefix: string) => {
      if (!seg || !seg.airline) return;
      const dateYmd = toYmdOnly(seg.departureDate) || baseStartYmd || '9999-12-31';
      const timeHHmm = normalizeTimeKey(seg.departureTime);
      const label = seg.label?.trim() || fallbackBadge;
      bucket.push({
        sortKey: `${dateYmd}|${timeHHmm}`,
        priority: 0,
        event: {
          id: `${prefix}-${seg.id || label}`,
          kind: 'FLIGHT',
          dateYmd: dateYmd === '9999-12-31' ? '' : dateYmd,
          timeHHmm: seg.departureTime || timeHHmm,
          endTimeHHmm: seg.arrivalTime || undefined,
          endDateYmd: seg.arrivalDate && seg.arrivalDate !== seg.departureDate ? seg.arrivalDate : undefined,
          title: `${label}: ${seg.airline}${seg.flightNumber ? ` (${seg.flightNumber})` : ''}`,
          subtitle: seg.arrivalTime
            ? `Çıxış ${seg.departureTime || '—'} → Eniş ${seg.arrivalTime}${
                seg.arrivalDate && seg.arrivalDate !== seg.departureDate ? ` (${seg.arrivalDate})` : ''
              }`
            : undefined,
          badgeText: getFlightDirectionLabel(seg.direction),
          durationText: seg.durationMinutes > 0 ? formatFlightDuration(seg.durationMinutes) : undefined,
          notes: seg.notes || undefined,
        },
      });
    };

    pushFlight(input.flightDetails.outbound, 'Gediş Uçuşu', 'flight-out');
    if (Array.isArray(input.flightDetails.additionalFlights)) {
      input.flightDetails.additionalFlights.forEach((seg, idx) =>
        pushFlight(seg, `Əlavə Uçuş #${idx + 1}`, `flight-add-${idx}`)
      );
    }
    pushFlight(input.flightDetails.return, 'Dönüş Uçuşu', 'flight-ret');
  }

  if (Array.isArray(input.intercityTransfers)) {
    input.intercityTransfers.forEach((tr, idx) => {
      if (!tr || (!tr.fromLocation && !tr.toLocation && !tr.transportType)) return;
      const dateYmd = toYmdOnly(tr.transferDate) || baseStartYmd || '9999-12-31';
      const timeHHmm = normalizeTimeKey(tr.transferTime);
      bucket.push({
        sortKey: `${dateYmd}|${timeHHmm}`,
        priority: 1,
        event: {
          id: `transfer-${tr.id || idx}`,
          kind: 'TRANSFER',
          dateYmd: dateYmd === '9999-12-31' ? '' : dateYmd,
          timeHHmm: tr.transferTime || timeHHmm,
          title: `${tr.fromLocation || '—'} → ${tr.toLocation || '—'}`,
          subtitle: tr.transportType ? `Nəqliyyat: ${tr.transportType}` : undefined,
          badgeText: 'Şəhərlərarası Transfer',
          notes: tr.notes || undefined,
        },
      });
    });
  }

  if (Array.isArray(input.itinerary)) {
    input.itinerary.forEach((item, idx) => {
      if (!item || (!item.title && !item.description)) return;
      const dayNum = Math.max(1, Number(item.day) || 1);
      const computedDate = baseStartYmd ? addDaysYmdSafe(baseStartYmd, dayNum - 1) : '';
      const dateYmd = computedDate || `9999-12-${String(Math.min(31, dayNum)).padStart(2, '0')}`;
      const timeHHmm = normalizeTimeKey(item.time);
      bucket.push({
        sortKey: `${dateYmd}|${timeHHmm}`,
        priority: 2,
        event: {
          id: `itin-${item.id || idx}`,
          kind: 'ITINERARY',
          dateYmd: computedDate,
          timeHHmm: item.time || timeHHmm,
          title: item.title || `Gün ${dayNum} Proqramı`,
          subtitle: item.description || undefined,
          badgeText: `${dayNum}-ci Gün`,
        },
      });
    });
  }

  bucket.sort((a, b) => {
    const cmp = a.sortKey.localeCompare(b.sortKey);
    if (cmp !== 0) return cmp;
    return a.priority - b.priority;
  });

  return bucket.map((entry) => entry.event);
}
