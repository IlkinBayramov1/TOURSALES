import { vendorAxiosClient } from '../../../shared/api/vendorAxiosClient';
import { VENDOR_ENDPOINTS } from '../../../shared/api/vendorEndpoints';
import {
  ApiResponse,
  BoardingActionResult,
  Booking,
  BookingCancelPreview,
  PassengerInfo,
} from '@toursales/types';

export interface CheckInPayload {
  qrToken?: string;
  bookingNumber?: string;
  bookingId?: string;
  tourId?: string;
  seatNumber?: number;
  seatNumbers?: number[];
}

export interface CheckInResult {
  verified: boolean;
  alreadyCheckedIn?: boolean;
  requiresSelection?: boolean;
  passengers?: PassengerInfo[];
  bookingId?: string;
  tourId?: string;
  remainingAmount?: number;
  hasRemainingDebt?: boolean;
  isNotTodayTour?: boolean;
  tourStartDate?: string | null;
  warnings?: string[];
  isFinancialMasked?: boolean;
  bookingNumber: string;
  passengerNames: string[];
  seatNumbers: number[];
  checkedInAt: string;
  tourTitle: string;
}

export interface BoardingActionPayload {
  tourId?: string;
  seatNumber?: number;
  seatNumbers?: number[];
}

const MONTHS_AZ_SHORT = [
  'Yan', 'Fev', 'Mar', 'Apr', 'May', 'İyn',
  'İyl', 'Avq', 'Sen', 'Okt', 'Noy', 'Dek',
];

const toValidTimestamp = (dateStr?: string | null): number => {
  if (!dateStr) return NaN;
  const ts = new Date(dateStr).getTime();
  return Number.isFinite(ts) ? ts : NaN;
};

/** Selects the nearest upcoming tour (>= start of today), falling back to the most recent tour. */
export function selectNearestTourId<T extends { id: string; startDate: string }>(tours: T[]): string {
  if (!Array.isArray(tours) || tours.length === 0) return '';
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const todayTs = startOfToday.getTime();

  const upcoming = [...tours]
    .filter((t) => {
      const ts = toValidTimestamp(t.startDate);
      return !Number.isNaN(ts) && ts >= todayTs;
    })
    .sort((a, b) => toValidTimestamp(a.startDate) - toValidTimestamp(b.startDate));

  if (upcoming.length > 0) {
    return upcoming[0].id;
  }

  const recent = [...tours].sort((a, b) => {
    const aTs = toValidTimestamp(a.startDate);
    const bTs = toValidTimestamp(b.startDate);
    return (Number.isNaN(bTs) ? 0 : bTs) - (Number.isNaN(aTs) ? 0 : aTs);
  });
  return recent[0]?.id || '';
}

/** Formats a tour start date concisely for dropdown options. */
export function formatTourOptionDate(dateStr?: string | null): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${MONTHS_AZ_SHORT[d.getMonth()]} ${d.getFullYear()} • ${hours}:${mins}`;
}

/** Formats a date string as DD.MM.YYYY in Asia/Baku timezone for warning banners. */
export function formatShortAzDate(dateStr?: string | null): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Baku',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).formatToParts(d);
    const day = parts.find((p) => p.type === 'day')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const year = parts.find((p) => p.type === 'year')?.value;
    if (day && month && year) return `${day}.${month}.${year}`;
  } catch {
    // Fallback to local calendar formatting
  }
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}.${month}.${d.getFullYear()}`;
}

const toBakuYmd = (date: Date): string => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Baku',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
};

/** Checks whether today's Baku calendar date falls outside [startDate, endDate]. */
export function isTourNotTodayByDates(startDate?: string | null, endDate?: string | null): boolean {
  if (!startDate) return false;
  const start = new Date(startDate);
  if (Number.isNaN(start.getTime())) return false;
  const end = endDate ? new Date(endDate) : start;
  const validEnd = Number.isNaN(end.getTime()) ? start : end;

  const todayYmd = toBakuYmd(new Date());
  const startYmd = toBakuYmd(start);
  const endYmd = toBakuYmd(validEnd);
  return todayYmd < startYmd || todayYmd > endYmd;
}

export interface BoardingWarningsInput {
  remainingAmount?: number | null;
  hasRemainingDebt?: boolean;
  paymentStatus?: string | null;
  isNotTodayTour?: boolean;
  tourStartDate?: string | null;
  tourEndDate?: string | null;
  warnings?: string[] | null;
  boardingWarnings?: string[] | null;
}

/** Collects deduplicated non-blocking amber warning strings for debt, non-today tour, and backend warnings. */
export function extractBoardingWarnings(source?: BoardingWarningsInput | null): string[] {
  if (!source) return [];

  const result: string[] = [];
  const pushUnique = (msg: string) => {
    const clean = msg.trim();
    if (clean && !result.includes(clean)) {
      result.push(clean);
    }
  };

  for (const w of [...(source.warnings || []), ...(source.boardingWarnings || [])]) {
    if (typeof w === 'string' && w.trim()) {
      pushUnique(w);
    }
  }

  const remainingAmount = Number(source.remainingAmount ?? 0);
  const hasDebt = Boolean(
    source.hasRemainingDebt || (remainingAmount > 0 && source.paymentStatus !== 'PAID')
  );
  if (hasDebt && !result.some((w) => /borc/i.test(w))) {
    pushUnique(
      remainingAmount > 0 ? `Qalıq borc: ${remainingAmount} AZN` : 'Qalıq borc var'
    );
  }

  const notToday =
    typeof source.isNotTodayTour === 'boolean'
      ? source.isNotTodayTour
      : isTourNotTodayByDates(source.tourStartDate, source.tourEndDate);
  if (notToday && !result.some((w) => /bu gün deyil|səfər tarixi/i.test(w))) {
    const formattedDate = formatShortAzDate(source.tourStartDate);
    pushUnique(
      formattedDate
        ? `Bu turun səfər tarixi bu gün deyil (${formattedDate})`
        : 'Bu turun səfər tarixi bu gün deyil'
    );
  }

  return result;
}

export interface RosterPassenger {
  id?: string;
  bookingId?: string;
  seatNumber: number;
  fullName: string;
  phone: string;
  finCode?: string;
  idNumber?: string;
  bookingNumber: string;
  status: string;
  paymentStatus?: string;
  paymentType?: string;
  totalAmount?: number;
  paidAmount?: number;
  remainingAmount?: number;
  isFullyPaid?: boolean;
  hasRemainingDebt?: boolean;
  isCheckedIn: boolean;
  checkedInAt?: string | null;
}

export interface BookingStats {
  last7DaysCount: number;
  last7DaysAmount: number;
  totalRemainingDebt: number;
  debtorBookingsCount: number;
  upcoming7DaysToursCount: number;
  upcoming7DaysPassengersCount: number;
  totalBookings?: number;
  totalPassengers?: number;
  checkedInCount?: number;
  checkedInRate?: number;
  totalRevenue?: number;
}

export interface BookingListParams {
  tourId?: string;
  status?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  dateType?: 'booking' | 'trip';
}

export const vendorBookingApi = {
  getBookings: async (params?: BookingListParams): Promise<ApiResponse<Booking[]>> => {
    const res = await vendorAxiosClient.get<ApiResponse<Booking[]>>(VENDOR_ENDPOINTS.BOOKINGS.LIST, {
      params: params
        ? {
            ...params,
            ...(params.tourId ? { tourId: params.tourId } : {}),
          }
        : undefined,
    });
    return res.data;
  },

  getStats: async (): Promise<ApiResponse<BookingStats>> => {
    const res = await vendorAxiosClient.get<ApiResponse<BookingStats>>(VENDOR_ENDPOINTS.BOOKINGS.STATS);
    return res.data;
  },

  getBookingById: async (id: string): Promise<ApiResponse<Booking>> => {
    const res = await vendorAxiosClient.get<ApiResponse<Booking>>(VENDOR_ENDPOINTS.BOOKINGS.DETAIL(id));
    return res.data;
  },

  getCancelPreview: async (id: string): Promise<ApiResponse<BookingCancelPreview>> => {
    const res = await vendorAxiosClient.get<ApiResponse<BookingCancelPreview>>(
      VENDOR_ENDPOINTS.BOOKINGS.CANCEL_PREVIEW(id)
    );
    return res.data;
  },

  downloadDocumentBlob: async (bookingId: string, fileId: string, fileName?: string): Promise<void> => {
    const res = await vendorAxiosClient.get(
      VENDOR_ENDPOINTS.BOOKINGS.DOCUMENT_DOWNLOAD(bookingId, fileId),
      { responseType: 'blob' }
    );
    const rawContentType = res.headers?.['content-type'];
    const contentType = typeof rawContentType === 'string' ? rawContentType : 'application/octet-stream';
    const url = window.URL.createObjectURL(new Blob([res.data], { type: contentType }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', fileName || fileId);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  checkIn: async (payload: CheckInPayload): Promise<ApiResponse<CheckInResult>> => {
    const res = await vendorAxiosClient.post<ApiResponse<CheckInResult>>(
      VENDOR_ENDPOINTS.BOOKINGS.CHECK_IN,
      payload
    );
    return res.data;
  },

  toggleCheckIn: async (bookingId: string, seatNumber?: number): Promise<ApiResponse<{ isCheckedIn: boolean; checkedInAt?: string }>> => {
    const res = await vendorAxiosClient.patch<ApiResponse<{ isCheckedIn: boolean; checkedInAt?: string }>>(
      VENDOR_ENDPOINTS.BOOKINGS.TOGGLE_CHECK_IN(bookingId),
      { seatNumber }
    );
    return res.data;
  },

  boardBooking: async (
    bookingId: string,
    payload?: BoardingActionPayload
  ): Promise<ApiResponse<BoardingActionResult>> => {
    const res = await vendorAxiosClient.post<ApiResponse<BoardingActionResult>>(
      VENDOR_ENDPOINTS.BOOKINGS.BOARD(bookingId),
      payload || {}
    );
    return res.data;
  },

  undoBoardBooking: async (
    bookingId: string,
    payload?: BoardingActionPayload
  ): Promise<ApiResponse<BoardingActionResult>> => {
    const res = await vendorAxiosClient.post<ApiResponse<BoardingActionResult>>(
      VENDOR_ENDPOINTS.BOOKINGS.UNDO_BOARD(bookingId),
      payload || {}
    );
    return res.data;
  },

  bulkCheckIn: async (tourId: string, bookingIds?: string[]): Promise<ApiResponse<{ success: boolean; checkedInCount: number; message: string }>> => {
    const res = await vendorAxiosClient.post<ApiResponse<{ success: boolean; checkedInCount: number; message: string }>>(
      VENDOR_ENDPOINTS.BOOKINGS.BULK_CHECK_IN,
      { tourId, bookingIds }
    );
    return res.data;
  },

  getRoster: async (tourId: string): Promise<ApiResponse<RosterPassenger[]>> => {
    const res = await vendorAxiosClient.get<ApiResponse<RosterPassenger[]>>(
      VENDOR_ENDPOINTS.BOOKINGS.ROSTER(tourId)
    );
    return res.data;
  },

  cancelBooking: async (id: string, reason?: string): Promise<ApiResponse<any>> => {
    const res = await vendorAxiosClient.post<ApiResponse<any>>(`/bookings/${id}/cancel`, reason ? { reason } : {});
    return res.data;
  },

  exportBookingsExcel: async (params?: BookingListParams) => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.BOOKINGS.EXPORT_BOOKINGS, {
      params,
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Sifarisler_${new Date().toISOString().slice(0, 10)}.xlsx`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  exportRosterExcel: async (tourId: string) => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.BOOKINGS.EXPORT_ROSTER(tourId), {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Manifest_${tourId}_${new Date().toISOString().slice(0, 10)}.xlsx`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  sendBalanceReminderWhatsApp: async (bookingId: string): Promise<ApiResponse<{ success: boolean; message: string; remainingAmount: number }>> => {
    const res = await vendorAxiosClient.post<ApiResponse<{ success: boolean; message: string; remainingAmount: number }>>(
      VENDOR_ENDPOINTS.BOOKINGS.BALANCE_REMINDER(bookingId)
    );
    return res.data;
  },
};
