import express from 'express';
import voucherService from './voucher.service.js';
import { authMiddleware } from '../auth/auth.middleware.js';

const router = express.Router();

// GET /api/v1/vouchers/verify?token=...&bookingId=... (Must be registered BEFORE /:bookingId)
router.get('/verify', async (req, res, next) => {
  try {
    const { token, bookingId } = req.query;
    const result = await voucherService.verifyVoucherToken(token, bookingId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/vouchers/:token/verify - Backend QR Verification Endpoint
router.get('/:token/verify', async (req, res, next) => {
  try {
    const { token } = req.params;
    const { bookingId } = req.query;
    const result = await voucherService.verifyVoucherToken(token, bookingId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/vouchers/:bookingId/pdf - Download PDF Voucher (Auth OR signed token required)
router.get('/:bookingId/pdf', authMiddleware({ isPublic: true }), async (req, res, next) => {
  try {
    const { bookingId } = req.params;
    const pdfBuffer = await voucherService.generatePdfVoucher(bookingId, {
      user: req.user || null,
      token: req.query.token || null
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=voucher-${bookingId}.pdf`);
    res.send(pdfBuffer);
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/vouchers/:bookingId - Get Voucher Details & QR Token (Auth OR signed token required)
router.get('/:bookingId', authMiddleware({ isPublic: true }), async (req, res, next) => {
  try {
    const { bookingId } = req.params;
    const result = await voucherService.getVoucherDetails(bookingId, {
      user: req.user || null,
      token: req.query.token || null
    });
    res.status(200).json({ status: 'success', data: result });
  } catch (error) {
    next(error);
  }
});

export default router;
