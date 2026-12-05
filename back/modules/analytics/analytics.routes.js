import { Router } from 'express';
import { analyticsController } from './analytics.controller.js';
import { authMiddleware } from '../../middlewares/auth.middleware.js';
import { roleMiddleware } from '../../middlewares/role.middleware.js';
import { ROLES } from '../../config/constants.js';

const router = Router();

// Bütün analitika marşrutları yalnız autentifikasiyalı Vendor və SuperAdmin üçün əlçatandır
router.use(authMiddleware());
router.use(roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN));

router.get('/heatmap', analyticsController.getSalesHeatmap);
router.get('/profitability', analyticsController.getRouteProfitability);
router.get('/retention', analyticsController.getCustomerRetention);
router.get('/revenue-trend', analyticsController.getRevenueTrend);
router.get('/yield-logs', analyticsController.getYieldLogs);

export default router;
