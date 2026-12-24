export type BookingStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PARTIALLY_PAID'
  | 'CANCELLED'
  | 'REFUNDED'
  | 'CHECKED_IN'
  | 'COMPLETED';

export type PaymentMethod =
  | 'BIRBANK'
  | 'TAMKART'
  | 'BOLKART'
  | 'ALBALI'
  | 'KAPITAL_BANK'
  | 'STRIPE'
  | 'EMANAT'
  | 'MILLION'
  | 'CASH_DESK';

export type PaymentStatus = 
  | 'PENDING' 
  | 'PAID' 
  | 'PARTIALLY_PAID' 
  | 'OVERDUE' 
  | 'FAILED' 
  | 'REFUNDED';

export type PaymentType = 'FULL' | 'DEPOSIT' | 'INSTALLMENT' | 'BALANCE';

export type InstallmentCardType = 
  | 'BIRKART' 
  | 'TAMKART' 
  | 'BOLKART' 
  | 'ALBALI' 
  | 'STANDARD';

export interface InstallmentOptionItem {
  months: number;
  label: string;
  monthlyPayment: number;
  totalPayment: number;
  formattedMonthly: string;
  isZeroInterest: boolean;
}

export interface BinDetectionResult {
  bin: string;
  bankCode: 'KAPITAL' | 'ABB' | 'BANK_OF_BAKU' | 'UNIBANK' | 'RABITABANK' | 'PASHA_BANK' | 'OTHER';
  bankName: string;
  cardName: string;
  cardBrand: 'VISA' | 'MASTERCARD' | 'AMEX' | 'MIR';
  cardType: 'INSTALLMENT' | 'DEBIT';
  isInstallment: boolean;
  supportedMonths: number[];
  themeColor: string;
  badgeText: string;
  logo: string;
  isLocalCard: boolean;
  installments?: InstallmentOptionItem[];
}

export interface PassengerInfo {
  seatNumber: number;
  fullName: string;
  idNumber?: string; // Şəxsiyyət vəsiqəsi / FİN kod
  finCode?: string; // 7 simvollu FİN kod
  phone: string;
  passportNumber?: string; // Xarici pasport nömrəsi
  passportUrl?: string; // Xarici turlar üçün pasport sənədi/şəkli
  birthDate?: string; // Doğum tarixi (YYYY-MM-DD)
  gender?: 'MALE' | 'FEMALE';
  emergencyPhone?: string; // Təcili əlaqə nömrəsi
  notes?: string; // Xüsusi tələblər və ya qeydlər
  isCheckedIn?: boolean;
  checkedInAt?: string | null;
  checkedInBy?: string | null;
}

export interface BookingDocumentItem {
  fileId: string;
  fileName: string;
  downloadUrl: string;
}

export interface BookingTransactionItem {
  id: string;
  type: string;
  amount: number;
  commission?: number;
  netAmount?: number;
  status: string;
  description?: string | null;
  createdAt: string;
}

export interface BookingCancelPreview {
  canCancel: boolean;
  reason?: string | null;
  diffHours?: number;
  refundPercent: number;
  refundAmount: number;
  retainedAmount: number;
  paidAmount: number;
  policyRule?: string;
}

export interface Booking {
  id: string;
  bookingNumber: string;
  userId: string;
  user?: any;
  tourId: string;
  tour?: any;
  tourTitle?: string;
  tourType?: string;
  tourStartDate?: string;
  tourEndDate?: string;
  meetingPointAddress?: string | null;
  busPlateNumber?: string | null;
  busCapacity?: number | null;
  transportType?: string | null;
  driverName?: string | null;
  driverPhone?: string | null;
  guideId?: string | null;
  guideName?: string | null;
  guidePhone?: string | null;
  companyId: string;
  companyName?: string;
  totalAmount: number;
  totalPrice?: number;
  paidAmount?: number;
  remainingAmount?: number;
  hasRemainingDebt?: boolean;
  isNotTodayTour?: boolean;
  boardingWarnings?: string[];
  isFinancialMasked?: boolean;
  paymentType?: PaymentType;
  depositDueDate?: string | null;
  depositPaidAt?: string | null;
  balancePaidAt?: string | null;
  balanceToken?: string | null;
  balancePaymentUrl?: string | null;
  installmentMonths?: number;
  installmentCardType?: string | null;
  seats?: number;
  currency: string;
  status: BookingStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  bookingChannel?: string;
  passengers: PassengerInfo[];
  passengerName?: string;
  passengerSurname?: string;
  passengerPassport?: string | null;
  contactNumber?: string;
  contactEmail?: string;
  busSeatNumber?: string;
  qrToken?: string;
  documents?: string | BookingDocumentItem[] | null;
  documentItems?: BookingDocumentItem[];
  transactions?: BookingTransactionItem[];
  chatConversationId?: string | null;
  cancelPreview?: BookingCancelPreview | null;
  isCheckedIn?: boolean;
  checkedInAt?: string | null;
  checkedInBy?: string | null;
  promoCode?: string | null;
  discountAmount?: number;
  packageId?: string | null;
  packageName?: string | null;
  packageUnitPrice?: number | null;
  packageInclusions?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface BoardingActionResult {
  success: boolean;
  bookingId: string;
  tourId?: string;
  tourTitle?: string;
  seatNumber?: number | null;
  seatNumbers?: number[];
  isCheckedIn: boolean;
  alreadyCheckedIn?: boolean;
  alreadyPending?: boolean;
  idempotent?: boolean;
  checkedInAt?: string | null;
  checkedInBy?: string | null;
  message?: string;
  remainingAmount?: number;
  hasRemainingDebt?: boolean;
  isNotTodayTour?: boolean;
  tourStartDate?: string | null;
  warnings?: string[];
  passengers?: PassengerInfo[];
  isFinancialMasked?: boolean;
}

export interface SeatLockPayload {
  tourId: string;
  seatNumbers: number[];
}

export interface SeatLockResponse {
  locked: boolean;
  seatNumbers: number[];
  expiresAt: string;
  expiresInSeconds: number;
}

export interface PriceCalculationResult {
  basePrice: number;
  seatsCount: number;
  subtotal: number;
  earlyBirdDiscount: number;
  loyaltyDiscount: number;
  promoDiscount: number;
  totalPrice: number;
  currency: string;
  packageId?: string | null;
  packageName?: string | null;
  packagePrice?: number;
  packageInclusions?: string[];
}

export interface CreateBookingPayload {
  tourId: string;
  seatNumbers: number[];
  passengers: PassengerInfo[];
  packageId?: string;
  promoCode?: string;
  paymentMethod: PaymentMethod;
  paymentType?: PaymentType;
  installmentMonths?: number;
  installmentCardType?: string;
  passengerName?: string;
  passengerSurname?: string;
  contactNumber?: string;
  contactEmail?: string;
  paidAmount?: number;
  paymentStatus?: string;
}
