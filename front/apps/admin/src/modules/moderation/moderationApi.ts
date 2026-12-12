import { adminAxiosClient } from '../../shared/api/adminAxiosClient';
import { ADMIN_ENDPOINTS } from '../../shared/api/adminEndpoints';

export interface AdminPassengerItem {
  seatNumber: number;
  fullName: string;
  phone?: string;
  finCode?: string;
  isCheckedIn?: boolean;
}

export interface AdminBookingTransaction {
  id: string;
  type: string;
  amount: number;
  commission?: number | null;
  netAmount?: number | null;
  status: string;
  description?: string | null;
  createdAt: string;
}

export interface AdminTourItem {
  id: string;
  title: string;
  type?: 'DOMESTIC' | 'FOREIGN' | string;
  destination?: string;
  destinationCountry?: string;
  region?: string;
  regions?: string[];
  city?: string;
  category?: string;
  price: number;
  dynamicPrice?: number;
  currency?: string;
  status: string;
  startDate?: string;
  endDate?: string | null;
  durationDays?: number;
  images?: string[];
  description?: string;
  meetingPoint?: string;
  meetingPointAddress?: string;
  hotelName?: string;
  hotelCategory?: string;
  flightIncluded?: boolean;
  passportVisaRequired?: boolean;
  transportType?: string;
  busType?: string;
  busCapacity?: number;
  capacity?: number;
  maxParticipants?: number;
  vendorHoldCount?: number;
  soldSeats?: number;
  availableSeats?: number;
  inclusions?: string[];
  exclusions?: string[];
  itinerary?: Array<Record<string, any> | string>;
  driverName?: string | null;
  driverPhone?: string | null;
  busPlateNumber?: string | null;
  departureNotes?: string | null;
  allowInstallments?: boolean;
  maxInstallmentMonths?: number;
  allowDeposit?: boolean;
  depositPercentage?: number;
  depositDueDaysBefore?: number;
  guide?: {
    id: string;
    name?: string;
    email?: string;
    phoneNumber?: string;
    agencyRole?: string;
  } | null;
  company?: {
    id: string;
    name: string;
    legalName?: string;
    logoUrl?: string | null;
    rating?: number;
    phoneNumber?: string;
    email?: string;
    city?: string;
    voen?: string;
    isVerified?: boolean;
  };
  companyName?: string;
  createdAt?: string;
}

export interface AdminBookingItem {
  id: string;
  bookingCode?: string;
  bookingNumber?: string;
  status: string;
  totalPrice: number;
  totalAmount?: number;
  paidAmount: number;
  remainingAmount: number;
  paymentStatus: string;
  paymentType: string;
  busSeatNumber: string | null;
  seats: number;
  passengerName?: string;
  passengerSurname?: string;
  passengerPassport?: string;
  contactEmail?: string;
  contactNumber?: string;
  bookingChannel?: string;
  qrToken?: string | null;
  isCheckedIn?: boolean;
  checkedInAt?: string | null;
  depositDueDate?: string | null;
  depositPaidAt?: string | null;
  balancePaidAt?: string | null;
  installmentMonths?: number;
  installmentCardType?: string | null;
  currency?: string;
  guestsCount?: number;
  passengerCount?: number;
  passengers?: AdminPassengerItem[];
  documents?: string[];
  transactions?: AdminBookingTransaction[];
  createdAt: string;
  bookingDate?: string;
  user?: { id: string; name?: string; email?: string; phoneNumber?: string } | null;
  tour?: {
    id: string;
    title?: string;
    type?: string;
    startDate?: string;
    endDate?: string | null;
    meetingPointAddress?: string;
    busPlateNumber?: string;
    driverName?: string;
    driverPhone?: string;
    departureNotes?: string;
    guide?: { id: string; name?: string; email?: string; phoneNumber?: string } | null;
  } | null;
  company?: {
    id: string;
    name?: string;
    legalName?: string;
    logoUrl?: string | null;
    phoneNumber?: string;
    email?: string;
    voen?: string;
  } | null;
}

export interface AdminTourManifestRow {
  seatNumber: number;
  fullName: string;
  phone?: string;
  finCode?: string;
  isCheckedIn?: boolean;
  bookingId?: string | null;
  bookingStatus?: string;
  paymentStatus?: string | null;
  userId?: string | null;
  isVendorHold?: boolean;
  holdReason?: string;
}

export interface AdminSeatCell {
  seatNumber: number;
  row: number;
  column: number;
  status: 'AVAILABLE' | 'BOOKED' | 'LOCKED';
  isVendorHold?: boolean;
  holdReason?: string | null;
  occupant?: {
    bookingId: string;
    bookingStatus: string;
    paymentStatus: string;
    fullName: string;
    phone?: string;
    finCode?: string;
    isCheckedIn?: boolean;
  };
}

export interface AdminTourDetailResponse {
  tour: AdminTourItem;
  bookings: AdminBookingItem[];
  manifest: AdminTourManifestRow[];
  seatMatrix: {
    tourId: string;
    busCapacity: number;
    totalSeats: number;
    sellableCapacity: number;
    vendorHoldCount: number;
    availableSeats: number;
    busType: string;
    seats: AdminSeatCell[];
  } | null;
  stats: {
    totalBookingsCount: number;
    confirmedCount: number;
    partialCount: number;
    pendingCount: number;
    cancelledCount: number;
    totalRevenue: number;
    paidTotal: number;
    remainingTotal: number;
    checkedInPassengers: number;
    totalConfirmedPassengers: number;
  };
}

function normalizeBooking(b: any): AdminBookingItem {
  return {
    ...b,
    bookingCode: b.bookingCode || b.bookingNumber || b.id,
    bookingNumber: b.bookingNumber || b.id,
    totalPrice: Number(b.totalAmount ?? b.totalPrice ?? b.amount ?? 0),
    paidAmount: Number(b.paidAmount ?? 0),
    remainingAmount: Number(b.remainingAmount ?? 0),
    paymentStatus: b.paymentStatus || 'PENDING',
    paymentType: b.paymentType || 'FULL',
    busSeatNumber: b.busSeatNumber || null,
    seats: Number(b.seats ?? b.guestsCount ?? 1),
    passengerName: b.passengerName,
    passengerSurname: b.passengerSurname,
    passengerPassport: b.passengerPassport,
    contactEmail: b.contactEmail,
    contactNumber: b.contactNumber,
    passengers: Array.isArray(b.passengers) ? b.passengers : [],
    documents: Array.isArray(b.documents) ? b.documents : [],
    transactions: Array.isArray(b.transactions) ? b.transactions : [],
    currency: b.currency || 'AZN',
    createdAt: b.createdAt || b.bookingDate,
  };
}

export const moderationApi = {
  getTours: async (): Promise<AdminTourItem[]> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.TOURS.LIST, {
      params: { limit: 100, includeInactive: true },
    });
    const raw = res.data?.data ?? res.data;
    const list = Array.isArray(raw)
      ? raw
      : Array.isArray(raw?.tours)
      ? raw.tours
      : Array.isArray(raw?.items)
      ? raw.items
      : [];
    return list.map((t: any) => ({
      ...t,
      price: Number(t.price ?? t.basePrice ?? 0),
      dynamicPrice: t.dynamicPrice !== undefined ? Number(t.dynamicPrice) : undefined,
      currency: t.currency || 'AZN',
    }));
  },

  getTourDetail: async (id: string): Promise<AdminTourDetailResponse> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.TOURS.DETAIL(id));
    const data = res.data?.data ?? res.data;
    return {
      ...data,
      tour: {
        ...data.tour,
        price: Number(data.tour?.price ?? data.tour?.basePrice ?? 0),
        currency: data.tour?.currency || 'AZN',
      },
      bookings: Array.isArray(data.bookings) ? data.bookings.map(normalizeBooking) : [],
      manifest: Array.isArray(data.manifest) ? data.manifest : [],
    };
  },

  updateTourStatus: async (id: string, status: 'Active' | 'Inactive'): Promise<AdminTourItem> => {
    const res = await adminAxiosClient.patch(ADMIN_ENDPOINTS.TOURS.UPDATE_STATUS(id), { status });
    return res.data?.data ?? res.data;
  },

  getBookings: async (): Promise<AdminBookingItem[]> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.BOOKINGS.LIST, {
      params: { limit: 100 },
    });
    const raw = res.data?.data ?? res.data;
    const list = Array.isArray(raw)
      ? raw
      : Array.isArray(raw?.bookings)
      ? raw.bookings
      : Array.isArray(raw?.items)
      ? raw.items
      : [];
    return list.map(normalizeBooking);
  },

  getBookingDetail: async (id: string): Promise<AdminBookingItem> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.BOOKINGS.DETAIL(id));
    return normalizeBooking(res.data?.data ?? res.data);
  },
};
