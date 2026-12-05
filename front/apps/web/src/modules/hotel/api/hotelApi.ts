import { axiosClient } from '../../../shared/api/axiosClient';
import { API_ENDPOINTS } from '../../../shared/api/apiEndpoints';
import {
  Hotel,
  HotelSearchParams,
  HotelListResponse,
  RoomAvailabilityMatrixResponse,
  TourHotelCrossSellItem,
  CreateHotelBookingPayload,
  HotelBooking
} from '@toursales/types';

export const hotelApi = {
  searchHotels: async (params?: HotelSearchParams & Record<string, any>): Promise<HotelListResponse> => {
    const res = await axiosClient.get<any>(
      API_ENDPOINTS.HOTELS.SEARCH,
      { params }
    );
    const rawData = res.data?.data;
    if (rawData && Array.isArray(rawData.hotels)) {
      return rawData;
    }
    if (Array.isArray(rawData)) {
      return {
        hotels: rawData,
        pagination: res.data?.meta || { total: rawData.length, page: 1, limit: 20, totalPages: 1 }
      };
    }
    if (Array.isArray(res.data?.hotels)) {
      return {
        hotels: res.data.hotels,
        pagination: res.data?.meta || { total: res.data.hotels.length, page: 1, limit: 20, totalPages: 1 }
      };
    }
    return { hotels: [], pagination: { total: 0, page: 1, limit: 20, totalPages: 1 } };
  },

  getHotelDetails: async (
    id: string,
    params?: { checkIn?: string; checkOut?: string; checkInDate?: string; checkOutDate?: string }
  ): Promise<Hotel> => {
    const normalizedParams: Record<string, string> = {};
    const checkIn = params?.checkIn || params?.checkInDate;
    const checkOut = params?.checkOut || params?.checkOutDate;
    if (checkIn) normalizedParams.checkIn = checkIn;
    if (checkOut) normalizedParams.checkOut = checkOut;

    const res = await axiosClient.get<{ success: boolean; data: Hotel }>(
      API_ENDPOINTS.HOTELS.DETAIL(id),
      { params: normalizedParams }
    );
    return res.data?.data;
  },

  getRoomCalendar: async (
    hotelId: string,
    roomId: string,
    params?: { startDate?: string; endDate?: string }
  ): Promise<RoomAvailabilityMatrixResponse> => {
    const res = await axiosClient.get<{ success: boolean; data: RoomAvailabilityMatrixResponse }>(
      API_ENDPOINTS.HOTELS.ROOM_CALENDAR(hotelId, roomId),
      { params }
    );
    return res.data?.data;
  },

  getTourRecommendedHotels: async (tourId: string): Promise<TourHotelCrossSellItem[]> => {
    const res = await axiosClient.get<{ success: boolean; data: TourHotelCrossSellItem[] }>(
      API_ENDPOINTS.HOTELS.RECOMMENDED(tourId)
    );
    return res.data?.data || [];
  },

  createHotelBooking: async (payload: CreateHotelBookingPayload): Promise<HotelBooking> => {
    const res = await axiosClient.post<{ success: boolean; data: HotelBooking }>(
      API_ENDPOINTS.HOTELS.BOOK,
      payload
    );
    return res.data?.data;
  },

  getMyHotelBookings: async (): Promise<HotelBooking[]> => {
    const res = await axiosClient.get<{ success: boolean; data: HotelBooking[] }>(
      API_ENDPOINTS.HOTELS.MY_BOOKINGS
    );
    return res.data?.data || [];
  },

  getHotelBookingDetails: async (id: string): Promise<HotelBooking> => {
    const res = await axiosClient.get<{ success: boolean; data: HotelBooking }>(
      API_ENDPOINTS.HOTELS.BOOKING_DETAIL(id)
    );
    return res.data?.data;
  },

  payHotelBalance: async (
    id: string,
    payload: {
      balanceToken?: string;
      token?: string;
      provider?: string;
      paymentMethod?: string;
      installmentMonths?: number;
    }
  ): Promise<HotelBooking> => {
    const res = await axiosClient.post<{ success: boolean; data: HotelBooking }>(
      API_ENDPOINTS.HOTELS.PAY_BALANCE(id),
      {
        token: payload.token || payload.balanceToken,
        paymentMethod: payload.paymentMethod || payload.provider,
        installmentMonths: payload.installmentMonths,
      }
    );
    return res.data?.data;
  },

  cancelHotelBooking: async (
    id: string,
    reason?: string
  ): Promise<{ success: boolean; message: string }> => {
    const res = await axiosClient.post<{ success: boolean; message: string }>(
      API_ENDPOINTS.HOTELS.CANCEL(id),
      { reason }
    );
    return res.data;
  },
};
