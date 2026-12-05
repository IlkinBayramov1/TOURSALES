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
      totalPrice: Number(b.totalPrice ?? b.amount ?? 0),
      currency: b.currency || 'AZN',
    }));
  },
};
