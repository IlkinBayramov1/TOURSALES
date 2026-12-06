import { adminAxiosClient } from '../../shared/api/adminAxiosClient';
import { ADMIN_ENDPOINTS } from '../../shared/api/adminEndpoints';

export interface AdminTourItem {
  id: string;
  title: string;
  destination?: string;
  city?: string;
  category?: string;
  price: number;
  currency?: string;
  status: string;
  startDate?: string;
  company?: { id: string; name: string };
  companyName?: string;
  createdAt?: string;
}

export interface AdminBookingItem {
  id: string;
  bookingCode?: string;
  bookingNumber?: string;
  status: string;
  totalPrice: number;
  paidAmount: number;
  remainingAmount: number;
  paymentStatus: string;
  paymentType: string;
  busSeatNumber: string | null;
  seats: number;
  passengerName?: string;
  passengerSurname?: string;
  contactEmail?: string;
  contactNumber?: string;
  currency?: string;
  guestsCount?: number;
  passengerCount?: number;
  createdAt: string;
  user?: { id: string; name?: string; email?: string };
  tour?: { id: string; title?: string };
  company?: { id: string; name?: string };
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
      currency: t.currency || 'AZN',
    }));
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
    return list.map((b: any) => ({
      ...b,
      totalPrice: Number(b.totalAmount ?? b.totalPrice ?? b.amount ?? 0),
      paidAmount: Number(b.paidAmount ?? 0),
      remainingAmount: Number(b.remainingAmount ?? 0),
      paymentStatus: b.paymentStatus || 'PENDING',
      paymentType: b.paymentType || 'FULL',
      busSeatNumber: b.busSeatNumber || null,
      seats: Number(b.seats ?? b.guestsCount ?? 1),
      passengerName: b.passengerName,
      passengerSurname: b.passengerSurname,
      contactEmail: b.contactEmail,
      contactNumber: b.contactNumber,
      currency: b.currency || 'AZN',
    }));
  },
};
