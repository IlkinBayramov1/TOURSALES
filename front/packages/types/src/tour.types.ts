import { BusType, VehicleSeatLayout } from './vehicles';
import type { ForeignHotelOption, TourFlightDetails, TourTransferItem } from './foreign-tour.types';

export type TourType = 'DOMESTIC' | 'FOREIGN';

export type TourStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED' | 'CANCELLED' | 'Active' | 'Deactive' | 'Archived' | 'Full' | string;

export type TourRegion =
  | 'Baku'
  | 'Quba'
  | 'Qusar'
  | 'Shusha'
  | 'Lachin'
  | 'Khankendi'
  | 'Aghdam'
  | 'Sheki'
  | 'Gabala'
  | 'Lankaran'
  | 'Ganja'
  | 'Georgia'
  | 'Turkey'
  | 'UAE'
  | 'Europe';

export interface ItineraryItem {
  id?: string;
  day: number;
  time: string;
  title: string;
  description: string;
  regionCode?: string;
  regionName?: string;
  lat?: number;
  lng?: number;
}

export interface TourRouteStop {
  code: string;
  name: string;
  label: string;
  popularSpot?: string | null;
  group?: string | null;
  lat: number;
  lng: number;
  sortOrder: number;
  isKarabakh?: boolean;
}

export interface SeriesDepartureItem {
  id: string;
  startDate: string;
  endDate?: string | null;
  availableSeats: number;
  sellableCapacity?: number;
  busCapacity?: number;
  price: number;
  dynamicPrice?: number;
  status?: string;
}

export type SeatStatus = 'AVAILABLE' | 'LOCKED' | 'BOOKED' | 'SELECTED';

export interface VendorHoldSeatItem {
  seatNumber: number;
  reason?: string | null;
  userId?: string | null;
  lockedAt?: string | null;
}

export interface BusSeat {
  seatNumber: number;
  row: number;
  column: number; // 1..perRow (sxemə görə sol/sağ cərgə)
  side?: 'LEFT' | 'RIGHT' | string;
  status: SeatStatus;
  lockedBy?: string;
  lockExpiresAt?: string;
  priceModifier?: number;
  isVendorHold?: boolean;
  holdReason?: string | null;
}

export interface SeatMatrix {
  tourId: string;
  busType: BusType | string;
  transportType?: string;
  vehicleLabel?: string;
  seatLayout?: VehicleSeatLayout;
  busCapacity?: number;
  sellableCapacity?: number;
  vendorHoldCount?: number;
  totalSeats: number;
  availableSeats: number;
  seats: BusSeat[];
}

export interface TourReview {
  id: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string;
  verifiedBooking?: boolean;
}

export interface TourReviewsResponse {
  reviews: TourReview[];
  averageRating: number;
  totalReviews: number;
}

export type TourPricingMode = 'SINGLE' | 'PACKAGES';

export interface TourPackage {
  id: string;
  name: string;
  price: number;
  dynamicPrice?: number;
  inclusions: string[];
  sortOrder?: number;
}

export interface Tour {
  id: string;
  title: string;
  slug?: string;
  description: string;
  type: TourType;
  region: TourRegion | string;
  destinationCountry?: string;
  basePrice: number;
  price?: number;
  dynamicPrice?: number;
  minPrice?: number;
  maxPrice?: number;
  pricingMode?: TourPricingMode;
  packages?: TourPackage[];
  soldSeats?: number;
  isVIP?: boolean;
  currency: string;
  startDate: string;
  endDate: string;
  meetingPoint: string;
  meetingPointAddress?: string;
  meetingLat?: number;
  meetingLng?: number;
  meetingPointLat?: number;
  meetingPointLng?: number;
  images: string[];
  capacity: number;
  maxParticipants?: number;
  busCapacity?: number;
  vendorHoldCount?: number;
  availableSeats: number;
  status: TourStatus;
  inclusions: string[];
  exclusions: string[];
  itinerary: ItineraryItem[];
  companyId: string;
  companyName?: string;
  companyLogo?: string;
  rating?: number;
  ratingAvg?: number;
  reviewsCount?: number;
  reviewCount?: number;
  reviews?: TourReview[];
  category?: 'DOMESTIC' | 'FOREIGN';
  location?: string;
  destination?: string;
  isGuaranteed?: boolean;
  earlyBirdDiscount?: number;
  company?: {
    id: string;
    name: string;
    legalName?: string;
    logoUrl?: string | null;
    rating: number;
    phoneNumber?: string;
    city?: string;
    isVerified: boolean;
  } | null;
  isKarabakh?: boolean;
  durationDays?: number;
  isWeekend?: boolean;
  regions?: string[];
  routeStops?: TourRouteStop[];
  hasVisaSupport?: boolean;
  hasFlight?: boolean;
  flightIncluded?: boolean;
  passportVisaRequired?: boolean;
  additionalCountries?: string[];
  allCountries?: string[];
  flightDetails?: TourFlightDetails | null;
  hotelName?: string;
  hotelCategory?: string;
  hotelStars?: number;
  mealPlan?: string;
  hotelOptions?: ForeignHotelOption[];
  intercityTransfers?: TourTransferItem[];
  busType?: string;
  transportType?: string;
  vehicleLabel?: string;
  seatLayout?: VehicleSeatLayout;
  vendorHoldSeats?: VendorHoldSeatItem[];
  guideId?: string | null;
  guide?: {
    id: string;
    name: string;
    email?: string;
    phoneNumber?: string;
  } | null;
  driverName?: string | null;
  driverPhone?: string | null;
  busPlateNumber?: string | null;
  departureNotes?: string | null;
  allowInstallments?: boolean;
  maxInstallmentMonths?: number;
  allowDeposit?: boolean;
  depositPercentage?: number;
  depositDueDaysBefore?: number;
  seriesId?: string | null;
  seriesDepartures?: SeriesDepartureItem[];
  createdAt: string;
  updatedAt: string;
}

export interface GuidePassenger {
  seatNumber: number;
  fullName: string;
  phone: string;
  finCode?: string;
  emergencyPhone?: string | null;
  notes?: string | null;
  isCheckedIn: boolean;
  bookingId: string;
  bookingNumber?: string;
  qrToken?: string;
  paymentStatus?: string;
  totalAmount?: number;
  paidAmount?: number;
  remainingBalance?: number;
  isFullyPaid?: boolean;
  hasRemainingDebt?: boolean;
  isFinancialMasked?: boolean;
  specialNotes?: string | null;
  packageName?: string | null;
  checkedInAt?: string | null;
  checkedInBy?: string | null;
}

export interface GuideSeatItem {
  seatNumber: number;
  row?: number;
  column?: number;
  side?: 'LEFT' | 'RIGHT' | string;
  status: 'EMPTY' | 'RESERVED' | 'CHECKED_IN' | 'VENDOR_HOLD';
  holdReason?: string | null;
  passenger: GuidePassenger | null;
}

export type GuideSeat = GuideSeatItem;

export interface GuideStaffItem {
  id: string;
  name: string;
  email: string;
  phoneNumber?: string;
  role: string;
  agencyRole?: string;
}

export interface AssignGuidePayload {
  guideId?: string | null;
  driverName?: string;
  driverPhone?: string;
  busPlateNumber?: string;
  meetingPointAddress?: string;
  meetingPointLat?: number;
  meetingPointLng?: number;
  departureNotes?: string;
}

export interface GuideManifestResponse {
  tour: {
    id: string;
    title: string;
    type: string;
    startDate: string;
    endDate?: string;
    meetingPointAddress?: string | null;
    meetingPointLat?: number;
    meetingPointLng?: number;
    busCapacity: number;
    transportType?: string | null;
    busType?: string | null;
    vehicleLabel?: string | null;
    seatLayout?: VehicleSeatLayout | null;
    busPlateNumber?: string | null;
    driverName?: string | null;
    driverPhone?: string | null;
    departureNotes?: string | null;
    guide?: { id: string; name: string; phoneNumber?: string; email?: string } | null;
  };
  stats: {
    totalCapacity: number;
    sellableCapacity?: number;
    vendorHoldCount?: number;
    emptySeatsCount?: number;
    totalBookedSeats: number;
    checkedInCount: number;
    pendingCount: number;
    progressPercentage: number;
    boardingProgressPercent?: number;
    totalRevenue?: number;
    totalDebtAmount?: number;
    debtorCount?: number;
    isFinancialMasked?: boolean;
  };
  seatMap: GuideSeatItem[];
  passengers: GuidePassenger[];
}

export interface GuideTourItem {
  id: string;
  title: string;
  type: string;
  startDate: string;
  endDate?: string;
  meetingPointAddress?: string | null;
  meetingPointLat?: number | null;
  meetingPointLng?: number | null;
  regions?: string[];
  routeStops?: TourRouteStop[];
  vehicleLabel?: string;
  seatLayout?: VehicleSeatLayout;
  busCapacity: number;
  totalCapacity?: number;
  sellableCapacity?: number;
  vendorHoldCount?: number;
  emptySeatsCount?: number;
  busPlateNumber?: string | null;
  driverName?: string | null;
  driverPhone?: string | null;
  departureNotes?: string | null;
  guideId?: string | null;
  guide?: { id: string; name: string; phoneNumber?: string } | null;
  totalBookedSeats: number;
  checkedInCount: number;
  pendingCount: number;
  progressPercent: number;
  boardingProgressPercent?: number;
}

export interface TourFilterParams {
  type?: TourType;
  category?: string;
  transportType?: string;
  transportTypes?: string;
  companyId?: string;
  region?: string;
  regions?: string | string[];
  minPrice?: number;
  maxPrice?: number;
  startDate?: string;
  endDate?: string;
  duration?: string;
  durations?: string;
  rating?: number;
  minRating?: number;
  search?: string;
  flightOnly?: boolean;
  hotelOnly?: boolean;
  hasFlight?: boolean;
  hotelCategory?: string;
  hotelCategories?: string;
  allowDeposit?: boolean;
  allowInstallments?: boolean;
  visaFree?: boolean;
  sortBy?: 'price_asc' | 'price_desc' | 'rating' | 'newest' | 'popular' | 'soonest' | 'date_asc';
  page?: number;
  limit?: number;
}
