import express from 'express';
import hotelsController from './hotels.controller.js';
import { authMiddleware } from '../auth/auth.middleware.js';
import { roleMiddleware } from '../../middlewares/role.middleware.js';
import { requireAgencyRole } from '../../middlewares/agency-role.middleware.js';
import { ROLES } from '../../config/constants.js';

const router = express.Router();

// --- 1. İctimai Axtarış və Tövsiyələr ---
router.get('/', hotelsController.searchHotels);
router.get('/recommendations/tour/:tourId', hotelsController.getTourRecommendations);

// --- 2. Rezervasiyalar və Qalıq Ödəniş ---
router.get('/bookings/my-bookings', authMiddleware(), hotelsController.getMyBookings);
router.get('/bookings/my', authMiddleware(), hotelsController.getMyBookings);
router.get('/bookings/:id/balance-info', authMiddleware({ isPublic: true }), hotelsController.getBalanceInfo);
router.post('/bookings/:id/pay-balance', authMiddleware({ isPublic: true }), hotelsController.payBalance);
router.post('/bookings/:id/cancel', authMiddleware(), hotelsController.cancelBooking);
router.patch('/bookings/:id/cancel', authMiddleware(), hotelsController.cancelBooking);
router.get('/bookings/:id', authMiddleware(), hotelsController.getBookingById);
router.post('/bookings', authMiddleware(), hotelsController.createBooking);

// --- 3. Vendor İdarəetmə Marşrutları (/:id-dən əvvəl yerləşməlidir) ---
router.get('/vendor/my-hotels', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), hotelsController.getVendorHotels);
router.post('/vendor/hotels', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), hotelsController.createHotel);
router.put('/vendor/hotels/:id', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), hotelsController.updateHotel);
router.delete('/vendor/hotels/:id', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), hotelsController.deleteHotel);
router.post('/vendor/hotels/:hotelId/rooms', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), hotelsController.createRoomType);
router.put('/vendor/hotels/:hotelId/rooms/:roomId', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), hotelsController.updateRoomType);
router.delete('/vendor/hotels/:hotelId/rooms/:roomId', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), hotelsController.deleteRoomType);
router.put('/vendor/rooms/:roomId', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), hotelsController.updateRoomType);
router.delete('/vendor/rooms/:roomId', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), hotelsController.deleteRoomType);
router.get('/vendor/rooms/:roomId/calendar', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), hotelsController.getRoomAvailabilityMatrix);
router.put('/vendor/rooms/:roomId/calendar', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), hotelsController.bulkUpdateCalendar);
router.post('/vendor/rooms/:roomId/calendar', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), hotelsController.bulkUpdateCalendar);
router.get('/vendor/bookings', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), hotelsController.getVendorBookings);

// --- 3.1 Vendor Əlavə Alias Marşrutları (Frontend və SDK uyğunluğu) ---
router.post('/', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), hotelsController.createHotel);
router.put('/:id', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), hotelsController.updateHotel);
router.delete('/:id', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), hotelsController.deleteHotel);
router.post('/:hotelId/rooms', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), hotelsController.createRoomType);
router.put('/:hotelId/rooms/:roomId', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), hotelsController.updateRoomType);
router.delete('/:hotelId/rooms/:roomId', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), hotelsController.deleteRoomType);
router.get('/:hotelId/rooms/:roomId/calendar', authMiddleware({ isPublic: true }), hotelsController.getRoomAvailabilityMatrix);
router.post('/:hotelId/rooms/:roomId/calendar/bulk', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), hotelsController.bulkUpdateCalendar);
router.put('/:hotelId/rooms/:roomId/calendar', authMiddleware(), roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'MANAGER'), hotelsController.bulkUpdateCalendar);

// --- 4. Tək Otel Detalları ---
router.get('/:id', hotelsController.getHotelDetails);

export default router;
