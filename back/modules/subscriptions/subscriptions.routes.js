import express from 'express';
import { subscriptionsController } from './subscriptions.controller.js';
import { authMiddleware } from '../auth/auth.middleware.js';
import { roleMiddleware } from '../../middlewares/role.middleware.js';
import { requireAgencyRole } from '../../middlewares/agency-role.middleware.js';
import { ROLES } from '../../config/constants.js';

const router = express.Router();

// Bütün abunəlik marşrutları üçün autentifikasiya vacibdir
router.use(authMiddleware());

// Planların siyahısı (Vendor & SuperAdmin)
router.get('/', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), subscriptionsController.getAllPlans);
router.get('/plans', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), subscriptionsController.getAllPlans);

// Vendor Abunəlik Marşrutları (Vendor & SuperAdmin)
router.get('/current', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), subscriptionsController.getCurrentSubscription);
router.post('/change-plan', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER'), subscriptionsController.changePlan);
router.get('/payments', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), subscriptionsController.getBillingHistory);
router.patch('/payments/:paymentId/proof', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'ACCOUNTANT'), subscriptionsController.uploadPaymentProof);
router.post('/payments/:paymentId/cancel', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'ACCOUNTANT'), subscriptionsController.cancelPendingPayment);
router.get('/invoice/:paymentId', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), subscriptionsController.getInvoiceDetails);
router.patch('/auto-renewal', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER'), subscriptionsController.toggleAutoRenewal);

// SuperAdmin idarəetmə marşrutları
router.post('/', roleMiddleware(ROLES.SUPERADMIN), subscriptionsController.createPlan);
router.post('/plans', roleMiddleware(ROLES.SUPERADMIN), subscriptionsController.createPlan);
router.put('/plans/:id', roleMiddleware(ROLES.SUPERADMIN), subscriptionsController.updatePlan);
router.patch('/plans/:id/toggle-active', roleMiddleware(ROLES.SUPERADMIN), subscriptionsController.togglePlanActive);
router.delete('/plans/:id', roleMiddleware(ROLES.SUPERADMIN), subscriptionsController.deletePlan);
router.get('/subscribers', roleMiddleware(ROLES.SUPERADMIN), subscriptionsController.getSubscribers);
router.get('/subscribers/export', roleMiddleware(ROLES.SUPERADMIN), subscriptionsController.exportSubscribers);
router.get('/admin/invoices', roleMiddleware(ROLES.SUPERADMIN), subscriptionsController.getAdminInvoices);
router.post('/admin/assign-plan', roleMiddleware(ROLES.SUPERADMIN), subscriptionsController.assignCompanyPlan);
router.post('/renewals/trigger', roleMiddleware(ROLES.SUPERADMIN), subscriptionsController.triggerAutoRenewals);
router.post('/payments/:paymentId/confirm', roleMiddleware(ROLES.SUPERADMIN), subscriptionsController.confirmPendingPayment);
router.post('/payments/:paymentId/reject', roleMiddleware(ROLES.SUPERADMIN), subscriptionsController.rejectPendingPayment);

// Admin Portal uyğunluq aliasları (/subscriptions/:id)
router.put('/:id', roleMiddleware(ROLES.SUPERADMIN), subscriptionsController.updatePlan);
router.delete('/:id', roleMiddleware(ROLES.SUPERADMIN), subscriptionsController.deletePlan);

export default router;
