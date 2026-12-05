import express from 'express';
import customToursController from './custom-tours.controller.js';
import { authMiddleware } from '../auth/auth.middleware.js';
import { roleMiddleware } from '../../middlewares/role.middleware.js';
import { ROLES } from '../../config/constants.js';

const router = express.Router();

// 1. Real-time Price Estimation Calculator (public)
router.post('/estimate', customToursController.calculateEstimate);

// Bütün qalan fərdi tur və tender marşrutları üçün autentifikasiya məcburidir
router.use(authMiddleware());

// 2. Customer Custom Tour Requests
router.post('/requests', customToursController.createRequest);
router.get('/my-requests', customToursController.getMyRequests);
router.post('/requests/:id/cancel', customToursController.cancelRequest);

// 3. Vendor Tender Board, Stats & Bidding (yalnız Vendor və SuperAdmin)
router.get('/vendor/tender-board', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), customToursController.getTenderBoard);
router.get('/tenders', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), customToursController.getTenderBoard);

router.get('/vendor/stats', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), customToursController.getVendorStats);
router.get('/tenders/stats', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), customToursController.getVendorStats);

router.get('/vendor/my-bids', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), customToursController.getMyBids);
router.get('/tenders/my-bids', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), customToursController.getMyBids);

router.post('/requests/:id/bids', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), customToursController.submitBid);
router.post('/tenders/:id/bid', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), customToursController.submitBid);
router.post('/tenders/:id/bids', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), customToursController.submitBid);

// 4. Bids Edit & Withdraw (yalnız Vendor və SuperAdmin)
router.put('/bids/:bidId', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), customToursController.updateBid);
router.put('/tenders/bids/:bidId', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), customToursController.updateBid);
router.delete('/bids/:bidId', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), customToursController.withdrawBid);
router.delete('/tenders/bids/:bidId', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), customToursController.withdrawBid);

// 5. Single request/tender details (Parameterized :id MUST come AFTER all static sub-paths)
router.get('/requests/:id', customToursController.getRequestDetails);
router.get('/tenders/:id', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), customToursController.getRequestDetails);

// 6. Winning Bid Acceptance & Checkout Booking (Sorğu sahibi müştəri)
router.post('/bids/:bidId/accept', customToursController.acceptBid);
router.post('/bids/:bidId/checkout', customToursController.checkoutBooking);

export default router;
