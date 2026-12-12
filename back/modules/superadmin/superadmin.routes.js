import express from 'express';
import { superAdminController } from './superadmin.controller.js';
import { authMiddleware } from '../auth/auth.middleware.js';
import { roleMiddleware } from '../../middlewares/role.middleware.js';
import { ROLES } from '../../config/constants.js';

const router = express.Router();

// Bütün superadmin marşrutları üçün auth və SuperAdmin rolu vacibdir
router.use(authMiddleware());
router.use(roleMiddleware(ROLES.SUPERADMIN));

router.get('/dashboard', superAdminController.getDashboardStats);
router.get('/dashboard/stats', superAdminController.getDashboardStats);
router.get('/stats', superAdminController.getDashboardStats);
router.get('/audit-logs', superAdminController.getAuditLogs);
router.get('/custom-tours', superAdminController.getCustomTours);
router.get('/custom-tours/:id', superAdminController.getCustomTourById);
router.patch('/custom-tours/:id/status', superAdminController.updateCustomTourStatus);
router.get('/conversations', superAdminController.getConversations);
router.get('/tours/:id', superAdminController.getTourById);
router.get('/bookings/:id', superAdminController.getBookingById);
router.get('/', superAdminController.getDashboardStats);

export default router;
