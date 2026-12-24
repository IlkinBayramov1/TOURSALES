import express from 'express';
import chatController from './chat.controller.js';
import { authMiddleware } from '../auth/auth.middleware.js';
import { roleMiddleware } from '../../middlewares/role.middleware.js';
import { requireAgencyRole } from '../../middlewares/agency-role.middleware.js';
import { ADMIN_STAFF_ROLES, ROLES } from '../../config/constants.js';

const router = express.Router();

// Bütün çat marşrutları üçün autentifikasiya məcburidir
router.use(authMiddleware());

// Vendor üçün yalnız OWNER və MANAGER çata daxil ola bilər (GUIDE / ACCOUNTANT rədd edilir).
// USER və Admin heyəti öz rol səlahiyyətləri ilə davam edir.
const vendorChatGuard = (req, res, next) => {
  if (!req.user) {
    return next();
  }
  if (req.user.role === ROLES.VENDOR) {
    return requireAgencyRole('OWNER', 'MANAGER')(req, res, next);
  }
  return next();
};

// 1. Start or get conversation
router.post('/conversations', vendorChatGuard, chatController.startOrGet);

// 2. Get conversations & details
router.get('/conversations', vendorChatGuard, chatController.getMyConversations);
router.get('/conversations/my', vendorChatGuard, chatController.getMyConversations);
router.get('/conversations/:conversationId', vendorChatGuard, chatController.getConversationById);

// 3. Messages, support redirect, read receipt, CRM, status, delete
router.get('/conversations/:conversationId/messages', vendorChatGuard, chatController.getMessages);
router.post('/conversations/:conversationId/messages', vendorChatGuard, chatController.sendMessage);
router.post(
  '/conversations/:conversationId/redirect-support',
  roleMiddleware(ROLES.VENDOR),
  vendorChatGuard,
  chatController.redirectSupport
);
router.post('/conversations/:conversationId/read', vendorChatGuard, chatController.markAsRead);
router.delete('/conversations/:conversationId', vendorChatGuard, chatController.deleteConversation);

router.get(
  '/conversations/:conversationId/customer',
  roleMiddleware(ROLES.VENDOR, ...ADMIN_STAFF_ROLES),
  vendorChatGuard,
  chatController.getCustomerProfile
);
router.patch(
  '/conversations/:conversationId/status',
  roleMiddleware(ROLES.VENDOR, ...ADMIN_STAFF_ROLES),
  vendorChatGuard,
  chatController.updateConversationStatus
);

// 4. Vendor Canned responses (OWNER & MANAGER + Admin)
router.get(
  '/canned-responses',
  roleMiddleware(ROLES.VENDOR, ...ADMIN_STAFF_ROLES),
  vendorChatGuard,
  chatController.getCannedResponses
);
router.post(
  '/canned-responses',
  roleMiddleware(ROLES.VENDOR, ...ADMIN_STAFF_ROLES),
  vendorChatGuard,
  chatController.createCannedResponse
);
router.delete(
  '/canned-responses/:id',
  roleMiddleware(ROLES.VENDOR, ...ADMIN_STAFF_ROLES),
  vendorChatGuard,
  chatController.deleteCannedResponse
);

export default router;
