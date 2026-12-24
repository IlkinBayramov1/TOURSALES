/**
 * Xarici ölkələr və aviaşirkətlər kataloqu + uçuş məlumatları normalizasiyası
 */

export const FOREIGN_COUNTRIES_CATALOG = [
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

export const AIRLINES_CATALOG = [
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

export function formatFlightDurationAz(totalMinutes) {
  const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hours > 0 && rem > 0) return `${hours} saat ${rem} dəq`;
  if (hours > 0) return `${hours} saat`;
  if (rem > 0) return `${rem} dəq`;
  return '0 dəq';
}

export function normalizeAdditionalCountriesList(input, primaryCountry = '') {
  let raw = input;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      raw = Array.isArray(parsed) ? parsed : trimmed.split(',').map((s) => s.trim());
    } catch {
      raw = trimmed.split(',').map((s) => s.trim());
    }
  }
  if (!Array.isArray(raw)) return [];

  const primaryNorm = String(primaryCountry || '').trim().toLowerCase();
  const seen = new Set();
  const result = [];
  for (const entry of raw) {
    const label = String(entry || '').trim();
    if (!label) continue;
    const key = label.toLowerCase();
    if (primaryNorm && key === primaryNorm) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(label);
  }
  return result;
}

export function shiftYmdDateByDays(ymd, deltaDays) {
  if (!ymd || typeof ymd !== 'string' || !Number.isFinite(deltaDays) || deltaDays === 0) {
    return ymd;
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return ymd;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime())) return ymd;
  d.setUTCDate(d.getUTCDate() + deltaDays);
  const y = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${mo}-${day}`;
}

export function shiftFlightDetailsByDays(flightDetails, deltaDays) {
  if (!flightDetails || typeof flightDetails !== 'object' || !deltaDays) {
    return flightDetails;
  }
  const shiftSeg = (seg) => {
    if (!seg || typeof seg !== 'object') return seg;
    return {
      ...seg,
      departureDate: seg.departureDate ? shiftYmdDateByDays(seg.departureDate, deltaDays) : seg.departureDate,
      arrivalDate: seg.arrivalDate ? shiftYmdDateByDays(seg.arrivalDate, deltaDays) : seg.arrivalDate,
    };
  };
  return {
    outbound: flightDetails.outbound ? shiftSeg(flightDetails.outbound) : null,
    return: flightDetails.return ? shiftSeg(flightDetails.return) : null,
    additionalFlights: Array.isArray(flightDetails.additionalFlights)
      ? flightDetails.additionalFlights.map(shiftSeg).filter(Boolean)
      : [],
  };
}

export const TRANSFER_TRANSPORT_TYPES = [
  'VIP Mercedes Vito / Minivan',
  'Mercedes Sprinter (Mikroavtobus)',
  'Böyük Turizm Avtobusu',
  'Sürətli Qatar (High-Speed Rail)',
  'Şəxsi Avtomobil (Sedan / SUV)',
  'Bərə / Dəniz Nəqliyyatı',
];

export const FOREIGN_HOTEL_CATEGORIES = [
  '5*',
  '4*',
  '3*',
  'Resort',
  'Boutique',
  'Apart',
];

export function shiftTransfersByDays(transfers, deltaDays) {
  if (!Array.isArray(transfers) || !deltaDays) {
    return Array.isArray(transfers) ? transfers : [];
  }
  return transfers.map((tr) => {
    if (!tr || typeof tr !== 'object') return tr;
    return {
      ...tr,
      transferDate: tr.transferDate ? shiftYmdDateByDays(tr.transferDate, deltaDays) : tr.transferDate,
    };
  });
}
