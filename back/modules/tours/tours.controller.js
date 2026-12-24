import { asyncHandler } from '../../core/utils.js';
import { toursService } from './tours.service.js';
import { seatService } from './seat.service.js';
import { pricingEngine } from './pricing.engine.js';
import ApiError from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';

function clampLockDuration(value, fallback = 600) {
  const num = value !== undefined && value !== null && value !== '' ? Number(value) : fallback;
  if (!Number.isFinite(num)) return fallback;
  return Math.min(600, Math.max(60, Math.floor(num)));
}

class ToursController {
  // Vendor metodları
  getMyTours = asyncHandler(async (req, res) => {
    if (!req.user.companyId) {
      throw ApiError.badRequest('Bu istifadəçi hər hansı şirkətə bağlı deyil.');
    }
    const agencyRole = String(req.user.agencyRole || '').trim().toUpperCase();
    const filters = { ...req.query };
    if (req.user.role === ROLES.VENDOR && agencyRole === 'GUIDE') {
      filters.guideId = req.user.id;
    }
    const { data, meta } = await toursService.getAll(filters, req.user.companyId, {
      reqUser: req.user,
      withMeta: true
    });
    return res.json({
      status: 'success',
      msg: 'Şirkətinizin turları gətirildi',
      data,
      ...(meta ? { meta } : {})
    });
  });

  getMyPerformanceStats = asyncHandler(async (req, res) => {
    if (!req.user.companyId) {
      throw ApiError.badRequest('Bu istifadəçi hər hansı şirkətə bağlı deyil.');
    }
    const result = await toursService.getPerformanceStats(req.user.companyId);
    return res.json({ status: 'success', msg: 'Şirkət turlarının satış göstəriciləri gətirildi', data: result });
  });

  create = asyncHandler(async (req, res) => {
    if (!req.user.companyId) {
      throw ApiError.badRequest('Yalnız şirkəti olan vendorlar tur yarada bilər.');
    }
    const result = await toursService.create(req.body, req.user.companyId);
    return res.status(201).json({ status: 'success', msg: 'Tur uğurla yaradıldı', data: result });
  });

  createBatch = asyncHandler(async (req, res) => {
    if (!req.user.companyId) {
      throw ApiError.badRequest('Yalnız şirkəti olan vendorlar tur yarada bilər.');
    }
    const result = await toursService.createBatch(req.body, req.user.companyId);
    return res.status(201).json({
      status: 'success',
      msg: `${result.length} çıxış tarixi ilə tur seriyası uğurla yaradıldı`,
      data: result
    });
  });

  update = asyncHandler(async (req, res) => {
    const companyId = req.user.role === ROLES.SUPERADMIN ? null : req.user.companyId;
    const result = await toursService.update(req.params.id, req.body, companyId);
    if (!result) throw ApiError.notFound('Tur tapılmadı və ya redaktə etməyə icazəniz yoxdur.');
    return res.json({ status: 'success', msg: 'Tur yeniləndi', data: result });
  });

  toggleStatus = asyncHandler(async (req, res) => {
    const companyId = req.user.role === ROLES.SUPERADMIN ? null : req.user.companyId;
    const { status } = req.body;
    const result = await toursService.toggleStatus(req.params.id, status, companyId);
    return res.json({ status: 'success', msg: 'Tur statusu uğurla dəyişdirildi', data: result });
  });

  delete = asyncHandler(async (req, res) => {
    const companyId = req.user.role === ROLES.SUPERADMIN ? null : req.user.companyId;
    const result = await toursService.delete(req.params.id, companyId);
    if (!result) throw ApiError.notFound('Tur tapılmadı və ya silməyə icazəniz yoxdur.');
    return res.json({ status: 'success', msg: 'Tur uğurla ləğv edildi' });
  });

  clone = asyncHandler(async (req, res) => {
    const companyId = req.user.role === ROLES.SUPERADMIN ? null : req.user.companyId;
    const { startDate, endDate, title } = req.body;
    const result = await toursService.cloneTour(req.params.id, startDate, endDate, title, companyId);
    return res.status(201).json({ status: 'success', msg: 'Tur uğurla nüsxələndi və yaradıldı', data: result });
  });

  cloneBatch = asyncHandler(async (req, res) => {
    const companyId = req.user.role === ROLES.SUPERADMIN ? null : req.user.companyId;
    const { dates, departureDates, durationDays, titleMode } = req.body || {};
    const result = await toursService.cloneTourBatch(
      req.params.id,
      { dates: dates ?? departureDates, durationDays, titleMode },
      companyId
    );
    return res.status(201).json({
      status: 'success',
      msg: `${result.length} yeni çıxış tarixi uğurla yaradıldı`,
      data: result
    });
  });

  bulkToggleStatus = asyncHandler(async (req, res) => {
    const companyId = req.user.role === ROLES.SUPERADMIN ? null : req.user.companyId;
    const { tourIds, status } = req.body;
    const result = await toursService.bulkToggleStatus(tourIds, status, companyId);
    return res.json({ status: 'success', msg: `${result.count} turun statusu yeniləndi`, data: result });
  });

  toggleSeatLock = asyncHandler(async (req, res) => {
    const { seatNumber, reason = 'Xidməti Yer' } = req.body;
    const result = await seatService.toggleVendorSeatLock(req.params.id, seatNumber, reason, req.user);
    return res.json({ status: 'success', msg: result.message, data: result });
  });

  // Gözləmə Siyahısı metodları
  joinWaitingList = asyncHandler(async (req, res) => {
    const result = await toursService.joinWaitingList(req.params.id, req.user.id);
    return res.status(201).json({
      status: 'success',
      msg: 'Uğurla bu turun gözləmə siyahısına yazıldınız.',
      data: result
    });
  });

  getWaitingList = asyncHandler(async (req, res) => {
    const companyId = req.user.role === ROLES.SUPERADMIN ? null : req.user.companyId;
    const result = await toursService.getWaitingList(req.params.id, companyId);
    return res.json({
      status: 'success',
      msg: 'Turun gözləmə siyahısı gətirildi.',
      data: result
    });
  });

  leaveWaitingList = asyncHandler(async (req, res) => {
    const result = await toursService.leaveWaitingList(req.params.id, req.user.id);
    return res.json({
      status: 'success',
      msg: 'Tura aid gözləmə siyahısından uğurla çıxdınız.',
      data: result
    });
  });

  // Public / Admin metodları
  getAll = asyncHandler(async (req, res) => {
    const { data, meta } = await toursService.getAll(req.query, null, {
      reqUser: req.user || null,
      withMeta: true
    });
    return res.json({
      status: 'success',
      msg: 'Turlar uğurla gətirildi',
      data,
      ...(meta ? { meta } : {})
    });
  });

  getTrendingDestinations = asyncHandler(async (req, res) => {
    const result = await toursService.getTrendingDestinations();
    return res.json({ status: 'success', msg: 'Populyar istiqamətlər gətirildi', data: result });
  });

  getById = asyncHandler(async (req, res) => {
    const result = await toursService.getById(req.params.id);
    if (!result) throw ApiError.notFound('Tur tapılmadı');
    return res.json({ status: 'success', msg: 'Tur tapıldı', data: result });
  });

  exportTours = asyncHandler(async (req, res) => {
    const companyId = req.user.role === ROLES.SUPERADMIN ? null : req.user.companyId;
    const buffer = await toursService.exportToursToExcel(req.query, companyId);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=tours.xlsx');
    return res.send(buffer);
  });

  // Oturacaq Matrisi və Canlı Kilidləmə (Seat Service)
  getSeatMatrix = asyncHandler(async (req, res) => {
    const currentUserId = req.user?.id || req.headers['x-guest-id'] || req.ip || null;
    const result = await seatService.getSeatMatrix(req.params.id, currentUserId);
    return res.json({ status: 'success', msg: 'Oturacaq matrisi gətirildi', data: result });
  });

  lockSeat = asyncHandler(async (req, res) => {
    const { seatNumber, seatNumbers } = req.body;
    const durationSeconds = clampLockDuration(req.body.durationSeconds, 600);
    const seatsToLock = Array.isArray(seatNumbers) && seatNumbers.length > 0
      ? seatNumbers
      : (seatNumber !== undefined && seatNumber !== null ? [seatNumber] : []);

    if (seatsToLock.length === 0) throw ApiError.badRequest('Oturacaq nömrəsi daxil edilməlidir.');
    const userId = req.user?.id || req.headers['x-guest-id'] || req.ip || 'guest';
    const result = await seatService.lockSeats(req.params.id, seatsToLock, userId, durationSeconds);
    return res.json({ status: 'success', msg: 'Oturacaqlar uğurla kilidləndi', data: result });
  });

  releaseSeat = asyncHandler(async (req, res) => {
    const { seatNumber, seatNumbers } = req.body;
    const seatsToRelease = Array.isArray(seatNumbers) && seatNumbers.length > 0
      ? seatNumbers
      : (seatNumber !== undefined && seatNumber !== null ? [seatNumber] : []);

    if (seatsToRelease.length === 0) throw ApiError.badRequest('Oturacaq nömrəsi daxil edilməlidir.');
    const userId = req.user?.id || req.headers['x-guest-id'] || req.ip || 'guest';
    const result = await seatService.releaseSeats(req.params.id, seatsToRelease, userId);
    return res.json({ status: 'success', msg: 'Oturacaq kilidi azad edildi', data: result });
  });

  extendSeatLock = asyncHandler(async (req, res) => {
    const { seatNumber, seatNumbers } = req.body;
    const extensionSeconds = clampLockDuration(req.body.extensionSeconds, 600);
    const targetSeats = Array.isArray(seatNumbers) && seatNumbers.length > 0
      ? seatNumbers
      : (seatNumber !== undefined && seatNumber !== null ? [seatNumber] : []);

    if (targetSeats.length === 0) throw ApiError.badRequest('Oturacaq nömrəsi daxil edilməlidir.');
    const userId = req.user?.id || req.headers['x-guest-id'] || req.ip || 'guest';
    const result = await seatService.extendSeatLock(req.params.id, targetSeats, userId, extensionSeconds);
    return res.json({ status: 'success', msg: 'Oturacaq kilid müddəti uzadıldı', data: result });
  });

  // Dinamik Qiymət Hesablama (Pricing Engine)
  calculatePrice = asyncHandler(async (req, res) => {
    const { seats, seatsCount, packageId = null, hotelId = null, promoCode = null, targetCurrency = 'AZN' } = req.body;
    const finalSeats = parseInt(seatsCount || seats || 1, 10);
    const loyaltyPoints = req.user?.loyaltyPoints || 0;
    const result = await pricingEngine.calculateFinalPrice({
      tourId: req.params.id,
      seats: isNaN(finalSeats) || finalSeats < 1 ? 1 : finalSeats,
      packageId: packageId ? String(packageId).trim() : null,
      hotelId: hotelId ? String(hotelId).trim() : null,
      loyaltyPoints,
      promoCode,
      targetCurrency,
      userId: req.user?.id || null
    });
    return res.json({ status: 'success', msg: 'Dinamik qiymət uğurla hesablandı', data: result });
  });
}

export const toursController = new ToursController();
export default toursController;
