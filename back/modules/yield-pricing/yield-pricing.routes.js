import { Router } from 'express';
import { yieldPricingController } from './yield-pricing.controller.js';
import { authMiddleware } from '../../middlewares/auth.middleware.js';
import { roleMiddleware } from '../../middlewares/role.middleware.js';
import { requireAgencyRole } from '../../middlewares/agency-role.middleware.js';
import { ROLES } from '../../config/constants.js';

const router = Router();

// Public tour dynamic price evaluation (read-only, no DB writes)
router.get('/tours/:tourId', yieldPricingController.getTourPrice);

// Vendor / SuperAdmin protected yield rules management
router.put(
  '/tours/:tourId/rules',
  authMiddleware(),
  roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN),
  requireAgencyRole('OWNER', 'MANAGER'),
  yieldPricingController.updateTourRules
);
router.get(
  '/company/overview',
  authMiddleware(),
  roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN),
  yieldPricingController.getCompanyOverview
);

export default router;
