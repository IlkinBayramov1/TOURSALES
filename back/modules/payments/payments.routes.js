import express from 'express';
import { paymentsController } from './payments.controller.js';
import { authMiddleware } from '../auth/auth.middleware.js';
import { publicWriteRateLimiter } from '../../middlewares/rate-limiter.middleware.js';

const router = express.Router();

// Dəstəklənən ödəniş provayderləri siyahısı (Public)
router.get('/providers', paymentsController.getProviders);

// Kart BIN Aşkarlanması və Taksit Hesablanması (Public)
router.post('/detect-bin', publicWriteRateLimiter, paymentsController.detectBin);

// Qalıq Ödəniş Detalları (Token və ya səlahiyyətli hesab tələb olunur)
router.get('/balance-info/:bookingId', authMiddleware({ isPublic: true }), paymentsController.getBalanceInfo);

// Qalıq Məbləğin Ödənilməsi (Token və ya səlahiyyətli hesab tələb olunur)
router.post('/pay-balance', publicWriteRateLimiter, authMiddleware({ isPublic: true }), paymentsController.payBalance);
router.post('/pay-balance/:bookingId', publicWriteRateLimiter, authMiddleware({ isPublic: true }), paymentsController.payBalance);

// Ödəniş başlatma (Autentifikasiyalı və ya qonaq üçün public token ilə)
router.post('/initiate', publicWriteRateLimiter, authMiddleware({ isPublic: true }), paymentsController.initiatePayment);
router.post('/init', publicWriteRateLimiter, authMiddleware({ isPublic: true }), paymentsController.initiatePayment);

// Test / Dev Ödəniş Simulyatoru (Autentifikasiya mütləqdir, production-da tam bloklanır)
router.post('/simulate-success', authMiddleware(), paymentsController.simulateSuccess);

// Bank Webhook-ları (Hər bir bank provayderi HMAC-SHA256 imzası ilə doğrulanır)
router.post('/webhook/:provider', paymentsController.handleWebhook);

export default router;
