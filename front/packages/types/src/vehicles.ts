export type VehicleCategory = 'MINI' | 'MICROBUS' | 'MIDIBUS' | 'VIP' | 'COACH';

export interface VehicleSeatLayout {
  code: string;
  label: string;
  leftCols: number;
  rightCols: number;
  perRow: number;
}

export interface VehicleSpec {
  code: string;
  name: string;
  shortLabel: string;
  category: VehicleCategory;
  badge: string;
  defaultCapacity: number;
  minCapacity: number;
  maxCapacity: number;
  description: string;
  seatLayout: VehicleSeatLayout;
  aliases: string[];
}

export type BusType =
  | 'SEDAN_4'
  | 'MERCEDES_VITO_7'
  | 'MERCEDES_VIANO_20'
  | 'SPRINTER'
  | 'SPRINTER_20'
  | 'ISUZU_28'
  | 'VIP_30'
  | 'COACH_40'
  | 'STANDARD_48'
  | 'COACH_54'
  | (string & {});

export const VEHICLE_CATALOG: VehicleSpec[] = [
  {
    code: 'MERCEDES_VIANO_20',
    name: 'Mercedes Viano (20 Yer)',
    shortLabel: 'Mercedes Viano (20 Yer)',
    category: 'MICROBUS',
    badge: 'Komfort Transfer',
    defaultCapacity: 20,
    minCapacity: 12,
    maxCapacity: 22,
    description: '20 nəfərlik Mercedes Viano / uzun baza mikroavtobusu. İstəyə uyğun istifadə olunmayacaq yerlər bloklana bilər.',
    seatLayout: { code: '1+2', label: '1+2 Dəhlizli', leftCols: 1, rightCols: 2, perRow: 3 },
    aliases: ['viano', 'mercedes viano', 'mercedes_viano_20'],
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
    aliases: ['sprinter', 'mercedes sprinter', 'sprinter_18', 'minibus'],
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
    aliases: ['sprinter_20', 'sprinter 20', 'sprinter extra'],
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
    aliases: ['vito', 'mercedes vito', 'mercedes_vito_7', 'minivan'],
  },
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
    aliases: ['sedan', 'sedan_4', 'car', 'crossover', 'krossover'],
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
    aliases: ['isuzu', 'isuzu_28', 'hyundai county', 'midibus'],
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
    aliases: ['vip_30', 'vip 30', 'vip avtobus', 'vip neoplan'],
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
    aliases: ['coach_40', 'tourismo', 'bus 40'],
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
    aliases: ['standard_48', 'bus', 'avtobus', 'travego', 'neoplan', 'standard'],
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
    aliases: ['coach_54', 'setra', '54', 'travego l'],
  },
];

export function resolveVehicleSpec(transportTypeOrBusType?: string | null, busCapacity?: number | null): VehicleSpec {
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
    if (cap <= 5) return VEHICLE_CATALOG.find((v) => v.code === 'SEDAN_4')!;
    if (cap <= 10) return VEHICLE_CATALOG.find((v) => v.code === 'MERCEDES_VITO_7')!;
    if (cap <= 19) return VEHICLE_CATALOG.find((v) => v.code === 'SPRINTER')!;
    if (cap <= 22) return VEHICLE_CATALOG.find((v) => v.code === 'MERCEDES_VIANO_20')!;
    if (cap <= 29) return VEHICLE_CATALOG.find((v) => v.code === 'ISUZU_28')!;
    if (cap <= 35) return VEHICLE_CATALOG.find((v) => v.code === 'VIP_30')!;
    if (cap <= 44) return VEHICLE_CATALOG.find((v) => v.code === 'COACH_40')!;
    if (cap <= 51) return VEHICLE_CATALOG.find((v) => v.code === 'STANDARD_48')!;
    return VEHICLE_CATALOG.find((v) => v.code === 'COACH_54')!;
  }

  return VEHICLE_CATALOG.find((v) => v.code === 'STANDARD_48')!;
}

export interface VehicleLayoutRow<T> {
  rowNumber: number;
  leftSeats: T[];
  rightSeats: T[];
}

export function groupSeatsIntoLayoutRows<T extends { seatNumber: number; row?: number; column?: number }>(
  seats: T[],
  layout?: Partial<VehicleSeatLayout> | null
): VehicleLayoutRow<T>[] {
  const leftCols = Math.max(1, Number(layout?.leftCols) || 2);
  const rightCols = Math.max(1, Number(layout?.rightCols) || 2);
  const perRow = Math.max(2, Number(layout?.perRow) || leftCols + rightCols);

  const sorted = [...(seats || [])].sort((a, b) => a.seatNumber - b.seatNumber);
  const rows: VehicleLayoutRow<T>[] = [];

  for (let i = 0; i < sorted.length; i += perRow) {
    const chunk = sorted.slice(i, i + perRow);
    rows.push({
      rowNumber: Math.floor(i / perRow) + 1,
      leftSeats: chunk.slice(0, leftCols),
      rightSeats: chunk.slice(leftCols, leftCols + rightCols),
    });
  }

  return rows;
}

export function formatVehicleDisplayName(
  spec: VehicleSpec | null | undefined,
  effectiveCapacity?: number | null,
  short = false
): string {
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
