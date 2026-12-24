export interface AgencyDepartmentOption {
  key: string;
  label: string;
  description: string;
  accountantAllowed?: boolean;
}

export const AGENCY_DEPARTMENTS: AgencyDepartmentOption[] = [
  {
    key: 'FINANCE_PAYOUT',
    label: 'Maliyyə və Çıxarış',
    description: 'Balans, komissiya hesabatı və çıxarış (payout) əməliyyatları',
    accountantAllowed: true,
  },
  {
    key: 'TOUR_APPROVAL',
    label: 'Tur Təsdiqi',
    description: 'Turların dərc olunması, düzəlişi və platforma moderasiyası',
    accountantAllowed: false,
  },
  {
    key: 'SUBSCRIPTION_PLAN',
    label: 'Abunəlik və Plan',
    description: 'Tarif planı, limitlər, paket yeniləməsi və imtiyazlar',
    accountantAllowed: false,
  },
  {
    key: 'ORDER_CUSTOMER_ISSUE',
    label: 'Sifariş və Müştəri Məsələsi',
    description: 'Sifariş əməliyyatları, yer/tarix dəyişikliyi və müştəri ilə əlaqəli sorğular',
    accountantAllowed: false,
  },
  {
    key: 'ACCOUNT_TECHNICAL',
    label: 'Hesab və Texniki',
    description: 'Şirkət hesabı, əməkdaş rolları, API və texniki dəstək',
    accountantAllowed: false,
  },
  {
    key: 'OTHER',
    label: 'Digər',
    description: 'Yuxarıdakı şöbələrə aid olmayan digər agentlik müraciətləri',
    accountantAllowed: false,
  },
];

export const ACCOUNTANT_FINANCE_DEPTS = new Set(['FINANCE_PAYOUT', 'FINANCIAL_DISPUTE']);

export const isAccountantFinanceDepartment = (departmentOrCategory?: string | null): boolean => {
  const key = String(departmentOrCategory || '').trim().toUpperCase();
  return ACCOUNTANT_FINANCE_DEPTS.has(key);
};

export const VENDOR_PRIORITIES = [
  { key: 'LOW', label: 'Aşağı', hint: 'Adi sorğu' },
  { key: 'MEDIUM', label: 'Orta', hint: 'Standart müddət' },
  { key: 'HIGH', label: 'Yüksək', hint: 'Təcili baxış' },
] as const;

export const getPriorityLabel = (priority?: string | null): string => {
  switch (String(priority || 'MEDIUM').toUpperCase()) {
    case 'LOW':
      return 'Aşağı';
    case 'HIGH':
      return 'Yüksək';
    case 'URGENT':
    case 'CRITICAL':
      return 'Təcili';
    case 'MEDIUM':
    default:
      return 'Orta';
  }
};

export const getVendorDepartmentLabel = (departmentOrCategory?: string | null): string => {
  const key = String(departmentOrCategory || '').trim().toUpperCase();
  const match = AGENCY_DEPARTMENTS.find((d) => d.key === key);
  if (match) return match.label;
  switch (key) {
    case 'TENDER_DESK':
      return 'Tender Masası';
    case 'FINANCIAL_DISPUTE':
      return 'Maliyyə və Çıxarış';
    case 'TECHNICAL_ISSUE':
      return 'Hesab və Texniki';
    case 'GENERAL_SUPPORT':
      return 'Digər';
    default:
      return 'Digər';
  }
};

export interface VendorTicketStatusMeta {
  code: string;
  label: string;
  badgeClass: string;
  turnLabel: string;
  turnOwner: 'SUPPORT' | 'REQUESTER' | 'NONE';
  isClosed: boolean;
}

export const getVendorTicketStatusInfo = (status?: string | null): VendorTicketStatusMeta => {
  const s = String(status || 'OPEN').toUpperCase();
  switch (s) {
    case 'OPEN':
      return {
        code: 'OPEN',
        label: 'Açıq',
        badgeClass: 'open',
        turnLabel: 'Support',
        turnOwner: 'SUPPORT',
        isClosed: false,
      };
    case 'IN_PROGRESS':
    case 'ESCALATED_TO_ADMIN':
      return {
        code: 'IN_PROGRESS',
        label: 'Araşdırılır',
        badgeClass: 'waiting',
        turnLabel: 'Support',
        turnOwner: 'SUPPORT',
        isClosed: false,
      };
    case 'ANSWERED':
    case 'WAITING_VENDOR':
    case 'WAITING_CUSTOMER':
      return {
        code: 'ANSWERED',
        label: 'Cavablandırıldı',
        badgeClass: 'answered',
        turnLabel: 'Siz (Agentlik)',
        turnOwner: 'REQUESTER',
        isClosed: false,
      };
    case 'AGENCY_REPLY':
    case 'CUSTOMER_REPLY':
      return {
        code: 'AGENCY_REPLY',
        label: 'Agentlik cavabı',
        badgeClass: 'reply',
        turnLabel: 'Support',
        turnOwner: 'SUPPORT',
        isClosed: false,
      };
    case 'CLOSED':
    case 'RESOLVED':
      return {
        code: 'CLOSED',
        label: 'Bağlı',
        badgeClass: 'resolved',
        turnLabel: '–',
        turnOwner: 'NONE',
        isClosed: true,
      };
    default:
      return {
        code: s,
        label: s,
        badgeClass: 'open',
        turnLabel: 'Support',
        turnOwner: 'SUPPORT',
        isClosed: false,
      };
  }
};
