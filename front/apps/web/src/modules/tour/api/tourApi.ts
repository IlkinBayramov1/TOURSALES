import { axiosClient } from '../../../shared/api/axiosClient';
import { API_ENDPOINTS } from '../../../shared/api/apiEndpoints';
import { Tour, TourFilterParams, PaginatedResponse, SeatMatrix, PriceCalculationResult, TourReview, TourReviewsResponse } from '@toursales/types';

export const tourApi = {
  getTours: async (params?: TourFilterParams) => {
    const res = await axiosClient.get<PaginatedResponse<Tour>>(API_ENDPOINTS.TOURS.LIST, { params });
    return res.data;
  },

  getFeaturedTours: async () => {
    const res = await axiosClient.get<PaginatedResponse<Tour>>(API_ENDPOINTS.TOURS.LIST, { params: { limit: 6 } });
    return res.data;
  },

  getTrendingDestinations: async () => {
    const res = await axiosClient.get<{ success: boolean; data: any[] }>(API_ENDPOINTS.TOURS.TRENDING_DESTINATIONS);
    return res.data?.data || [];
  },

  getTourById: async (id: string) => {
    const res = await axiosClient.get<{ success: boolean; data: Tour }>(API_ENDPOINTS.TOURS.DETAIL(id));
    return res.data?.data;
  },

  getTourReviews: async (id: string) => {
    const res = await axiosClient.get<{ success: boolean; data: TourReviewsResponse }>(
      API_ENDPOINTS.TOURS.REVIEWS(id)
    );
    return res.data?.data;
  },

  getReviewEligibility: async (id: string): Promise<{
    canReview: boolean;
    reason: string | null;
    requiresAuth?: boolean;
    hasBooking: boolean;
    alreadyReviewed: boolean;
    tourStarted: boolean;
  }> => {
    const res = await axiosClient.get<{
      status?: string;
      data: {
        canReview: boolean;
        reason: string | null;
        requiresAuth?: boolean;
        hasBooking: boolean;
        alreadyReviewed: boolean;
        tourStarted: boolean;
      };
    }>(API_ENDPOINTS.TOURS.REVIEW_ELIGIBILITY(id));
    return res.data?.data;
  },

  getSeats: async (id: string) => {
    const res = await axiosClient.get<{ success: boolean; data: SeatMatrix }>(API_ENDPOINTS.TOURS.SEATS(id));
    return res.data?.data;
  },

  lockSeat: async (id: string, seatNumbers: number[]) => {
    const res = await axiosClient.post(API_ENDPOINTS.TOURS.LOCK_SEAT(id), { seatNumbers });
    return res.data;
  },

  releaseSeat: async (id: string, seatNumbers: number[]) => {
    const res = await axiosClient.post(API_ENDPOINTS.TOURS.RELEASE_SEAT(id), { seatNumbers });
    return res.data;
  },

  extendSeatLock: async (id: string, seatNumbers: number[], extensionSeconds: number = 600) => {
    const res = await axiosClient.post(API_ENDPOINTS.TOURS.EXTEND_SEAT(id), { seatNumbers, extensionSeconds });
    return res.data;
  },

  joinWaitingList: async (id: string) => {
    const res = await axiosClient.post<{ success: boolean; data: any; msg?: string }>(
      API_ENDPOINTS.TOURS.WAITING_LIST(id)
    );
    return res.data;
  },

  leaveWaitingList: async (id: string) => {
    const res = await axiosClient.delete<{ success: boolean; data: any; msg?: string }>(
      API_ENDPOINTS.TOURS.WAITING_LIST(id)
    );
    return res.data;
  },

  calculatePrice: async (
    id: string,
    payload: { seatsCount: number; promoCode?: string; packageId?: string }
  ) => {
    const res = await axiosClient.post<{ success: boolean; data: PriceCalculationResult }>(
      API_ENDPOINTS.TOURS.CALCULATE_PRICE(id),
      payload
    );
    return res.data?.data;
  },

  addReview: async (id: string, payload: { rating: number; comment: string }) => {
    const res = await axiosClient.post<{ success: boolean; data: TourReview }>(
      API_ENDPOINTS.TOURS.REVIEWS(id),
      payload
    );
    return res.data?.data;
  },
};
