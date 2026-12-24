import express from 'express';
import { financeController } from './finance.controller.js';
import { authMiddleware } from '../auth/auth.middleware.js';
import { roleMiddleware } from '../../middlewares/role.middleware.js';
import { requireAgencyRole } from '../../middlewares/agency-role.middleware.js';
import { ROLES } from '../../config/constants.js';

const router = express.Router();

// Bütün maliyyə marşrutları üçün autentifikasiya məcburidir
router.use(authMiddleware());

// Platforma bank rekvizitləri (Qaimə/köçürmə üçün bütün autentifikasiyalı istifadəçilər)
router.get('/platform-bank-details', financeController.getPlatformBankDetails);

// Balans məlumatları, artım və çıxarış tələbləri (Vendor & SuperAdmin)
router.get('/balance', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), financeController.getBalances);
router.post('/payout', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'ACCOUNTANT'), financeController.requestPayout);
router.post('/wallet/topup', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'ACCOUNTANT'), financeController.topUpWallet);

// Vendor Paneli üçün spesifik marşrutlar
router.get('/vendor/overview', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), financeController.getVendorOverview);
router.get('/vendor/transactions', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), financeController.getVendorTransactions);
router.get('/vendor/payouts', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), financeController.getVendorPayouts);
router.post('/vendor/payout-request', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'ACCOUNTANT'), financeController.requestPayout);
router.post('/vendor/payouts/:payoutId/cancel', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'ACCOUNTANT'), financeController.cancelPayout);
router.post('/vendor/wallet/topup', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'ACCOUNTANT'), financeController.topUpWallet);
router.get('/vendor/escrow-details', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), financeController.getVendorEscrowDetails);
router.put('/vendor/bank-details', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), requireAgencyRole('OWNER', 'ACCOUNTANT'), financeController.updateBankDetails);
router.get('/vendor/export', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), financeController.exportTransactions);

// Tranzaksiyalar və Excel ixracı (Vendor və SuperAdmin)
router.get('/transactions', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), financeController.getTransactions);
router.get('/transactions/export', roleMiddleware(ROLES.VENDOR, ROLES.SUPERADMIN), financeController.exportTransactions);

// SuperAdmin Platforma Maliyyə, Baş Kitab (Ledger) və Payout marşrutları
router.get('/stats', roleMiddleware(ROLES.SUPERADMIN), financeController.getPlatformStats);
router.get('/ledger', roleMiddleware(ROLES.SUPERADMIN), financeController.getLedger);
router.get('/ledger/audit', roleMiddleware(ROLES.SUPERADMIN), financeController.getLedgerAudit);
router.get('/payouts', roleMiddleware(ROLES.SUPERADMIN), financeController.getAllPayouts);
router.patch('/payouts/:payoutId', roleMiddleware(ROLES.SUPERADMIN), financeController.processPayout);
router.post('/payouts/:id/approve', roleMiddleware(ROLES.SUPERADMIN), financeController.approvePayout);
router.post('/payouts/:id/reject', roleMiddleware(ROLES.SUPERADMIN), financeController.rejectPayout);

// Azərbaycan e-Qaimə XML və Rəsmi Kommersiya Fakturası (controller səviyyəsində mülkiyyət yoxlamalı)
router.get('/invoices/:bookingId/eqaime', financeController.getEQaimeXML);
router.get('/invoices/:bookingId/pdf', financeController.getInvoicePDF);

export default router;
