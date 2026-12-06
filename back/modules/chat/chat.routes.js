import express from 'express';
import chatController from './chat.controller.js';
import { authMiddleware } from '../auth/auth.middleware.js';
import { roleMiddleware } from '../../middlewares/role.middleware.js';
import { ROLES } from '../../config/constants.js';

const router = express.Router();

// Bütün çat marşrutları üçün autentifikasiya məcburidir
router.use(authMiddleware());

// 1. Start or get conversation
router.post('/conversations', chatController.startOrGet);

// 2. Get my conversations (customer or vendor)
router.get('/conversations', chatController.getMyConversations);
router.get('/conversations/my', chatController.getMyConversations);

// 3. Conversation messages & CRM (participant ownership verified in service)
router.get('/conversations/:conversationId/messages', chatController.getMessages);
router.post('/conversations/:conversationId/messages', chatController.sendMessage);
router.post('/conversations/:conversationId/read', chatController.markAsRead);
router.delete('/conversations/:conversationId', chatController.deleteConversation);
router.get(
  '/conversations/:conversationId/customer',
  roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN),
  chatController.getCustomerProfile
);
router.patch(
  '/conversations/:conversationId/status',
  roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN),
  chatController.updateConversationStatus
);

// 4. Vendor Canned responses (yalnız Vendor və SuperAdmin)
router.get('/canned-responses', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), chatController.getCannedResponses);
router.post('/canned-responses', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), chatController.createCannedResponse);
router.delete('/canned-responses/:id', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), chatController.deleteCannedResponse);

export default router;
