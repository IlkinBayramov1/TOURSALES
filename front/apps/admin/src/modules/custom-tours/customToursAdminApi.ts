import { adminAxiosClient } from '../../shared/api/adminAxiosClient';
import { ADMIN_ENDPOINTS } from '../../shared/api/adminEndpoints';

export type CustomTourStatus =
  | 'OPEN_FOR_BIDS'
  | 'BIDS_REVIEW'
  | 'ACCEPTED'
  | 'PAID_CONFIRMED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'EXPIRED'
  | string;

export interface CustomTourBidItem {
  id: string;
  bidNumber: string;
  requestId: string;
  companyId: string;
  company?: {
    id: string;
    name: string;
    logoUrl?: string | null;
    email?: string | null;
    phoneNumber?: string | null;
  };
  offeredPrice: number | string;
  pricePerPerson?: number | string;
  itineraryProgram?: string | Array<Record<string, unknown>>;
  includedServices?: string | string[] | null;
  excludedServices?: string | string[] | null;
  vehicleDetails?: string | null;
  hotelDetails?: string | null;
  status: string;
  validUntil?: string;
  vendorNotes?: string | null;
  createdAt: string;
}

export interface CustomTourBookingItem {
  id: string;
  bookingNumber: string;
  status: string;
  paymentStatus?: string;
  totalAmount?: number | string;
  paidAmount?: number | string;
  balanceAmount?: number | string;
  company?: { id: string; name: string };
  createdAt?: string;
}

export interface CustomTourConversationRef {
  id: string;
  contextType: string;
  contextCustomTourRequestId?: string | null;
  contextCustomTourBidId?: string | null;
  status: string;
  lastMessageText?: string | null;
  lastMessageAt?: string;
  user?: { id: string; name?: string; email?: string; phoneNumber?: string };
  company?: { id: string; name?: string; logoUrl?: string | null };
  _count?: { messages?: number };
}

export interface CustomTourRequestItem {
  id: string;
  requestNumber: string;
  userId: string;
  user?: {
    id: string;
    name?: string;
    email?: string;
    phoneNumber?: string;
  };
  type: string;
  title: string;
  destinations: string | string[];
  startDate: string;
  endDate: string;
  durationDays: number;
  adultsCount: number;
  childrenCount: number;
  totalPassengers: number;
  vehicleType?: string;
  hotelPreference?: string;
  mealPreference?: string;
  guideRequired?: boolean;
  guideLanguage?: string | null;
  attractions?: string | string[] | null;
  budgetMin?: number | string | null;
  budgetMax?: number | string | null;
  currency?: string;
  specialNotes?: string | null;
  status: CustomTourStatus;
  acceptedBidId?: string | null;
  bidsCount?: number;
  expiresAt?: string;
  createdAt: string;
  updatedAt?: string;
  bids?: CustomTourBidItem[];
  booking?: CustomTourBookingItem | null;
  conversations?: CustomTourConversationRef[];
  _count?: { bids?: number };
}

export interface GetCustomToursParams {
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export const customToursAdminApi = {
  getCustomTours: async (params?: GetCustomToursParams): Promise<CustomTourRequestItem[]> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.CUSTOM_TOURS.LIST, {
      params: {
        limit: 100,
        ...params,
      },
    });
    const raw = res.data?.data ?? res.data;
    if (Array.isArray(raw)) return raw;
    if (Array.isArray(raw?.items)) return raw.items;
    if (Array.isArray(raw?.requests)) return raw.requests;
    if (Array.isArray(raw?.customTours)) return raw.customTours;
    return [];
  },

  getCustomTourById: async (id: string): Promise<CustomTourRequestItem> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.CUSTOM_TOURS.DETAIL(id));
    const raw = res.data?.data ?? res.data;
    return raw?.request ?? raw;
  },

  updateCustomTourStatus: async (
    id: string,
    status: string,
    reason?: string
  ): Promise<CustomTourRequestItem> => {
    const res = await adminAxiosClient.patch(ADMIN_ENDPOINTS.CUSTOM_TOURS.UPDATE_STATUS(id), {
      status,
      ...(reason?.trim() ? { reason: reason.trim() } : {}),
    });
    return res.data?.data ?? res.data;
  },
};
