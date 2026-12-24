import path from 'path';
import fs from 'fs';
import { asyncHandler } from '../../core/utils.js';
import { bookingsService } from './bookings.service.js';
import ApiError from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';

const SECURE_UPLOADS_DIR = path.resolve('./secure_uploads');

function cleanupUploadedFiles(files) {
  if (!Array.isArray(files) || files.length === 0) return;
  for (const file of files) {
    if (file?.path) {
      try {
        if (fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

/**
 * Strict tenant companyId resolver:
 * - SuperAdmin may pass optional query/body companyId (or null for platform-wide views where allowed).
 * - Vendor MUST strictly use req.user.companyId (NEVER query/body fallback).
 */
function resolveTenantCompanyId(req, { fromBody = false, required = true } = {}) {
  if (req.user.role === ROLES.SUPERADMIN) {
    const cid = (fromBody ? req.body?.companyId : req.query?.companyId) || req.user.companyId || null;
    if (required && !cid) {
      throw ApiError.badRequest('Şirkət ID təyin edilməyib.');
    }
    return cid;
  }

  if (!req.user.companyId) {
    throw ApiError.forbidden('İstifadəçi heç bir şirkətə bağlı deyil.');
  }

  return req.user.companyId;
}

class BookingsController {
  getAll = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { required: false });
    const result = await bookingsService.getAll(req.query, companyId, req.user);
    return res.json({ status: 'success', msg: 'Rezervasiyalar uğurla gətirildi', data: result });
  });

  getMyBookings = asyncHandler(async (req, res) => {
    const result = await bookingsService.getMyBookings(req.user.email, req.user.id);
    return res.json({ status: 'success', msg: 'Sifarişləriniz uğurla gətirildi', data: result });
  });

  getById = asyncHandler(async (req, res) => {
    const balanceToken = req.query.balanceToken || req.query.token || null;
    const result = await bookingsService.getById(req.params.id, {
      user: req.user || null,
      balanceToken
    });
    if (!result) throw ApiError.notFound('Rezervasiya tapılmadı');
    return res.json({ status: 'success', msg: 'Rezervasiya tapıldı', data: result });
  });

  create = asyncHandler(async (req, res) => {
    const files = req.files || [];
    const companyId = req.user?.role === ROLES.VENDOR ? req.user.companyId : null;
    const channel = req.user?.role === ROLES.VENDOR ? 'MANUAL' : 'PLATFORM';

    try {
      const result = await bookingsService.create(req.body, companyId, channel, files, req.user || null);
      return res.status(201).json({ status: 'success', msg: 'Rezervasiya uğurla yaradıldı', data: result });
    } catch (err) {
      cleanupUploadedFiles(files);
      throw err;
    }
  });

  cancel = asyncHandler(async (req, res) => {
    const reason = req.body?.reason || '';
    const result = await bookingsService.cancelBooking(req.params.id, req.user, reason);
    return res.json({
      status: 'success',
      msg: `Rezervasiya uğurla ləğv edildi. Geri ödənilən məbləğ (${result.refundPercent}%): ${result.refundAmount} AZN`,
      data: result
    });
  });

  exportBookings = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { required: false });
    const buffer = await bookingsService.exportBookingsToExcel(req.query, companyId, req.user);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=bookings.xlsx');
    return res.send(buffer);
  });

  downloadDocument = asyncHandler(async (req, res) => {
    const { id, fileId } = req.params;

    if (req.user?.role === ROLES.VENDOR) {
      const agencyRole = String(req.user.agencyRole || '').trim().toUpperCase();
      if (!['OWNER', 'MANAGER'].includes(agencyRole)) {
        throw ApiError.forbidden('Sənədləri endirmək üçün yalnız Şirkət Sahibi və ya Menecer icazəlidir.');
      }
    }

    if (!fileId || fileId.includes('..') || fileId.includes('/') || fileId.includes('\\') || fileId.includes('\0')) {
      throw ApiError.badRequest('Etibarsız fayl adı.');
    }

    // Ownership / company / SuperAdmin verified inside getById
    const booking = await bookingsService.getById(id, { user: req.user });
    if (!booking) throw ApiError.notFound('Rezervasiya tapılmadı.');

    let docList = [];
    if (Array.isArray(booking.documents)) {
      docList = booking.documents;
    } else {
      try {
        docList = JSON.parse(booking.documents || '[]');
      } catch {
        docList = [];
      }
    }

    if (!Array.isArray(docList)) {
      docList = [];
    }

    // Strict exact filename match
    const matchedPath = docList.find((p) => typeof p === 'string' && path.basename(p) === fileId);
    if (!matchedPath) {
      throw ApiError.notFound('Sənəd tapılmadı.');
    }

    // Prevent path traversal: resolved path must be strictly inside secure_uploads directory
    const absolutePath = path.resolve(matchedPath);
    if (!absolutePath.startsWith(SECURE_UPLOADS_DIR + path.sep)) {
      throw ApiError.forbidden('Təhlükəsizlik xətası: Fayla giriş qadağandır.');
    }

    if (!fs.existsSync(absolutePath)) {
      throw ApiError.notFound('Fayl server diskində tapılmadı.');
    }

    return res.sendFile(absolutePath);
  });

  // --- VENDOR ENDPOINTS ---

  getVendorBookings = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { required: true });
    const result = await bookingsService.getVendorBookings(companyId, req.query, req.user);
    return res.json({ status: 'success', msg: 'Sifarişlər gətirildi', data: result });
  });

  getVendorStats = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { required: true });
    const result = await bookingsService.getVendorStats(companyId, req.user);
    return res.json({ status: 'success', msg: 'Statistika gətirildi', data: result });
  });

  getVendorBookingById = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { required: true });
    const result = await bookingsService.getVendorBookingById(req.params.id, companyId, req.user);
    if (!result) throw ApiError.notFound('Rezervasiya tapılmadı');
    return res.json({ status: 'success', msg: 'Rezervasiya tapıldı', data: result });
  });

  getVendorBookingCancelPreview = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { required: true });
    const result = await bookingsService.getVendorBookingCancelPreview(req.params.id, companyId, req.user);
    return res.json({ status: 'success', msg: 'Ləğv önizləməsi hesablandı', data: result });
  });

  getVendorRoster = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { required: true });
    const result = await bookingsService.getVendorRoster(req.params.tourId, companyId, req.user);
    return res.json({ status: 'success', msg: 'Sərnişin manifesti gətirildi', data: result });
  });

  checkIn = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { fromBody: true, required: true });
    const result = await bookingsService.checkInTicket(req.body, companyId, req.user.name || req.user.id, req.user);
    return res.json({ status: result.isDuplicate ? 'warning' : 'success', msg: result.message || 'Minik qeydiyyatı təsdiqləndi', data: result });
  });

  boardPassenger = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { fromBody: true, required: false });
    const { seatNumber, seatNumbers } = req.body || {};
    const tourId = req.body?.tourId || req.query?.tourId || null;
    const result = await bookingsService.boardPassenger(
      req.params.id,
      { seatNumber, seatNumbers, tourId },
      companyId,
      req.user.id,
      req.user.name || req.user.email || req.user.id,
      req.user
    );
    return res.json({ status: 'success', msg: result.message || 'Minik qeydiyyatı təsdiqləndi', data: result });
  });

  undoBoardPassenger = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { fromBody: true, required: false });
    const { seatNumber, seatNumbers } = req.body || {};
    const tourId = req.body?.tourId || req.query?.tourId || null;
    const result = await bookingsService.undoBoardPassenger(
      req.params.id,
      { seatNumber, seatNumbers, tourId },
      companyId,
      req.user.id,
      req.user.name || req.user.email || req.user.id,
      req.user
    );
    return res.json({ status: 'success', msg: result.message || 'Sərnişin miniyi geri alındı', data: result });
  });

  toggleCheckIn = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { fromBody: true, required: true });
    const desiredState = typeof req.body.desiredState === 'boolean' ? req.body.desiredState : undefined;
    const tourId = req.body?.tourId || req.query?.tourId || null;
    const result = await bookingsService.toggleCheckIn(
      req.params.id,
      req.body.seatNumber,
      companyId,
      req.user.name || req.user.id,
      req.user,
      desiredState,
      tourId
    );
    return res.json({ status: 'success', msg: result.message || 'Minik statusu yeniləndi', data: result });
  });

  exportVendorBookings = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { required: true });
    const buffer = await bookingsService.exportBookingsToExcel(req.query, companyId, req.user);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=vendor-bookings.xlsx');
    return res.send(buffer);
  });

  exportVendorRoster = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { required: true });
    const buffer = await bookingsService.exportVendorRosterToExcel(req.params.tourId, companyId, req.user);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=roster-${req.params.tourId}.xlsx`);
    return res.send(buffer);
  });

  // --- GUIDE & MANIFEST ENDPOINTS ---

  getGuideTours = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { required: false });
    const result = await bookingsService.getGuideTours(
      req.user.id,
      companyId,
      req.user.agencyRole || req.user.role
    );
    return res.json({ status: 'success', msg: 'Bələdçi turları gətirildi', data: result });
  });

  getGuideManifest = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { required: false });
    const result = await bookingsService.getGuideManifest(req.params.tourId, companyId, req.user);
    return res.json({ status: 'success', msg: 'Tur manifesti gətirildi', data: result });
  });

  scanQrCheckIn = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { fromBody: true, required: false });
    const result = await bookingsService.scanQrCheckIn(
      req.body,
      req.user.id,
      req.user.name || req.user.email || 'Bələdçi',
      companyId,
      req.user
    );
    return res.json({
      status: result.isDuplicate ? 'warning' : 'success',
      msg: result.message || 'Sərnişin minik qeydiyyatı təsdiqləndi',
      data: result
    });
  });

  boardGuidePassenger = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { fromBody: true, required: false });
    const { seatNumber, seatNumbers } = req.body || {};
    const tourId = req.body?.tourId || req.query?.tourId || null;
    const result = await bookingsService.boardPassenger(
      req.params.id,
      { seatNumber, seatNumbers, tourId, requireTourId: true },
      companyId,
      req.user.id,
      req.user.name || req.user.email || 'Bələdçi',
      req.user
    );
    return res.json({ status: 'success', msg: result.message || 'Minik qeydiyyatı təsdiqləndi', data: result });
  });

  undoGuideBoardPassenger = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { fromBody: true, required: false });
    const { seatNumber, seatNumbers } = req.body || {};
    const tourId = req.body?.tourId || req.query?.tourId || null;
    const result = await bookingsService.undoBoardPassenger(
      req.params.id,
      { seatNumber, seatNumbers, tourId, requireTourId: true },
      companyId,
      req.user.id,
      req.user.name || req.user.email || 'Bələdçi',
      req.user
    );
    return res.json({ status: 'success', msg: result.message || 'Sərnişin miniyi geri alındı', data: result });
  });

  toggleGuideCheckIn = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { fromBody: true, required: false });
    const desiredState = typeof req.body.desiredState === 'boolean' ? req.body.desiredState : undefined;
    const tourId = req.body?.tourId || req.query?.tourId || null;
    const result = await bookingsService.toggleGuideCheckIn(
      req.params.id,
      req.body.seatNumber,
      req.user.id,
      req.user.name || 'Bələdçi',
      companyId,
      req.user,
      desiredState,
      tourId
    );
    return res.json({ status: 'success', msg: result.message || 'Minik statusu yeniləndi', data: result });
  });

  syncOfflineCheckIns = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { fromBody: true, required: false });
    const result = await bookingsService.syncOfflineCheckIns(
      req.body.tourId,
      req.body.checkIns || [],
      req.user.id,
      req.user.name || 'Bələdçi',
      companyId,
      req.user
    );
    return res.json({ status: 'success', msg: 'Oflayn qeydiyyatlar sinxronlaşdırıldı', data: result });
  });

  sendBookingWhatsApp = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { required: false });
    const result = await bookingsService.sendBookingWhatsApp(req.params.id, companyId);
    return res.json({ status: 'success', msg: 'WhatsApp bildirişi göndərildi', data: result });
  });

  sendBalanceReminderWhatsApp = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { required: false });
    const result = await bookingsService.sendBalanceReminderWhatsApp(req.params.id, companyId);
    return res.json({ status: 'success', msg: 'Qalıq ödəniş xatırlatması WhatsApp ilə göndərildi', data: result });
  });

  getCompanyGuides = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { required: true });
    const result = await bookingsService.getCompanyGuides(companyId);
    return res.json({ status: 'success', msg: 'Bələdçi heyəti gətirildi', data: result });
  });

  assignGuideToTour = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { fromBody: true, required: false });
    const result = await bookingsService.assignGuideToTour(
      req.params.tourId,
      req.body,
      companyId
    );
    return res.json({ status: 'success', msg: 'Bələdçi və minik məlumatları tura uğurla təhkim edildi', data: result });
  });

  bulkCheckIn = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { fromBody: true, required: false });
    const result = await bookingsService.bulkCheckIn(
      req.body.tourId,
      req.body.bookingIds,
      req.user.id,
      req.user.name || 'Bələdçi',
      companyId,
      req.user
    );
    return res.json({ status: 'success', msg: result.message, data: result });
  });

  exportGuideManifest = asyncHandler(async (req, res) => {
    const companyId = resolveTenantCompanyId(req, { required: false });
    const buffer = await bookingsService.exportGuideManifest(req.params.tourId, companyId, req.user);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=manifest-${req.params.tourId}.xlsx`);
    return res.send(buffer);
  });
}

export const bookingsController = new BookingsController();
export default bookingsController;
