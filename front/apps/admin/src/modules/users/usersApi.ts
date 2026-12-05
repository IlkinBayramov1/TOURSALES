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

  anonymizeUser: async (id: string): Promise<void> => {
    await adminAxiosClient.post(ADMIN_ENDPOINTS.USERS.ANONYMIZE(id));
  },
};
