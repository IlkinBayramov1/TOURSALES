export const OCCUPYING_BOOKING_STATUSES = ['CONFIRMED', 'PENDING', 'PARTIALLY_PAID', 'COMPLETED'];

export const VEHICLE_CATALOG = [
  {
    code: 'SEDAN_4',
    name: 'Sedan / Krossover (4 Yer)',
    shortLabel: 'Sedan (4 Yer)',
    category: 'MINI',
    badge: 'Fərdi',
    defaultCapacity: 4,
    minCapacity: 3,
    maxCapacity: 4,
    description: 'Kiçik qruplar və fərdi VIP turlar üçün komfortlu minik avtomobili.',
    seatLayout: { code: '1+2', label: '1+2 Kompakt', leftCols: 1, rightCols: 2, perRow: 3 },
    aliases: ['sedan', 'sedan_4', 'car', 'crossover', 'krossover']
  },
  {
    code: 'MERCEDES_VITO_7',
    name: 'Mercedes Vito VIP (7 Yer)',
    shortLabel: 'Mercedes Vito (7 Yer)',
    category: 'MINI',
    badge: 'VIP Transfer',
    defaultCapacity: 7,
    minCapacity: 6,
    maxCapacity: 8,
    description: '7-8 nəfərlik ailə və biznes səfərləri üçün Mercedes Vito mikroavtobusu.',
    seatLayout: { code: '1+2', label: '1+2 VIP Transfer', leftCols: 1, rightCols: 2, perRow: 3 },
    aliases: ['vito', 'mercedes vito', 'mercedes_vito_7', 'minivan']
  },
  {
    code: 'MERCEDES_VIANO_20',
    name: 'Mercedes Viano (20 Yer)',
    shortLabel: 'Mercedes Viano (20 Yer)',
    category: 'MICROBUS',
    badge: 'Komfort Transfer',
    defaultCapacity: 20,
    minCapacity: 12,
    maxCapacity: 22,
    description: '20 nəfərlik Mercedes Viano / uzun baza mikroavtobusu. İstəyə uyğun arxa və ya əlavə yerlər bloklana bilər.',
    seatLayout: { code: '1+2', label: '1+2 Dəhlizli', leftCols: 1, rightCols: 2, perRow: 3 },
    aliases: ['viano', 'mercedes viano', 'mercedes_viano_20']
  },
  {
    code: 'SPRINTER',
    name: 'Mercedes Sprinter (18 Yer)',
    shortLabel: 'Mercedes Sprinter (18 Yer)',
    category: 'MICROBUS',
    badge: 'Kompakt',
    defaultCapacity: 18,
    minCapacity: 14,
    maxCapacity: 20,
    description: '18 nəfərlik çevik Mercedes Sprinter mikroavtobusu. Dağ və həftəsonu turları üçün.',
    seatLayout: { code: '1+2', label: '1+2 Dəhlizli', leftCols: 1, rightCols: 2, perRow: 3 },
    aliases: ['sprinter', 'mercedes sprinter', 'sprinter_18', 'minibus']
  },
  {
    code: 'SPRINTER_20',
    name: 'Mercedes Sprinter Extra (20 Yer)',
    shortLabel: 'Sprinter Extra (20 Yer)',
    category: 'MICROBUS',
    badge: 'Ekstra Uzun',
    defaultCapacity: 20,
    minCapacity: 16,
    maxCapacity: 22,
    description: '20 nəfərlik geniş baqajlı Mercedes Sprinter Extra.',
    seatLayout: { code: '1+2', label: '1+2 Dəhlizli', leftCols: 1, rightCols: 2, perRow: 3 },
    aliases: ['sprinter_20', 'sprinter 20', 'sprinter extra']
  },
  {
    code: 'ISUZU_28',
    name: 'Isuzu / Hyundai County (28 Yer)',
    shortLabel: 'Isuzu Midibus (28 Yer)',
    category: 'MIDIBUS',
    badge: 'Orta Qrup',
    defaultCapacity: 28,
    minCapacity: 22,
    maxCapacity: 30,
    description: '28 nəfərlik rayon və dağ yolları üçün uyğunlaşdırılmış midibus.',
    seatLayout: { code: '2+2', label: '2+2 Dəhlizli', leftCols: 2, rightCols: 2, perRow: 4 },
    aliases: ['isuzu', 'isuzu_28', 'hyundai county', 'midibus']
  },
  {
    code: 'VIP_30',
    name: 'VIP Komfort Avtobus (30 Yer)',
    shortLabel: 'VIP Avtobus (2+1 · 30 Yer)',
    category: 'VIP',
    badge: 'VIP Komfort',
    defaultCapacity: 30,
    minCapacity: 24,
    maxCapacity: 35,
    description: '30 nəfərlik geniş ayaq məsafəli 2+1 biznes sinif tur avtobusu.',
    seatLayout: { code: '2+1', label: '2+1 Biznes Sxem', leftCols: 2, rightCols: 1, perRow: 3 },
    aliases: ['vip_30', 'vip 30', 'vip avtobus', 'vip neoplan']
  },
  {
    code: 'COACH_40',
    name: 'Orta Tur Avtobusu (40 Yer)',
    shortLabel: 'Tur Avtobusu (40 Yer)',
    category: 'COACH',
    badge: 'Komfort',
    defaultCapacity: 40,
    minCapacity: 36,
    maxCapacity: 45,
    description: '40 nəfərlik Mercedes Tourismo / Neoplan tipli klassik tur avtobusu.',
    seatLayout: { code: '2+2', label: '2+2 Dəhlizli', leftCols: 2, rightCols: 2, perRow: 4 },
    aliases: ['coach_40', 'tourismo', 'bus 40']
  },
  {
    code: 'STANDARD_48',
    name: 'Standart Tur Avtobusu (48 Yer)',
    shortLabel: 'Travego / Neoplan (48 Yer)',
    category: 'COACH',
    badge: 'Ən Populyar',
    defaultCapacity: 48,
    minCapacity: 40,
    maxCapacity: 52,
    description: '48 nəfərlik Mercedes Travego / Neoplan. Uzun məsafəli böyük qruplar üçün.',
    seatLayout: { code: '2+2', label: '2+2 Dəhlizli', leftCols: 2, rightCols: 2, perRow: 4 },
    aliases: ['standard_48', 'bus', 'avtobus', 'travego', 'neoplan', 'standard']
  },
  {
    code: 'COACH_54',
    name: 'Böyük Tur Avtobusu (54 Yer)',
    shortLabel: 'Setra / Travego L (54 Yer)',
    category: 'COACH',
    badge: 'Maksimum Tutum',
    defaultCapacity: 54,
    minCapacity: 50,
    maxCapacity: 60,
    description: '54 nəfərlik böyük qrup turları üçün yüksək tutumlu panoramik avtobus.',
    seatLayout: { code: '2+2', label: '2+2 Dəhlizli', leftCols: 2, rightCols: 2, perRow: 4 },
    aliases: ['coach_54', 'setra', '54', 'travego l']
  }
];

export function resolveVehicleSpec(transportTypeOrBusType, busCapacity = null) {
  const raw = String(transportTypeOrBusType || '').trim();
  const normalized = raw.toLowerCase();
  const cap = Number(busCapacity);

  if (normalized) {
    const exactCode = VEHICLE_CATALOG.find((v) => v.code.toLowerCase() === normalized);
    if (exactCode) return exactCode;

    const aliasMatch = VEHICLE_CATALOG.find((v) =>
      v.aliases.some((alias) => normalized === alias || (alias.length >= 4 && normalized.includes(alias)))
    );
    if (aliasMatch) return aliasMatch;
  }

  if (Number.isFinite(cap) && cap > 0) {
    if (cap <= 5) return VEHICLE_CATALOG.find((v) => v.code === 'SEDAN_4');
    if (cap <= 10) return VEHICLE_CATALOG.find((v) => v.code === 'MERCEDES_VITO_7');
    if (cap <= 19) return VEHICLE_CATALOG.find((v) => v.code === 'SPRINTER');
    if (cap <= 22) return VEHICLE_CATALOG.find((v) => v.code === 'MERCEDES_VIANO_20');
    if (cap <= 29) return VEHICLE_CATALOG.find((v) => v.code === 'ISUZU_28');
    if (cap <= 35) return VEHICLE_CATALOG.find((v) => v.code === 'VIP_30');
    if (cap <= 44) return VEHICLE_CATALOG.find((v) => v.code === 'COACH_40');
    if (cap <= 51) return VEHICLE_CATALOG.find((v) => v.code === 'STANDARD_48');
    return VEHICLE_CATALOG.find((v) => v.code === 'COACH_54');
  }

  return VEHICLE_CATALOG.find((v) => v.code === 'STANDARD_48');
}

export function formatVehicleDisplayName(spec, effectiveCapacity = null, short = false) {
  if (!spec) return effectiveCapacity ? `Avtobus (${effectiveCapacity} Yer)` : 'Avtobus';
  const rawLabel = short ? (spec.shortLabel || spec.name) : spec.name;
  const cap = Number(effectiveCapacity);
  if (!Number.isFinite(cap) || cap <= 0) return rawLabel;

  const stripped = rawLabel
    .replace(/(\s*·\s*)?\d+\s*Yer/gi, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (stripped.endsWith(')')) {
    return `${stripped.slice(0, -1)} · ${cap} Yer)`;
  }
  return `${stripped} (${cap} Yer)`;
}

export function computeSeatCoordinates(seatNumber, seatLayout) {
  const perRow = Number(seatLayout?.perRow) || ((Number(seatLayout?.leftCols) || 2) + (Number(seatLayout?.rightCols) || 2));
  const leftCols = Number(seatLayout?.leftCols) || 2;
  const zeroIdx = Math.max(0, Number(seatNumber) - 1);
  const row = Math.floor(zeroIdx / perRow) + 1;
  const column = (zeroIdx % perRow) + 1;
  const side = column <= leftCols ? 'LEFT' : 'RIGHT';
  return { row, column, side };
}

export function getVehicleFilterCondition(rawType) {
  const norm = String(rawType || '').trim().toUpperCase();
  if (!norm) return null;

  if (norm === 'FLIGHT') return { flightIncluded: true };

  if (norm === 'MINI') {
    return {
      OR: [
        { transportType: { in: ['SEDAN_4', 'MERCEDES_VITO_7'] } },
        { busCapacity: { lte: 10 } }
      ]
    };
  }

  if (norm === 'SPRINTER' || norm === 'MICROBUS') {
    return {
      OR: [
        { transportType: { in: ['SPRINTER', 'SPRINTER_20', 'MERCEDES_VIANO_20'] } },
        { transportType: { contains: 'Sprinter', mode: 'insensitive' } },
        { transportType: { contains: 'Viano', mode: 'insensitive' } },
        { busCapacity: { gt: 10, lte: 22 } }
      ]
    };
  }

  if (norm === 'VIP_30' || norm === 'VIP' || norm === 'MIDIBUS') {
    return {
      OR: [
        { transportType: { in: ['VIP_30', 'ISUZU_28'] } },
        { transportType: { contains: 'VIP', mode: 'insensitive' } },
        { busCapacity: { gt: 22, lte: 35 } }
      ]
    };
  }

  if (norm === 'STANDARD_48' || norm === 'COACH') {
    return {
      OR: [
        { transportType: { in: ['STANDARD_48', 'COACH_40', 'COACH_54'] } },
        { transportType: { contains: 'Bus', mode: 'insensitive' } },
        { busCapacity: { gte: 36 } }
      ]
    };
  }

  const matched = resolveVehicleSpec(rawType, null);
  if (matched && matched.code.toUpperCase() === norm) {
    return {
      OR: [
        { transportType: matched.code },
        { transportType: { contains: matched.shortLabel.split(' ')[0], mode: 'insensitive' } }
      ]
    };
  }

  return { transportType: { contains: rawType, mode: 'insensitive' } };
}
