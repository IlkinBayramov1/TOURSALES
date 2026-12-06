import { axiosClient } from '../../../shared/api/axiosClient';
import { ApiResponse, User, Booking, Tour } from '@toursales/types';

export interface UpdateProfilePayload {
  name?: string;
  phone?: string;
  avatarUrl?: string;
}

export interface ChangePasswordPayload {
  oldPassword: string;
  newPassword: string;
}

export interface LoyaltyData {
  points: number;
  tier: 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM';
  tierDiscount: number;
  history: Array<{
    id: string;
    description: string;
    points: number;
    type: 'EARNED' | 'REDEEMED';
    createdAt: string;
  }>;
}

export const accountApi = {
  getProfile: async (): Promise<ApiResponse<User>> => {
    const res = await axiosClient.get('/users/profile');
    return res.data;
  },

  updateProfile: async (data: UpdateProfilePayload): Promise<ApiResponse<User>> => {
    const res = await axiosClient.put('/users/profile', data);
    return res.data;
  },

  changePassword: async (data: ChangePasswordPayload): Promise<ApiResponse<void>> => {
    const res = await axiosClient.put('/users/change-password', data);
    return res.data;
  },

  getMyBookings: async (params?: { page?: number; limit?: number; status?: string }): Promise<ApiResponse<Booking[]>> => {
    const res = await axiosClient.get('/bookings/my-bookings', { params });
    return res.data;
  },

  cancelBooking: async (bookingId: string, reason?: string): Promise<ApiResponse<Booking>> => {
    const res = await axiosClient.post(`/bookings/${bookingId}/cancel`, { reason });
    return res.data;
  },

  getFavorites: async (): Promise<ApiResponse<Tour[]>> => {
    const res = await axiosClient.get('/users/favorites');
    return res.data;
  },

  toggleFavorite: async (tourId: string): Promise<ApiResponse<{ isFavorite: boolean }>> => {
    const res = await axiosClient.post(`/users/favorites/${tourId}`);
    return res.data;
  },

  getLoyaltyInfo: async (): Promise<ApiResponse<LoyaltyData>> => {
    const res = await axiosClient.get('/users/loyalty');
    return res.data;
  },

  syncFavorites: async (tourIds: string[]): Promise<ApiResponse<Tour[]>> => {
    const res = await axiosClient.post('/users/favorites/sync', { tourIds });
    return res.data;
  },

  setup2FA: async (): Promise<
    ApiResponse<{
      secret: string;
      qrCode?: string;
      qrCodeUrl?: string;
      otpauth?: string;
      otpauthUrl?: string;
    }>
  > => {
    const res = await axiosClient.get('/auth/2fa/setup');
    return res.data;
  },

  enable2FA: async (code: string): Promise<ApiResponse<{ enabled: boolean }>> => {
    const res = await axiosClient.post('/auth/2fa/enable', { code });
    return res.data;
  },

  disable2FA: async (password: string): Promise<ApiResponse<{ enabled: boolean }>> => {
    const res = await axiosClient.post('/auth/2fa/disable', { password });
    return res.data;
  },
};
