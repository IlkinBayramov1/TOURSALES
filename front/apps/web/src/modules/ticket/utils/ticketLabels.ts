export interface TicketDepartmentOption {
  key: string;
  label: string;
  description: string;
}

export const CUSTOMER_DEPARTMENTS: TicketDepartmentOption[] = [
  {
    key: 'ORDER_TOUR',
    label: 'Sifariş və Tur',
    description: 'Tur proqramı, tarix, yer seçimi və sifariş detalları',
  },
  {
    key: 'CANCELLATION_REFUND',
    label: 'Ləğv və Geri Ödəniş',
    description: 'Bilet ləğvi və ödənilmiş məbləğin geri qaytarılması',
  },
  {
    key: 'PAYMENT_CARD',
    label: 'Ödəniş və Kart',
    description: 'Bank kartı, 3D Secure, depozit və qəbz məsələləri',
  },
  {
    key: 'AGENCY_COMPLAINT',
    label: 'Agentlikdən Şikayət',
    description: 'Xidmət keyfiyyəti, bələdçi və ya nəqliyyat şikayəti',
  },
  {
    key: 'CUSTOM_TOUR_TENDER',
    label: 'Fərdi Tur / Tender',
    description: 'Xüsusi sifariş və agentlik təklifləri ilə bağlı sual',
  },
  {
    key: 'ACCOUNT_TECHNICAL',
    label: 'Hesab və Texniki',
    description: 'Giriş, şifrə, profil və ya sistem texniki nasazlığı',
  },
  {
    key: 'OTHER',
    label: 'Digər',
    description: 'Yuxarıdakı şöbələrə aid olmayan digər müraciətlər',
  },
];

export const AGENCY_DEPARTMENTS: TicketDepartmentOption[] = [
  { key: 'FINANCE_PAYOUT', label: 'Maliyyə və Çıxarış', description: 'Balans, komissiya və çıxarış əməliyyatları' },
  { key: 'TOUR_APPROVAL', label: 'Tur Təsdiqi', description: 'Turların dərc olunması və moderasiya' },
  { key: 'SUBSCRIPTION_PLAN', label: 'Abunəlik və Plan', description: 'Tariflər, limitlər və paket yeniləməsi' },
  { key: 'ORDER_CUSTOMER_ISSUE', label: 'Sifariş və Müştəri Məsələsi', description: 'Müştəri sifarişləri və mübahisələr' },
  { key: 'TENDER_DESK', label: 'Tender Masası', description: 'Fərdi tur sorğuları və B2B təkliflər' },
  { key: 'ACCOUNT_TECHNICAL', label: 'Hesab və Texniki', description: 'Şirkət hesabı və texniki dəstək' },
  { key: 'OTHER', label: 'Digər', description: 'Digər ümumi sorğular' },
];

export const CUSTOMER_PRIORITIES = [
  { key: 'LOW', label: 'Aşağı', hint: 'Adi sorğu' },
  { key: 'MEDIUM', label: 'Orta', hint: 'Standart müddət' },
  { key: 'HIGH', label: 'Yüksək', hint: 'Təcili baxış' },
] as const;

export const getPriorityLabel = (priority?: string): string => {
  switch ((priority || 'MEDIUM').toUpperCase()) {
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

export const REFUND_STEPS = [
  { key: 'REQUESTED', label: 'Tələb göndərildi' },
  { key: 'UNDER_REVIEW', label: 'Araşdırılır' },
  { key: 'APPROVED', label: 'Təsdiqləndi' },
  { key: 'COMPLETED', label: 'Tamamlandı' },
] as const;

export const getRefundStageMeta = (stage?: string | null) => {
  const s = (stage || 'REQUESTED').toUpperCase();
  switch (s) {
    case 'REJECTED':
      return { key: 'REJECTED', label: 'İmtina edildi', stepIndex: 2, isRejected: true };
    case 'COMPLETED':
      return { key: 'COMPLETED', label: 'Tamamlandı', stepIndex: 3, isRejected: false };
    case 'PROCESSING':
      return { key: 'PROCESSING', label: 'Kartınıza köçürülür', stepIndex: 2, isRejected: false };
    case 'APPROVED':
      return { key: 'APPROVED', label: 'Təsdiqləndi', stepIndex: 2, isRejected: false };
    case 'UNDER_REVIEW':
      return { key: 'UNDER_REVIEW', label: 'Araşdırılır', stepIndex: 1, isRejected: false };
    case 'REQUESTED':
    default:
      return { key: 'REQUESTED', label: 'Tələb göndərildi', stepIndex: 0, isRejected: false };
  }
};

export const getTicketCategoryLabel = (categoryOrDept?: string): string => {
  switch ((categoryOrDept || '').toUpperCase()) {
    case 'ORDER_TOUR':
    case 'HOTEL_INQUIRY':
      return 'Sifariş və Tur';
    case 'CANCELLATION_REFUND':
    case 'REFUND_REQUEST':
    case 'DATE_OR_SEAT_CHANGE':
      return 'Ləğv və Geri Ödəniş';
    case 'PAYMENT_CARD':
    case 'PAYMENT_ISSUE':
      return 'Ödəniş və Kart';
    case 'AGENCY_COMPLAINT':
    case 'COMPLAINT':
      return 'Agentlikdən Şikayət';
    case 'CUSTOM_TOUR_TENDER':
      return 'Fərdi Tur / Tender';
    case 'ACCOUNT_TECHNICAL':
    case 'TECHNICAL_ISSUE':
      return 'Hesab və Texniki';
    case 'FINANCE_PAYOUT':
    case 'FINANCIAL_DISPUTE':
      return 'Maliyyə və Çıxarış';
    case 'TOUR_APPROVAL':
      return 'Tur Təsdiqi';
    case 'SUBSCRIPTION_PLAN':
      return 'Abunəlik və Plan';
    case 'ORDER_CUSTOMER_ISSUE':
      return 'Sifariş və Müştəri Məsələsi';
    case 'TENDER_DESK':
      return 'Tender Masası';
    case 'OTHER':
    case 'GENERAL_SUPPORT':
      return 'Digər';
    default:
      return categoryOrDept ? categoryOrDept.replace(/_/g, ' ') : 'Digər';
  }
};

export interface TicketStatusMeta {
  code: string;
  label: string;
  badgeClass: string;
  turnLabel: string;
  turnOwner: 'SUPPORT' | 'REQUESTER' | 'NONE';
  isClosed: boolean;
}

export const getTicketStatusInfo = (
  status?: string,
  requesterType: string = 'CUSTOMER'
): TicketStatusMeta => {
  const s = (status || 'OPEN').toUpperCase();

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
      return {
        code: 'IN_PROGRESS',
        label: 'Araşdırılır',
        badgeClass: 'waiting',
        turnLabel: 'Support',
        turnOwner: 'SUPPORT',
        isClosed: false,
      };
    case 'ESCALATED_TO_ADMIN':
      return {
        code: 'ESCALATED_TO_ADMIN',
        label: 'Araşdırılır (Arbitraj)',
        badgeClass: 'escalated',
        turnLabel: 'Support',
        turnOwner: 'SUPPORT',
        isClosed: false,
      };
    case 'ANSWERED':
    case 'WAITING_CUSTOMER':
    case 'WAITING_VENDOR':
      return {
        code: 'ANSWERED',
        label: 'Cavablandırıldı',
        badgeClass: 'answered',
        turnLabel: requesterType === 'AGENCY' ? 'Agentlik (Bileti açan)' : 'Siz (Bileti açan)',
        turnOwner: 'REQUESTER',
        isClosed: false,
      };
    case 'CUSTOMER_REPLY':
      return {
        code: 'CUSTOMER_REPLY',
        label: 'Müştəri cavabı',
        badgeClass: 'reply',
        turnLabel: 'Support',
        turnOwner: 'SUPPORT',
        isClosed: false,
      };
    case 'AGENCY_REPLY':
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
