export interface DeptDef {
  key: string;
  label: string;
}

export const CUSTOMER_DEPARTMENTS: DeptDef[] = [
  { key: 'ORDER_TOUR', label: 'Sifariş və Tur' },
  { key: 'CANCELLATION_REFUND', label: 'Ləğv və Geri Ödəniş' },
  { key: 'PAYMENT_CARD', label: 'Ödəniş və Kart' },
  { key: 'AGENCY_COMPLAINT', label: 'Agentlikdən Şikayət' },
  { key: 'CUSTOM_TOUR_TENDER', label: 'Fərdi Tur / Tender' },
  { key: 'ACCOUNT_TECHNICAL', label: 'Hesab və Texniki' },
  { key: 'OTHER', label: 'Digər' },
];

export const AGENCY_DEPARTMENTS: DeptDef[] = [
  { key: 'FINANCE_PAYOUT', label: 'Maliyyə və Çıxarış' },
  { key: 'TOUR_APPROVAL', label: 'Tur Təsdiqi' },
  { key: 'SUBSCRIPTION_PLAN', label: 'Abunəlik və Plan' },
  { key: 'ORDER_CUSTOMER_ISSUE', label: 'Sifariş və Müştəri Məsələsi' },
  { key: 'TENDER_DESK', label: 'Tender Masası' },
  { key: 'ACCOUNT_TECHNICAL', label: 'Hesab və Texniki' },
  { key: 'OTHER', label: 'Digər' },
];

export const ALL_DEPARTMENTS_MAP: Record<string, string> = {
  ...Object.fromEntries(CUSTOMER_DEPARTMENTS.map((d) => [d.key, d.label])),
  ...Object.fromEntries(AGENCY_DEPARTMENTS.map((d) => [d.key, d.label])),
  REFUND_REQUEST: 'Ləğv və Geri Ödəniş',
  DATE_OR_SEAT_CHANGE: 'Ləğv və Geri Ödəniş',
  COMPLAINT: 'Agentlikdən Şikayət',
  PAYMENT_ISSUE: 'Ödəniş və Kart',
  HOTEL_INQUIRY: 'Sifariş və Tur',
  GENERAL_SUPPORT: 'Digər',
  FINANCIAL_DISPUTE: 'Maliyyə və Çıxarış',
  TECHNICAL_ISSUE: 'Hesab və Texniki',
};

export const isClosedStatus = (status?: string) => {
  const s = String(status || '').toUpperCase();
  return s === 'CLOSED' || s === 'RESOLVED';
};

export const getStatusVariant = (
  status?: string
): 'warning' | 'success' | 'error' | 'neutral' | 'info' => {
  switch (String(status || '').toUpperCase()) {
    case 'OPEN':
      return 'info';
    case 'IN_PROGRESS':
      return 'warning';
    case 'ESCALATED_TO_ADMIN':
      return 'error';
    case 'ANSWERED':
    case 'WAITING_CUSTOMER':
    case 'WAITING_VENDOR':
      return 'info';
    case 'CUSTOMER_REPLY':
    case 'AGENCY_REPLY':
      return 'warning';
    case 'RESOLVED':
    case 'CLOSED':
      return 'neutral';
    default:
      return 'neutral';
  }
};

export const getStatusLabel = (status?: string) => {
  switch (String(status || '').toUpperCase()) {
    case 'OPEN':
      return 'Açıq';
    case 'IN_PROGRESS':
      return 'Araşdırılır';
    case 'ESCALATED_TO_ADMIN':
      return 'Araşdırılır (Arbitraj)';
    case 'ANSWERED':
    case 'WAITING_CUSTOMER':
    case 'WAITING_VENDOR':
      return 'Cavablandırıldı';
    case 'CUSTOMER_REPLY':
      return 'Müştəri cavabı';
    case 'AGENCY_REPLY':
      return 'Agentlik cavabı';
    case 'RESOLVED':
    case 'CLOSED':
      return 'Bağlı';
    default:
      return status || 'Açıq';
  }
};

export const getTurnMeta = (status?: string, requesterType?: string) => {
  const s = String(status || '').toUpperCase();
  if (s === 'CLOSED' || s === 'RESOLVED') {
    return { owner: 'NONE', label: '–' };
  }
  if (s === 'ANSWERED' || s === 'WAITING_CUSTOMER' || s === 'WAITING_VENDOR') {
    return {
      owner: 'REQUESTER',
      label: requesterType === 'AGENCY' ? 'Agentlik' : 'Müştəri',
    };
  }
  return { owner: 'SUPPORT', label: 'Support' };
};

export const getPriorityMeta = (priority?: string) => {
  switch (String(priority || 'MEDIUM').toUpperCase()) {
    case 'URGENT':
    case 'CRITICAL':
      return { key: 'URGENT', label: 'Təcili (2s)', cls: 'urgent' };
    case 'HIGH':
      return { key: 'HIGH', label: 'Yüksək (8s)', cls: 'high' };
    case 'LOW':
      return { key: 'LOW', label: 'Aşağı (48s)', cls: 'low' };
    case 'MEDIUM':
    default:
      return { key: 'MEDIUM', label: 'Orta (24s)', cls: 'medium' };
  }
};
