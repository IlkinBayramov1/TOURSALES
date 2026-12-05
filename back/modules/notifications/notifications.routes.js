import express from 'express';
import notificationsController from './notifications.controller.js';
import { authMiddleware } from '../auth/auth.middleware.js';
import { roleMiddleware } from '../../middlewares/role.middleware.js';
import { ROLES } from '../../config/constants.js';

const router = express.Router();

router.post(
  '/send',
  authMiddleware(),
  roleMiddleware(ROLES.SUPERADMIN, ROLES.VENDOR),
  notificationsController.sendNotification
);

export default router;
