import express from 'express';
import { teamsController } from './teams.controller.js';
import { authMiddleware } from '../auth/auth.middleware.js';
import { roleMiddleware } from '../../middlewares/role.middleware.js';
import { requireAgencyRole } from '../../middlewares/agency-role.middleware.js';
import { ROLES } from '../../config/constants.js';

const router = express.Router();

// İctimai Dəvət Linki endpointləri (Qeydiyyat / Qoşulma)
router.get('/invites/verify', teamsController.verifyInvite);
router.post('/invites/accept', teamsController.acceptInvite);

router.use(authMiddleware());
router.use(roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN));

// Heyət siyahısı, Dəvətlər və İcazələr matrisi
router.get('/members', teamsController.getTeamMembers);
router.get('/invites', requireAgencyRole('OWNER', 'MANAGER', 'ACCOUNTANT'), teamsController.getInvites);
router.get('/roles', teamsController.getPermissionsMatrix);

// Yalnız Rəhbər və Menecer üçün əməkdaş və dəvət əməliyyatları
router.post('/invite', requireAgencyRole('OWNER', 'MANAGER'), teamsController.inviteMember);
router.post('/invites/:inviteId/resend', requireAgencyRole('OWNER', 'MANAGER'), teamsController.resendInvite);
router.delete('/invites/:inviteId', requireAgencyRole('OWNER', 'MANAGER'), teamsController.revokeInvite);
router.put('/members/:id', requireAgencyRole('OWNER', 'MANAGER'), teamsController.updateMember);
router.delete('/members/:id', requireAgencyRole('OWNER', 'MANAGER'), teamsController.removeMember);
router.post('/members/:id/reset-password', requireAgencyRole('OWNER', 'MANAGER'), teamsController.resetPassword);
router.patch('/members/:id/toggle-status', requireAgencyRole('OWNER', 'MANAGER'), teamsController.toggleStatus);

// Fəaliyyət Jurnalı (Audit Log) - Rəhbər, Menecer və Mühasib üçün
router.get('/activity-logs', requireAgencyRole('OWNER', 'MANAGER', 'ACCOUNTANT'), teamsController.getActivityLogs);

export default router;
