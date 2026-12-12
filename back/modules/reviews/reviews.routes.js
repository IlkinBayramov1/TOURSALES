import express from 'express';
import { reviewsController } from './reviews.controller.js';
import { authMiddleware } from '../auth/auth.middleware.js';
import { roleMiddleware } from '../../middlewares/role.middleware.js';
import { ROLES } from '../../config/constants.js';

const router = express.Router();

// Tura aid rəyləri görmək hər kəsə açıqdır
router.get('/tour/:tourId', reviewsController.getTourReviews);
router.get('/tour/:tourId/eligibility', authMiddleware({ isPublic: true }), reviewsController.getEligibility);

// Aşağıdakı marşrutlar üçün autentifikasiya vacibdir
router.use(authMiddleware());

// Müştərilər və istifadəçilər turlar üçün rəy yaza bilərlər
router.post('/', reviewsController.create);

// Vendor-lar öz müştəri məmnuniyyəti indeksini görə bilərlər
router.get('/satisfaction-index', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), reviewsController.getMySatisfactionIndex);

// SuperAdmin rəy moderasiyası (rəyin silinməsi)
router.delete('/:id', roleMiddleware(ROLES.SUPERADMIN), reviewsController.deleteReview);

export default router;
