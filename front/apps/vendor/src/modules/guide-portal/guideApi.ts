import { vendorAxiosClient } from '../../shared/api/vendorAxiosClient';
import {
  GuideTourItem,
  GuideManifestResponse,
  GuideStaffItem,
  AssignGuidePayload,
  PassengerInfo,
  BoardingActionResult,
} from '@toursales/types';

export interface ScanQrResponse {
  success?: boolean;
  verified: boolean;
  isDuplicate?: boolean;
  alreadyCheckedIn?: boolean;
  requiresSelection?: boolean;
  message?: string;
  bookingId?: string;
  bookingNumber?: string;
  tourId?: string;
  passengerNames?: string[];
  seatNumbers?: number[];
  passengers?: PassengerInfo[];
  checkedInAt?: string;
  checkedInBy?: string;
  tourTitle?: string;
  tourStartDate?: string | null;
  isNotTodayTour?: boolean;
  warnings?: string[];
  remainingAmount?: number;
  hasRemainingDebt?: boolean;
  isFinancialMasked?: boolean;
}

export const guideApi = {
  // Bələdçiyə təyin edilmiş və ya şirkətin aktiv turlarını gətirir
  getGuideTours: async (): Promise<GuideTourItem[]> => {
    const res = await vendorAxiosClient.get('/bookings/guide/tours');
    return res.data?.data || [];
  },

  // Şirkətin bələdçi və heyət üzvlərini gətirir
  getCompanyGuides: async (): Promise<GuideStaffItem[]> => {
    const res = await vendorAxiosClient.get('/bookings/guide/staff');
    return res.data?.data || [];
  },

  // Tura bələdçi, sürücü və minik məlumatlarını təhkim edir
  assignGuideToTour: async (tourId: string, payload: AssignGuidePayload) => {
    const res = await vendorAxiosClient.patch(`/bookings/guide/tours/${tourId}/assign`, payload);
    return res.data?.data;
  },

  // Turun sərnişin manifestini və oturacaq xəritəsini gətirir
  getGuideManifest: async (tourId: string): Promise<GuideManifestResponse> => {
    const res = await vendorAxiosClient.get(`/bookings/guide/manifest/${tourId}`);
    return res.data?.data;
  },

  // Kamera və ya əl ilə QR kod skan edib minik təsdiqləyir (Qrup seçimi dəstəyi ilə)
  scanQrCheckIn: async (payload: {
    qrToken?: string;
    bookingId?: string;
    bookingNumber?: string;
    tourId: string;
    seatNumbers?: number[];
  }): Promise<ScanQrResponse> => {
    const res = await vendorAxiosClient.post('/bookings/guide/scan-checkin', payload);
    return res.data?.data || res.data;
  },

  // Sərnişini açıq şəkildə mindirir (atomik və idempotent)
  boardPassenger: async (
    bookingId: string,
    payload: { tourId?: string; seatNumber?: number; seatNumbers?: number[] } = {}
  ): Promise<BoardingActionResult> => {
    const res = await vendorAxiosClient.post(`/bookings/guide/board/${bookingId}`, payload);
    return res.data?.data || res.data;
  },

  // Sərnişinin miniyini açıq şəkildə geri alır (atomik və idempotent)
  undoBoardPassenger: async (
    bookingId: string,
    payload: { tourId?: string; seatNumber?: number; seatNumbers?: number[] } = {}
  ): Promise<BoardingActionResult> => {
    const res = await vendorAxiosClient.post(`/bookings/guide/undo-board/${bookingId}`, payload);
    return res.data?.data || res.data;
  },

  // Tək sərnişinin minik statusunu açır/geri alır
  toggleGuideCheckIn: async (
    bookingId: string,
    seatNumber?: number,
    desiredState?: boolean
  ): Promise<{ success: boolean; isCheckedIn: boolean; checkedInAt?: string | null }> => {
    const res = await vendorAxiosClient.patch(`/bookings/guide/toggle-checkin/${bookingId}`, {
      seatNumber,
      desiredState,
    });
    return res.data?.data;
  },

  // Toplu minik qeydiyyatı (Hamısını və ya seçilmişləri mindir)
  bulkCheckIn: async (tourId: string, bookingIds?: string[]) => {
    const res = await vendorAxiosClient.post('/bookings/guide/bulk-checkin', { tourId, bookingIds });
    return res.data?.data;
  },

  // Oflayn rejimdə toplanmış skanları kütləvi göndərir
  syncOfflineCheckIns: async (
    tourId: string,
    checkIns: Array<{
      tourId?: string;
      qrToken?: string;
      bookingId?: string;
      seatNumber?: number;
      seatNumbers?: number[];
      desiredState?: boolean;
      queuedAt?: string;
    }>
  ) => {
    const normalizedCheckIns = (checkIns || []).map((item) => {
      const seatNumbers = Array.isArray(item.seatNumbers)
        ? item.seatNumbers
        : item.seatNumber !== undefined && item.seatNumber !== null
        ? [Number(item.seatNumber)]
        : undefined;

      return {
        ...item,
        tourId: item.tourId || tourId,
        ...(item.seatNumber !== undefined && item.seatNumber !== null
          ? { seatNumber: Number(item.seatNumber) }
          : {}),
        ...(seatNumbers ? { seatNumbers } : {}),
      };
    });
    const res = await vendorAxiosClient.post('/bookings/guide/sync-offline', {
      tourId,
      checkIns: normalizedCheckIns,
    });
    return res.data?.data;
  },

  // WhatsApp bilet bildirişini yenidən göndərir
  resendWhatsApp: async (bookingId: string) => {
    const res = await vendorAxiosClient.post(`/bookings/notifications/whatsapp/resend/${bookingId}`);
    return res.data;
  },

  // Manifesti Excel faylı kimi endirir
  exportGuideManifestExcel: async (tourId: string, tourTitle?: string) => {
    const res = await vendorAxiosClient.get(`/bookings/guide/manifest/${tourId}/export`, {
      responseType: 'blob',
    });
    const blob = new Blob([res.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = tourTitle ? tourTitle.replace(/\.xlsx$/i, '').replace(/\s+/g, '_') : tourId;
    a.download = `manifest-${safeName}.xlsx`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  },
};
