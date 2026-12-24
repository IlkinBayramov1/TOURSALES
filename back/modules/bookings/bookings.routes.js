import express from 'express';
import { bookingsController } from './bookings.controller.js';
import { validateBooking } from './bookings.validation.js';
import { authMiddleware } from '../auth/auth.middleware.js';
import { roleMiddleware } from '../../middlewares/role.middleware.js';
import { requireAgencyRole } from '../../middlewares/agency-role.middleware.js';
import { ROLES } from '../../config/constants.js';
import { secureUpload } from '../../utils/file-uploader.js';

const router = express.Router();

// Qonaq və ya qeydiyyatlı müştəri / vendor tərəfindən rezervasiya yaradılması
router.post('/', authMiddleware({ isPublic: true }), secureUpload.array('passports', 5), validateBooking, bookingsController.create);

// Müştərinin öz rezervasiyaları
router.get('/my', authMiddleware(), bookingsController.getMyBookings);
router.get('/my-bookings', authMiddleware(), bookingsController.getMyBookings);

// Admin / Vendor ixrac marşrutu (/:id-dən əvvəl yerləşməlidir)
router.get('/export', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'ACCOUNTANT'), bookingsController.exportBookings);

// Vendor marşrutları (Yalnız Vendor və SuperAdmin)
router.get('/vendor/bookings', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'ACCOUNTANT', 'GUIDE'), bookingsController.getVendorBookings);
router.get('/vendor/stats', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'ACCOUNTANT'), bookingsController.getVendorStats);
router.get('/vendor/bookings/:id/cancel-preview', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), bookingsController.getVendorBookingCancelPreview);
router.get('/vendor/bookings/:id', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'ACCOUNTANT', 'GUIDE'), bookingsController.getVendorBookingById);
router.get('/vendor/roster/:tourId', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'GUIDE'), bookingsController.getVendorRoster);
router.get('/vendor/roster/:tourId/export', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'GUIDE'), bookingsController.exportVendorRoster);
router.post('/vendor/check-in', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'GUIDE'), bookingsController.checkIn);
router.post('/vendor/board/:id', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'GUIDE'), bookingsController.boardPassenger);
router.post('/vendor/undo-board/:id', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'GUIDE'), bookingsController.undoBoardPassenger);
router.patch('/vendor/check-in/toggle/:id', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'GUIDE'), bookingsController.toggleCheckIn);
router.post('/vendor/bulk-checkin', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'GUIDE'), bookingsController.bulkCheckIn);
router.get('/vendor/export', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'ACCOUNTANT'), bookingsController.exportVendorBookings);

// Bələdçi və Manifest Portalı marşrutları (Yalnız Vendor heyəti və SuperAdmin)
router.get('/guide/tours', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'GUIDE'), bookingsController.getGuideTours);
router.get('/guide/staff', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), bookingsController.getCompanyGuides);
router.patch('/guide/tours/:tourId/assign', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), bookingsController.assignGuideToTour);
router.get('/guide/manifest/:tourId', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'GUIDE'), bookingsController.getGuideManifest);
router.get('/guide/manifest/:tourId/export', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'GUIDE'), bookingsController.exportGuideManifest);
router.post('/guide/scan-checkin', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'GUIDE'), bookingsController.scanQrCheckIn);
router.post('/guide/board/:id', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'GUIDE'), bookingsController.boardGuidePassenger);
router.post('/guide/undo-board/:id', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'GUIDE'), bookingsController.undoGuideBoardPassenger);
router.patch('/guide/toggle-checkin/:id', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'GUIDE'), bookingsController.toggleGuideCheckIn);
router.post('/guide/bulk-checkin', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'GUIDE'), bookingsController.bulkCheckIn);
router.post('/guide/sync-offline', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'GUIDE'), bookingsController.syncOfflineCheckIns);

// WhatsApp təkrar göndəriş marşrutları (Yalnız Vendor və SuperAdmin)
router.post('/notifications/whatsapp/resend/:id', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), bookingsController.sendBookingWhatsApp);
router.post('/notifications/whatsapp/balance-reminder/:id', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'ACCOUNTANT'), bookingsController.sendBalanceReminderWhatsApp);

// Pasport sənədlərinin qorunmuş şəkildə endirilməsi marşrutu (Sahibi / Vendor / SuperAdmin)
router.get('/:id/documents/:fileId', authMiddleware(), bookingsController.downloadDocument);

// Rezervasiyanın dinamik cərimə ilə ləğv edilməsi (Həm POST, həm PATCH dəstəyi)
router.post('/:id/cancel', authMiddleware(), bookingsController.cancel);
router.patch('/:id/cancel', authMiddleware(), bookingsController.cancel);

// Ümumi siyahı (Yalnız Admin və Vendor)
router.get('/', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER', 'ACCOUNTANT'), bookingsController.getAll);

// Rezervasiya detalları (Autentifikasiya sahibliyi VƏ YA etibarlı balanceToken tələb olunur)
router.get('/:id', authMiddleware({ isPublic: true }), bookingsController.getById);

export default router;
