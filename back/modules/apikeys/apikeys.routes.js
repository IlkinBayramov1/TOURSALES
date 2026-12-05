import express from 'express';
import { apiKeysController } from './apikeys.controller.js';
import { authMiddleware } from '../auth/auth.middleware.js';
import { roleMiddleware } from '../../middlewares/role.middleware.js';
import { requireAgencyRole } from '../../middlewares/agency-role.middleware.js';
import { ROLES } from '../../config/constants.js';

const router = express.Router();

// Bütün API açar marşrutları üçün autentifikasiya və Vendor/SuperAdmin rolu tələb olunur
router.use(authMiddleware());
router.use(roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN));

// Stats (OWNER & ACCOUNTANT oxuma icazəsi)
router.get('/stats', requireAgencyRole('OWNER', 'ACCOUNTANT'), apiKeysController.getStats);

// Keys CRUD & Əməliyyatlar (oxuma: OWNER/ACCOUNTANT, yazma/ləğv/yeniləmə: yalnız OWNER)
router.get('/', requireAgencyRole('OWNER', 'ACCOUNTANT'), apiKeysController.getKeys);
router.post('/', requireAgencyRole('OWNER'), apiKeysController.createKey);
router.patch('/:id', requireAgencyRole('OWNER'), apiKeysController.updateKey);
router.patch('/:id/revoke', requireAgencyRole('OWNER'), apiKeysController.revokeKey);
router.post('/:id/regenerate', requireAgencyRole('OWNER'), apiKeysController.regenerateKey);
router.delete('/:id', requireAgencyRole('OWNER'), apiKeysController.deleteKey);

// Canlı API Test & Simulyasiya Sorğusu (yalnız OWNER)
router.post('/simulate', requireAgencyRole('OWNER'), apiKeysController.simulateRequest);

// Webhooks CRUD & Sınaq
router.get('/webhooks/all', requireAgencyRole('OWNER', 'ACCOUNTANT'), apiKeysController.getWebhooks);
router.post('/webhooks', requireAgencyRole('OWNER'), apiKeysController.createWebhook);
router.patch('/webhooks/:id', requireAgencyRole('OWNER'), apiKeysController.updateWebhook);
router.post('/webhooks/:id/test', requireAgencyRole('OWNER'), apiKeysController.testWebhook);
router.delete('/webhooks/:id', requireAgencyRole('OWNER'), apiKeysController.deleteWebhook);

export default router;
