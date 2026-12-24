import { vendorAxiosClient } from '../../../shared/api/vendorAxiosClient';
import { VENDOR_ENDPOINTS } from '../../../shared/api/vendorEndpoints';
import {
  ApiResponse,
  Tour,
  TourFlightDetails,
  ItineraryItem,
  TourPricingMode,
  BusType,
  VendorHoldSeatItem,
  VehicleSeatLayout,
  ForeignHotelOption,
  TourTransferItem,
} from '@toursales/types';

export interface CreateTourPackagePayload {
  id?: string;
  name: string;
  price: number;
  inclusions: string[];
  sortOrder?: number;
}

export interface CreateTourPayload {
  title: string;
  description: string;
  type: 'DOMESTIC' | 'FOREIGN';
  region: string;
  regions?: string[];
  destinationCountry?: string;
  additionalCountries?: string[];
  basePrice: number;
  pricingMode?: TourPricingMode;
  packages?: CreateTourPackagePayload[];
  startDate: string;
  endDate: string;
  meetingPoint?: string;
  meetingLat?: number;
  meetingLng?: number;
  meetingPointLat?: number;
  meetingPointLng?: number;
  images: string[];
  capacity: number;
  busCapacity?: number;
  busType?: BusType | string;
  transportType?: string;
  vendorHoldSeats?: VendorHoldSeatItem[];
  hotelName?: string;
  hotelCategory?: string;
  mealPlan?: string;
  hotelOptions?: ForeignHotelOption[];
  intercityTransfers?: TourTransferItem[];
  flightIncluded?: boolean;
  flightDetails?: TourFlightDetails | null;
  passportVisaRequired?: boolean;
  inclusions: string[];
  exclusions: string[];
  itinerary: ItineraryItem[];
  isKarabakh?: boolean;
  hasVisaSupport?: boolean;
  hasFlight?: boolean;
  allowInstallments?: boolean;
  maxInstallmentMonths?: number;
  allowDeposit?: boolean;
  depositPercentage?: number;
  depositDueDaysBefore?: number;
}

export interface SeatMatrixItem {
  seatNumber: number;
  row?: number;
  column?: number;
  side?: string;
  status: 'AVAILABLE' | 'BOOKED' | 'LOCKED';
  isMine?: boolean;
  lockedBy?: string | null;
  isVendorHold?: boolean;
  holdReason?: string | null;
}

export interface SeatMatrixResponse {
  tourId: string;
  busCapacity: number;
  sellableCapacity: number;
  maxParticipants: number;
  capacity?: number;
  totalSeats?: number;
  availableSeats: number;
  vendorHoldCount: number;
  bookedCount?: number;
  busType?: string;
  transportType?: string;
  vehicleLabel?: string;
  seatLayout?: VehicleSeatLayout;
  vendorHoldSeats?: VendorHoldSeatItem[];
  seats?: SeatMatrixItem[];
  matrix: SeatMatrixItem[];
}

export interface ToggleSeatLockResponse {
  tourId: string;
  seatNumber: number;
  status: string;
  isVendorHold: boolean;
  reason?: string | null;
  holdReason?: string | null;
  message: string;
  busCapacity: number;
  sellableCapacity?: number;
  maxParticipants: number;
  capacity: number;
  availableSeats: number;
  vendorHoldCount: number;
  bookedCount: number;
  busType?: string;
  transportType?: string;
  vehicleLabel?: string;
  vendorHoldSeats?: VendorHoldSeatItem[];
  seatLayout?: VehicleSeatLayout;
}

export const tourManageApi = {
  getMyTours: async (): Promise<ApiResponse<Tour[]>> => {
    try {
      const res = await vendorAxiosClient.get<{ status: string; msg?: string; data: Tour[] }>(
        VENDOR_ENDPOINTS.TOURS.MY_TOURS
      );
      const tours = res.data?.data || (Array.isArray(res.data) ? res.data : []);
      return {
        success: true,
        data: tours,
      };
    } catch (err) {
      console.error('Turların yüklənməsində xəta:', err);
      return {
        success: false,
        data: [],
      };
    }
  },

  getTourById: async (id: string): Promise<ApiResponse<Tour>> => {
    const res = await vendorAxiosClient.get<{ status: string; data: Tour } | ApiResponse<Tour>>(
      VENDOR_ENDPOINTS.TOURS.DETAIL(id)
    );
    const tour = (res.data as any)?.data || res.data;
    if (!tour) {
      throw new Error('Tur tapılmadı');
    }
    return { success: true, data: tour };
  },

  createTour: async (payload: CreateTourPayload): Promise<ApiResponse<Tour>> => {
    const res = await vendorAxiosClient.post<{ status: string; data: Tour } | ApiResponse<Tour>>(VENDOR_ENDPOINTS.TOURS.CREATE, payload);
    const tour = (res.data as any)?.data || res.data;
    return { success: true, data: tour };
  },

  createToursBatch: async (
    payload: CreateTourPayload & { departureDates: Array<{ startDate: string; endDate?: string }> }
  ): Promise<ApiResponse<Tour[]>> => {
    const res = await vendorAxiosClient.post<{ status: string; data: Tour[] } | ApiResponse<Tour[]>>(
      VENDOR_ENDPOINTS.TOURS.CREATE_BATCH,
      payload
    );
    const raw = (res.data as any)?.data ?? res.data;
    const tours = Array.isArray(raw) ? raw : Array.isArray(raw?.tours) ? raw.tours : [];
    return { success: true, data: tours };
  },

  updateTour: async (id: string, payload: Partial<CreateTourPayload>): Promise<ApiResponse<Tour>> => {
    const res = await vendorAxiosClient.put<{ status: string; data: Tour } | ApiResponse<Tour>>(VENDOR_ENDPOINTS.TOURS.UPDATE(id), payload);
    const tour = (res.data as any)?.data || res.data;
    return { success: true, data: tour };
  },

  toggleTourStatus: async (id: string, status?: string): Promise<ApiResponse<Tour>> => {
    const res = await vendorAxiosClient.patch<{ status: string; data: Tour } | ApiResponse<Tour>>(
      VENDOR_ENDPOINTS.TOURS.STATUS(id),
      status ? { status } : {}
    );
    const tour = (res.data as any)?.data || res.data;
    return { success: true, data: tour };
  },

  deleteTour: async (id: string): Promise<ApiResponse<void>> => {
    const res = await vendorAxiosClient.delete<ApiResponse<void>>(VENDOR_ENDPOINTS.TOURS.DELETE(id));
    return res.data;
  },

  getSeatMatrix: async (id: string): Promise<SeatMatrixResponse> => {
    const res = await vendorAxiosClient.get<{ status: string; data: SeatMatrixResponse }>(
      VENDOR_ENDPOINTS.TOURS.SEATS(id)
    );
    return res.data.data;
  },

  exportToursExcel: async (): Promise<void> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.TOURS.EXPORT, {
      responseType: 'blob',
    });
    const blob = new Blob([res.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `turlar-${new Date().toISOString().split('T')[0]}.xlsx`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  },

  cloneTour: async (
    id: string,
    payload: { startDate: string; endDate?: string; title?: string }
  ): Promise<ApiResponse<Tour>> => {
    const res = await vendorAxiosClient.post<{ status: string; data: Tour } | ApiResponse<Tour>>(
      VENDOR_ENDPOINTS.TOURS.CLONE(id),
      payload
    );
    const tour = (res.data as any)?.data || res.data;
    return { success: true, data: tour };
  },

  cloneTourBatch: async (
    id: string,
    payload: {
      dates: Array<{ startDate: string; endDate?: string; title?: string }>;
      durationDays?: number;
      titleMode?: 'SAME' | 'WITH_DATE';
    }
  ): Promise<ApiResponse<Tour[]>> => {
    const res = await vendorAxiosClient.post<{ status: string; data: Tour[] } | ApiResponse<Tour[]>>(
      VENDOR_ENDPOINTS.TOURS.CLONE_BATCH(id),
      payload
    );
    const raw = (res.data as any)?.data ?? res.data;
    const tours = Array.isArray(raw) ? raw : Array.isArray(raw?.tours) ? raw.tours : [];
    return { success: true, data: tours };
  },

  bulkToggleStatus: async (
    tourIds: string[],
    status: 'Active' | 'Deactive' | 'Archived'
  ): Promise<ApiResponse<{ count: number; status: string }>> => {
    const res = await vendorAxiosClient.post<{ status: string; data: { count: number; status: string } }>(
      VENDOR_ENDPOINTS.TOURS.BULK_STATUS,
      { tourIds, status }
    );
    return { success: true, data: res.data.data };
  },

  toggleSeatLock: async (
    tourId: string,
    seatNumber: number,
    reason?: string
  ): Promise<ApiResponse<ToggleSeatLockResponse>> => {
    const res = await vendorAxiosClient.post<{ status: string; data: ToggleSeatLockResponse }>(
      VENDOR_ENDPOINTS.TOURS.TOGGLE_SEAT_LOCK(tourId),
      { seatNumber, reason }
    );
    return { success: true, data: res.data.data };
  },
};
