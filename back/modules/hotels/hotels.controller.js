import hotelsService from './hotels.service.js';
import hotelBookingsService from './hotel-bookings.service.js';
import { asyncHandler } from '../../core/utils.js';
import ApiError from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';

function resolveVendorCompanyId(req, { fromBody = false, requiredForSuperAdmin = false } = {}) {
  if (req.user?.role === ROLES.SUPERADMIN) {
    const cid = (fromBody ? req.body?.companyId : req.query?.companyId) || req.user.companyId || null;
    if (requiredForSuperAdmin && !cid) {
      throw ApiError.badRequest('Şirkət ID təyin edilməlidir.');
    }
    return cid;
  }
  if (!req.user?.companyId) {
    throw ApiError.forbidden('Vendor şirkəti tapılmadı.');
  }
  return req.user.companyId;
}

class HotelsController {
  // Public: Search hotels with filters
  searchHotels = asyncHandler(async (req, res) => {
    const result = await hotelsService.searchHotels(req.query);
    res.status(200).json({
      success: true,
      data: {
        hotels: result.hotels,
        pagination: {
          total: result.total,
          page: result.page,
          totalPages: result.totalPages
        }
      },
      hotels: result.hotels,
      meta: {
        total: result.total,
        page: result.page,
        totalPages: result.totalPages
      }
    });
  });

  // Public: Get single hotel details
  getHotelDetails = asyncHandler(async (req, res) => {
    const hotel = await hotelsService.getHotelDetails(req.params.id, req.query);
    res.status(200).json({
      success: true,
      data: hotel
    });
  });

  // Public: Get recommended hotels for a tour (Cross-sell)
  getTourRecommendations = asyncHandler(async (req, res) => {
    const recommendations = await hotelsService.getRecommendedHotelsForTour(req.params.tourId);
    res.status(200).json({
      success: true,
      data: recommendations
    });
  });

  // Authenticated User: Create hotel booking
  createBooking = asyncHandler(async (req, res) => {
    if (!req.user?.id) {
      throw ApiError.unauthorized('Rezervasiya yaratmaq üçün daxil olmalısınız.');
    }
    const booking = await hotelBookingsService.createHotelBooking(req.user.id, req.body);
    res.status(201).json({
      success: true,
      message: 'Otel rezervasiyanız uğurla qeydə alındı.',
      data: booking
    });
  });

  // Authenticated User: Get my bookings
  getMyBookings = asyncHandler(async (req, res) => {
    const bookings = await hotelBookingsService.getUserHotelBookings(req.user.id);
    res.status(200).json({
      success: true,
      data: bookings
    });
  });

  // Authenticated User/Vendor/Admin: Get booking details
  getBookingById = asyncHandler(async (req, res) => {
    const booking = await hotelBookingsService.getHotelBookingById(req.params.id, req.user);
    res.status(200).json({
      success: true,
      data: booking
    });
  });

  // Authenticated User/Vendor/Admin: Cancel booking
  cancelBooking = asyncHandler(async (req, res) => {
    const { reason } = req.body || {};
    const cancelled = await hotelBookingsService.cancelHotelBooking(req.params.id, req.user, reason);
    res.status(200).json({
      success: true,
      message: 'Rezervasiya ləğv edildi.',
      data: cancelled
    });
  });

  // Public (with valid token) or Authenticated Owner/Vendor/Admin: Get balance payment info
  getBalanceInfo = asyncHandler(async (req, res) => {
    const token = req.query.token || req.query.balanceToken || null;
    const info = await hotelBookingsService.getBalanceInfo(req.params.id, {
      token,
      user: req.user || null
    });
    res.status(200).json({
      success: true,
      data: info
    });
  });

  // Public (with valid token) or Authenticated Owner/Vendor/Admin: Pay balance
  payBalance = asyncHandler(async (req, res) => {
    const token = req.body.token || req.body.balanceToken || req.query.token || req.query.balanceToken || null;
    const paymentMethod = req.body.paymentMethod || req.body.provider || undefined;
    const { installmentMonths, paymentReference } = req.body || {};

    const result = await hotelBookingsService.payHotelBalance(req.params.id, token, {
      paymentMethod,
      installmentMonths,
      paymentReference,
      user: req.user || null
    });

    res.status(200).json({
      success: true,
      message: 'Qalıq ödəniş uğurla tamamlandı.',
      data: result
    });
  });

  // Vendor: Get vendor's hotels
  getVendorHotels = asyncHandler(async (req, res) => {
    const companyId = resolveVendorCompanyId(req);
    const hotels = await hotelsService.getVendorHotels(companyId);
    res.status(200).json({
      success: true,
      data: hotels
    });
  });

  // Vendor: Create hotel
  createHotel = asyncHandler(async (req, res) => {
    const companyId = resolveVendorCompanyId(req, { fromBody: true, requiredForSuperAdmin: true });
    const hotel = await hotelsService.createHotel(companyId, req.body);
    res.status(201).json({
      success: true,
      message: 'Otel uğurla yaradıldı.',
      data: hotel
    });
  });

  // Vendor: Update hotel
  updateHotel = asyncHandler(async (req, res) => {
    const companyId = resolveVendorCompanyId(req);
    const hotel = await hotelsService.updateHotel(req.params.id, companyId, req.body);
    res.status(200).json({
      success: true,
      message: 'Otel məlumatları yeniləndi.',
      data: hotel
    });
  });

  // Vendor: Delete hotel
  deleteHotel = asyncHandler(async (req, res) => {
    const companyId = resolveVendorCompanyId(req);
    const result = await hotelsService.deleteHotel(req.params.id, companyId);
    res.status(200).json({
      success: true,
      message: 'Otel uğurla silindi.',
      data: result
    });
  });

  // Vendor: Create room type
  createRoomType = asyncHandler(async (req, res) => {
    const companyId = resolveVendorCompanyId(req);
    const room = await hotelsService.createRoomType(req.params.hotelId, companyId, req.body);
    res.status(201).json({
      success: true,
      message: 'Otaq növü əlavə edildi.',
      data: room
    });
  });

  // Vendor: Update room type
  updateRoomType = asyncHandler(async (req, res) => {
    const companyId = resolveVendorCompanyId(req);
    const room = await hotelsService.updateRoomType(req.params.roomId, companyId, req.body);
    res.status(200).json({
      success: true,
      message: 'Otaq növü məlumatları yeniləndi.',
      data: room
    });
  });

  // Vendor: Delete room type
  deleteRoomType = asyncHandler(async (req, res) => {
    const companyId = resolveVendorCompanyId(req);
    const result = await hotelsService.deleteRoomType(req.params.roomId, companyId);
    res.status(200).json({
      success: true,
      message: 'Otaq növü uğurla silindi.',
      data: result
    });
  });

  // Public/Vendor: Get room availability matrix (safe for unauthenticated guests on HotelDetailsPage)
  getRoomAvailabilityMatrix = asyncHandler(async (req, res) => {
    const isVendorRoute = req.path.startsWith('/vendor/');
    const companyId = isVendorRoute
      ? (req.user?.role === ROLES.SUPERADMIN ? null : req.user?.companyId)
      : null;

    if (isVendorRoute && req.user?.role !== ROLES.SUPERADMIN && !companyId) {
      throw ApiError.forbidden('Vendor şirkəti tapılmadı.');
    }

    const { startDate, endDate } = req.query;
    const result = await hotelsService.getRoomAvailabilityMatrix(req.params.roomId, companyId, startDate, endDate);
    res.status(200).json({
      success: true,
      data: result
    });
  });

  // Vendor: Bulk update calendar
  bulkUpdateCalendar = asyncHandler(async (req, res) => {
    const companyId = resolveVendorCompanyId(req);
    const result = await hotelsService.bulkUpdateRoomCalendar(req.params.roomId, companyId, req.body);
    res.status(200).json({
      success: true,
      message: `${result.updatedDaysCount} gün üzrə qiymət və otaq sayı yeniləndi.`,
      data: result
    });
  });

  // Vendor: Get hotel bookings
  getVendorBookings = asyncHandler(async (req, res) => {
    const companyId = resolveVendorCompanyId(req);
    const bookings = await hotelBookingsService.getVendorHotelBookings(companyId, req.query);
    res.status(200).json({
      success: true,
      data: bookings
    });
  });
}

export default new HotelsController();
