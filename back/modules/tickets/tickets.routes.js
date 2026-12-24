import express from 'express';
import ticketsController from './tickets.controller.js';
import { authMiddleware } from '../auth/auth.middleware.js';
import { roleMiddleware } from '../../middlewares/role.middleware.js';
import { requireAgencyRole } from '../../middlewares/agency-role.middleware.js';
import { ROLES, ADMIN_STAFF_ROLES } from '../../config/constants.js';

const router = express.Router();

// Bütün dəstək bileti marşrutları üçün autentifikasiya məcburidir
router.use(authMiddleware());

// 0. Metadata (Şöbələr, Statuslar, SLA qaydaları)
router.get('/meta', ticketsController.getMeta);

// 1. Root route: GET /api/v1/tickets
// Rol əsaslı avtomatik yönləndirmə: Support Staff -> getAllTicketsAdmin, Vendor -> getVendorTickets, User -> getMyTickets
router.get('/', ticketsController.getTicketsRoot);

// 2. Create ticket (authenticated)
router.post('/', ticketsController.createTicket);

// 3. Explicit routes by role (parameterized :id-dən ƏVVƏL)
router.get('/my', ticketsController.getMyTickets);
router.get('/vendor/context', roleMiddleware(ROLES.VENDOR, ...ADMIN_STAFF_ROLES), requireAgencyRole('OWNER', 'MANAGER', 'ACCOUNTANT'), ticketsController.getVendorContext);
router.get('/vendor', roleMiddleware(ROLES.VENDOR, ...ADMIN_STAFF_ROLES), requireAgencyRole('OWNER', 'MANAGER', 'ACCOUNTANT'), ticketsController.getVendorTickets);

router.get('/admin/all', roleMiddleware(...ADMIN_STAFF_ROLES), ticketsController.getAllTicketsAdmin);
router.get('/admin/reports', roleMiddleware(...ADMIN_STAFF_ROLES), ticketsController.getAdminReports);
router.get('/admin/settings', roleMiddleware(...ADMIN_STAFF_ROLES), ticketsController.getAdminSettings);
router.put('/admin/settings', roleMiddleware(ROLES.SUPERADMIN), ticketsController.updateAdminSettings);
router.get('/admin/staff', roleMiddleware(...ADMIN_STAFF_ROLES), ticketsController.listSupportStaff);
router.post('/admin/staff', roleMiddleware(ROLES.SUPERADMIN), ticketsController.createSupportStaff);
router.patch('/admin/staff/:id', roleMiddleware(ROLES.SUPERADMIN), ticketsController.updateSupportStaff);
router.get('/admin/canned-responses', roleMiddleware(...ADMIN_STAFF_ROLES), ticketsController.listCannedResponses);
router.post('/admin/canned-responses', roleMiddleware(ROLES.SUPERADMIN), ticketsController.createCannedResponse);
router.delete('/admin/canned-responses/:id', roleMiddleware(ROLES.SUPERADMIN), ticketsController.deleteCannedResponse);
router.get('/admin', roleMiddleware(...ADMIN_STAFF_ROLES), ticketsController.getAllTicketsAdmin);

// Agentlik balans dondurma (Yalnız SuperAdmin)
router.post('/companies/:companyId/freeze-funds', roleMiddleware(ROLES.SUPERADMIN), ticketsController.freezeCompanyFunds);
router.post('/companies/:companyId/unfreeze-funds', roleMiddleware(ROLES.SUPERADMIN), ticketsController.unfreezeCompanyFunds);

// 4. Ticket details, claim, read, rate, assign, department, priority, merge, ask-agency, refund & reply
router.get('/:id', ticketsController.getTicketDetails);
router.post('/:id/claim', roleMiddleware(...ADMIN_STAFF_ROLES), ticketsController.claimTicket);
router.patch('/:id/assign', roleMiddleware(ROLES.SUPERADMIN, ROLES.SUPPORT_LEAD), ticketsController.assignTicket);
router.patch('/:id/department', roleMiddleware(...ADMIN_STAFF_ROLES), ticketsController.changeDepartment);
router.patch('/:id/priority', roleMiddleware(...ADMIN_STAFF_ROLES), ticketsController.changePriority);
router.post('/:id/merge', roleMiddleware(ROLES.SUPERADMIN, ROLES.SUPPORT_LEAD), ticketsController.mergeTickets);
router.post('/:id/ask-agency', roleMiddleware(...ADMIN_STAFF_ROLES), ticketsController.askAgency);
router.post('/:id/refund/propose', roleMiddleware(...ADMIN_STAFF_ROLES), ticketsController.proposeRefund);
router.post('/:id/refund/approve', roleMiddleware(ROLES.SUPERADMIN, ROLES.SUPPORT_LEAD), ticketsController.approveRefund);
router.post('/:id/refund/transfer-proof', roleMiddleware(ROLES.SUPERADMIN), ticketsController.transferRefundProof);

router.post('/:id/read', ticketsController.markAsRead);
router.post('/:id/rate', ticketsController.rateTicket);
router.post('/:id/reply', ticketsController.replyTicket);

// 5. Update status / close (accept PUT, PATCH /:id, and PATCH /:id/status)
router.put('/:id', ticketsController.updateTicketStatus);
router.patch('/:id', ticketsController.updateTicketStatus);
router.patch('/:id/status', ticketsController.updateTicketStatus);

// 6. Escalate to Admin
router.post('/:id/escalate', ticketsController.escalateToAdmin);

export default router;
