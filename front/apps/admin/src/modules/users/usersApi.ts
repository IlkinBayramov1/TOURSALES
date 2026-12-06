import { adminAxiosClient } from '../../shared/api/adminAxiosClient';
import { ADMIN_ENDPOINTS } from '../../shared/api/adminEndpoints';

export interface AdminUserItem {
  id: string;
  name: string;
  email: string;
  phoneNumber?: string;
  phone?: string;
  role: string;
  status?: string;
  loyaltyPoints?: number;
  loyaltyTier?: string;
  bookingsCount?: number;
  totalSpent?: number;
  createdAt: string;
  deletedAt?: string | null;
}

export interface AdminUserDetail extends AdminUserItem {
  bookingCount: number;
  debtAmount: number;
  debtStatus: string;
  bookingHistory: any[];
  customTourRequests: any[];
  hotelBookings: any[];
  supportTickets: any[];
  loyaltyHistory: any[];
  conversations: any[];
}

export const usersApi = {
  getUsers: async (params?: { role?: string; status?: string; search?: string }): Promise<AdminUserItem[]> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.USERS.LIST, { params });
    const raw = res.data?.data ?? res.data;
    const list = Array.isArray(raw)
      ? raw
      : Array.isArray(raw?.users)
      ? raw.users
      : Array.isArray(raw?.customers)
      ? raw.customers
      : Array.isArray(raw?.items)
      ? raw.items
      : [];
    return list.map((u: any) => ({
      ...u,
      bookingsCount: Number(u.bookingsCount ?? u._count?.bookings ?? 0),
      totalSpent: Number(u.totalSpent ?? 0),
    }));
  },

  getUserById: async (id: string): Promise<AdminUserDetail> => {
    const endpoint =
      (ADMIN_ENDPOINTS.USERS as { DETAIL?: (userId: string) => string }).DETAIL?.(id) ?? `/users/${id}`;
    const res = await adminAxiosClient.get(endpoint);
    const raw = res.data?.data ?? res.data;
    return {
      ...raw,
      bookingCount: Number(raw?.bookingCount ?? raw?.bookingHistory?.length ?? 0),
      totalSpent: Number(raw?.totalSpent ?? 0),
      debtAmount: Number(raw?.debtAmount ?? 0),
      debtStatus: raw?.debtStatus || 'Borcu yoxdur',
      bookingHistory: Array.isArray(raw?.bookingHistory) ? raw.bookingHistory : [],
      customTourRequests: Array.isArray(raw?.customTourRequests) ? raw.customTourRequests : [],
      hotelBookings: Array.isArray(raw?.hotelBookings) ? raw.hotelBookings : [],
      supportTickets: Array.isArray(raw?.supportTickets) ? raw.supportTickets : [],
      loyaltyHistory: Array.isArray(raw?.loyaltyHistory) ? raw.loyaltyHistory : [],
      conversations: Array.isArray(raw?.conversations) ? raw.conversations : [],
    };
  },

  anonymizeUser: async (id: string): Promise<void> => {
    await adminAxiosClient.post(ADMIN_ENDPOINTS.USERS.ANONYMIZE(id));
  },
};
