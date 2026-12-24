import { axiosClient } from '../../../shared/api/axiosClient';
import { API_ENDPOINTS } from '../../../shared/api/apiEndpoints';
import {
  Booking,
  CreateBookingPayload,
  SeatLockResponse,
  PriceCalculationResult,
  SeatMatrix,
} from '@toursales/types';

export const bookingApi = {
  getSeats: async (tourId: string) => {
    const res = await axiosClient.get<{ success: boolean; data: SeatMatrix }>(
      API_ENDPOINTS.TOURS.SEATS(tourId)
    );
    return res.data?.data;
  },

  lockSeat: async (tourId: string, seatNumbers: number[], durationSeconds: number = 600) => {
    const res = await axiosClient.post<{ success: boolean; data: SeatLockResponse }>(
      API_ENDPOINTS.TOURS.LOCK_SEAT(tourId),
      { seatNumbers, durationSeconds }
    );
    return res.data?.data;
  },

  releaseSeat: async (tourId: string, seatNumbers: number[]) => {
    const res = await axiosClient.post(
      API_ENDPOINTS.TOURS.RELEASE_SEAT(tourId),
      { seatNumbers }
    );
    return res.data;
  },

  extendSeatLock: async (tourId: string, seatNumbers: number[], extensionSeconds: number = 600) => {
    const res = await axiosClient.post(
      API_ENDPOINTS.TOURS.EXTEND_SEAT(tourId),
      { seatNumbers, extensionSeconds }
    );
    return res.data;
  },

  calculatePrice: async (
    tourId: string,
    payload: { seatsCount: number; promoCode?: string; packageId?: string }
  ) => {
    const res = await axiosClient.post<{ success: boolean; data: PriceCalculationResult }>(
      API_ENDPOINTS.TOURS.CALCULATE_PRICE(tourId),
      payload
    );
    return res.data?.data;
  },

  createBooking: async (payload: CreateBookingPayload) => {
    const res = await axiosClient.post<{ success: boolean; data: Booking }>(
      API_ENDPOINTS.BOOKINGS.CREATE,
      payload
    );
    return res.data?.data;
  },

  getBookingDetail: async (bookingId: string) => {
    const res = await axiosClient.get<{ success: boolean; data: Booking }>(
      API_ENDPOINTS.BOOKINGS.DETAIL(bookingId)
    );
    return res.data?.data;
  },

  getBookingById: async (bookingId: string) => {
    const res = await axiosClient.get<{ success: boolean; data: Booking }>(
      API_ENDPOINTS.BOOKINGS.DETAIL(bookingId)
    );
    return res.data;
  },

  getBookingVoucher: async (bookingId: string) => {
    const res = await axiosClient.get<{ success: boolean; data: { voucher: any; qrToken: string } }>(
      API_ENDPOINTS.VOUCHERS.DETAIL(bookingId)
    );
    return res.data?.data;
  },

  getVoucherDetail: async (bookingId: string) => {
    try {
      const res = await axiosClient.get<{
        status: string;
        data: {
          booking: Booking;
          company?: any;
          qrToken: string;
          pdfUrl: string;
        };
      }>(API_ENDPOINTS.VOUCHERS.DETAIL(bookingId));
      return res.data?.data;
    } catch {
      const res = await axiosClient.get<{ status: string; data: Booking }>(
        API_ENDPOINTS.BOOKINGS.DETAIL(bookingId)
      );
      const booking = res.data?.data || (res.data as any);
      return {
        booking,
        company: booking?.tour?.company,
        qrToken: booking?.bookingNumber || booking?.id,
        pdfUrl: API_ENDPOINTS.VOUCHERS.PDF(bookingId),
      };
    }
  },

  getPdfVoucherUrl: (bookingId: string) => {
    return `/api/v1/vouchers/${bookingId}/pdf`;
  },

  getProviders: async () => {
    const res = await axiosClient.get<{ status: string; data: string[] }>(
      API_ENDPOINTS.PAYMENTS.PROVIDERS
    );
    return res.data?.data || [];
  },

  detectBin: async (payload: { cardNumberOrBin: string; amount?: number; currency?: string }) => {
    const res = await axiosClient.post<{ status: string; data: any }>(
      API_ENDPOINTS.PAYMENTS.DETECT_BIN,
      payload
    );
    return res.data?.data;
  },

  getBalanceInfo: async (bookingId: string, token?: string) => {
    const res = await axiosClient.get<{ status: string; data: any }>(
      API_ENDPOINTS.PAYMENTS.BALANCE_INFO(bookingId),
      { params: { token } }
    );
    return res.data?.data;
  },

  payBalance: async (payload: {
    bookingId: string;
    provider?: string;
    token?: string;
    installmentMonths?: number;
    returnUrl?: string;
    cancelUrl?: string;
  }) => {
    const res = await axiosClient.post<{ status: string; data: any }>(
      API_ENDPOINTS.PAYMENTS.PAY_BALANCE,
      payload
    );
    return res.data?.data;
  },

  sendBalanceReminderWhatsApp: async (bookingId: string) => {
    const res = await axiosClient.post<{ status: string; msg: string; data: any }>(
      `/api/v1/bookings/notifications/whatsapp/balance-reminder/${bookingId}`
    );
    return res.data;
  },

  simulateSuccess: async (payload: { bookingId: string; paymentType?: string; amount?: number }) => {
    const res = await axiosClient.post<{ status: string; data: any }>(
      API_ENDPOINTS.PAYMENTS.SIMULATE_SUCCESS,
      payload
    );
    return res.data?.data;
  },

  initPayment: async (payload: {
    bookingId: string;
    amount?: number;
    currency?: string;
    provider?: string;
    paymentMethod?: string;
    paymentType?: string;
    installmentMonths?: number;
    returnUrl?: string;
    cancelUrl?: string;
  }) => {
    const provider = payload.provider || payload.paymentMethod || 'BIRBANK';
    const res = await axiosClient.post(API_ENDPOINTS.PAYMENTS.INIT, {
      ...payload,
      provider,
    });
    return res.data?.data || res.data;
  },
};
