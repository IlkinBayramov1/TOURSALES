export const REQUESTER_TYPES = {
  CUSTOMER: 'CUSTOMER',
  AGENCY: 'AGENCY',
};

export const TURN_OWNERS = {
  SUPPORT: 'SUPPORT',
  REQUESTER: 'REQUESTER',
  NONE: 'NONE',
};

export const TICKET_STATUSES = {
  OPEN: 'OPEN',
  IN_PROGRESS: 'IN_PROGRESS',
  ANSWERED: 'ANSWERED',
  CUSTOMER_REPLY: 'CUSTOMER_REPLY',
  AGENCY_REPLY: 'AGENCY_REPLY',
  CLOSED: 'CLOSED',
  // Legacy aliases kept only for read/compat
  WAITING_CUSTOMER: 'WAITING_CUSTOMER',
  RESOLVED: 'RESOLVED',
  ESCALATED_TO_ADMIN: 'ESCALATED_TO_ADMIN',
};

export const CUSTOMER_DEPARTMENTS = [
  { key: 'ORDER_TOUR', label: 'Sifariş və Tur' },
  { key: 'CANCELLATION_REFUND', label: 'Ləğv və Geri Ödəniş' },
  { key: 'PAYMENT_CARD', label: 'Ödəniş və Kart' },
  { key: 'AGENCY_COMPLAINT', label: 'Agentlikdən Şikayət' },
  { key: 'CUSTOM_TOUR_TENDER', label: 'Fərdi Tur / Tender' },
  { key: 'ACCOUNT_TECHNICAL', label: 'Hesab və Texniki' },
  { key: 'OTHER', label: 'Digər' },
];

export const AGENCY_DEPARTMENTS = [
  { key: 'FINANCE_PAYOUT', label: 'Maliyyə və Çıxarış' },
  { key: 'TOUR_APPROVAL', label: 'Tur Təsdiqi' },
  { key: 'SUBSCRIPTION_PLAN', label: 'Abunəlik və Plan' },
  { key: 'ORDER_CUSTOMER_ISSUE', label: 'Sifariş və Müştəri Məsələsi' },
  { key: 'TENDER_DESK', label: 'Tender Masası' },
  { key: 'ACCOUNT_TECHNICAL', label: 'Hesab və Texniki' },
  { key: 'OTHER', label: 'Digər' },
];

const CUSTOMER_KEYS = new Set(CUSTOMER_DEPARTMENTS.map((d) => d.key));
const AGENCY_KEYS = new Set(AGENCY_DEPARTMENTS.map((d) => d.key));

const LEGACY_TO_CUSTOMER_DEPT = {
  ORDER_TOUR: 'ORDER_TOUR',
  BOOKING_ISSUE: 'ORDER_TOUR',
  REFUND_REQUEST: 'CANCELLATION_REFUND',
  DATE_OR_SEAT_CHANGE: 'CANCELLATION_REFUND',
  REFUND: 'CANCELLATION_REFUND',
  PAYMENT_ISSUE: 'PAYMENT_CARD',
  PAYMENT: 'PAYMENT_CARD',
  COMPLAINT: 'AGENCY_COMPLAINT',
  TOUR_QUALITY: 'AGENCY_COMPLAINT',
  HOTEL_INQUIRY: 'ORDER_TOUR',
  TECHNICAL_ISSUE: 'ACCOUNT_TECHNICAL',
  GENERAL_SUPPORT: 'OTHER',
};

const LEGACY_TO_AGENCY_DEPT = {
  FINANCIAL_DISPUTE: 'FINANCE_PAYOUT',
  FINANCE_PAYOUT: 'FINANCE_PAYOUT',
  TOUR_APPROVAL: 'TOUR_APPROVAL',
  SUBSCRIPTION_PLAN: 'SUBSCRIPTION_PLAN',
  ORDER_CUSTOMER_ISSUE: 'ORDER_CUSTOMER_ISSUE',
  REFUND_REQUEST: 'ORDER_CUSTOMER_ISSUE',
  COMPLAINT: 'ORDER_CUSTOMER_ISSUE',
  TENDER_DESK: 'TENDER_DESK',
  TECHNICAL_ISSUE: 'ACCOUNT_TECHNICAL',
  ACCOUNT_TECHNICAL: 'ACCOUNT_TECHNICAL',
  GENERAL_SUPPORT: 'OTHER',
};

export function normalizeDepartment(rawValue, requesterType = REQUESTER_TYPES.CUSTOMER) {
  const normalized = String(rawValue || '').trim().toUpperCase();
  if (!normalized) return 'OTHER';

  if (requesterType === REQUESTER_TYPES.AGENCY) {
    if (AGENCY_KEYS.has(normalized)) return normalized;
    return LEGACY_TO_AGENCY_DEPT[normalized] || 'OTHER';
  }

  if (CUSTOMER_KEYS.has(normalized)) return normalized;
  return LEGACY_TO_CUSTOMER_DEPT[normalized] || 'OTHER';
}

export function getDepartmentLabel(department, requesterType = null) {
  const key = String(department || '').trim().toUpperCase();
  if (requesterType === REQUESTER_TYPES.AGENCY) {
    const found = AGENCY_DEPARTMENTS.find((d) => d.key === key);
    if (found) return found.label;
  }
  const cFound = CUSTOMER_DEPARTMENTS.find((d) => d.key === key);
  if (cFound) return cFound.label;
  const aFound = AGENCY_DEPARTMENTS.find((d) => d.key === key);
  if (aFound) return aFound.label;
  return department || 'Digər';
}

export function isClosedTicketStatus(status) {
  const s = String(status || '').toUpperCase();
  return s === TICKET_STATUSES.CLOSED || s === TICKET_STATUSES.RESOLVED;
}

export function normalizeDisplayStatus(status, requesterType = REQUESTER_TYPES.CUSTOMER) {
  const s = String(status || '').toUpperCase();
  if (s === 'WAITING_CUSTOMER' || s === 'WAITING_VENDOR') return TICKET_STATUSES.ANSWERED;
  if (s === 'RESOLVED') return TICKET_STATUSES.CLOSED;
  if (s === 'IN_PROGRESS') return TICKET_STATUSES.IN_PROGRESS;
  if (s === 'ANSWERED') return TICKET_STATUSES.ANSWERED;
  if (s === 'CUSTOMER_REPLY' || s === 'AGENCY_REPLY') return s;
  if (s === 'CLOSED') return TICKET_STATUSES.CLOSED;
  if (s === 'ESCALATED_TO_ADMIN') return TICKET_STATUSES.IN_PROGRESS;
  return requesterType ? TICKET_STATUSES.OPEN : s || TICKET_STATUSES.OPEN;
}

export function deriveTurnOwner(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'CLOSED' || s === 'RESOLVED') return TURN_OWNERS.NONE;
  if (s === 'ANSWERED' || s === 'WAITING_CUSTOMER' || s === 'WAITING_VENDOR') {
    return TURN_OWNERS.REQUESTER;
  }
  return TURN_OWNERS.SUPPORT;
}

export const SUPPORT_SLA_DEFAULTS = {
  WARN_AFTER_DAYS: 5,
  CLOSE_AFTER_WARN_DAYS: 2,
  FIRST_RESPONSE_HOURS: {
    URGENT: 2,
    HIGH: 8,
    MEDIUM: 24,
    LOW: 48,
  },
  AUTO_URGENT_BEFORE_DEPARTURE_HOURS: 24,
};

export const getDefaultDepartmentsConfig = () => ({
  customer: CUSTOMER_DEPARTMENTS.map((d) => ({ ...d, active: true })),
  agency: AGENCY_DEPARTMENTS.map((d) => ({ ...d, active: true })),
});
