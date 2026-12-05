import express from 'express';
import ticketsController from './tickets.controller.js';
import { authMiddleware } from '../auth/auth.middleware.js';
import { roleMiddleware } from '../../middlewares/role.middleware.js';
import { ROLES } from '../../config/constants.js';

const router = express.Router();

// Bütün dəstək bileti marşrutları üçün autentifikasiya məcburidir
router.use(authMiddleware());

// 1. Root route: GET /api/v1/tickets
// Rol əsaslı avtomatik yönləndirmə: SuperAdmin -> getAllTicketsAdmin, Vendor -> getVendorTickets, User -> getMyTickets
router.get('/', ticketsController.getTicketsRoot);

// 2. Create ticket (authenticated)
router.post('/', ticketsController.createTicket);

// 3. Explicit routes by role
router.get('/my', ticketsController.getMyTickets);
router.get('/vendor', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), ticketsController.getVendorTickets);
router.get('/admin', roleMiddleware(ROLES.SUPERADMIN), ticketsController.getAllTicketsAdmin);
router.get('/admin/all', roleMiddleware(ROLES.SUPERADMIN), ticketsController.getAllTicketsAdmin);

// 4. Ticket details and reply (participant ownership verified in service)
router.get('/:id', ticketsController.getTicketDetails);
router.post('/:id/reply', ticketsController.replyTicket);

// 5. Update status / refund (accept PUT, PATCH /:id, and PATCH /:id/status)
router.put('/:id', ticketsController.updateTicketStatus);
router.patch('/:id', ticketsController.updateTicketStatus);
router.patch('/:id/status', ticketsController.updateTicketStatus);

// 6. Escalate to Admin
router.post('/:id/escalate', ticketsController.escalateToAdmin);

export default router;
