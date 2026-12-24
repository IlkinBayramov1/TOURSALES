import { asyncHandler } from '../../core/utils.js';
import { financeService } from './finance.service.js';
import { taxEngine } from './tax.engine.js';
import { ledgerService } from './ledger.service.js';
import PDFGenerator from '../../utils/pdf-generator.js';
import prisma from '../../config/db.js';
import ApiError from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';
import { resolveCompanyPlan, getPlanEntitlements } from '../subscriptions/plan.helper.js';

const resolveScopedCompanyId = (req) => {
  if (req.user.role === ROLES.SUPERADMIN) {
    return req.query.companyId || req.user.companyId || null;
  }
  return req.user.companyId || null;
};

const verifyBookingInvoiceAccess = (user, booking) => {
  if (user.role === ROLES.SUPERADMIN) return true;
  if (user.role === ROLES.VENDOR) {
    return Boolean(user.companyId && booking.companyId === user.companyId);
  }
  return Boolean(
    user.email &&
    booking.contactEmail &&
    user.email.toLowerCase() === booking.contactEmail.toLowerCase()
  );
};

class FinanceController {
  getBalances = asyncHandler(async (req, res) => {
    const companyId = resolveScopedCompanyId(req);
    if (!companyId) {
      throw ApiError.badRequest('Bu istifadəçiyə bağlı hər hansı şirkət yoxdur.');
    }
    const result = await financeService.getBalances(companyId);
    return res.json({ status: 'success', msg: 'Balans məlumatları gətirildi', data: result });
  });

  getTransactions = asyncHandler(async (req, res) => {
    const companyId = req.user.role === ROLES.SUPERADMIN ? (req.query.companyId || null) : req.user.companyId;
    if (req.user.role !== ROLES.SUPERADMIN && !companyId) {
      throw ApiError.badRequest('Şirkət ID təyin edilməyib.');
    }
    const result = await financeService.getTransactions(req.query, companyId);
    return res.json({ status: 'success', msg: 'Tranzaksiyalar gətirildi', data: result });
  });

  requestPayout = asyncHandler(async (req, res) => {
    if (!req.user.companyId) {
      throw ApiError.badRequest('Yalnız vendor şirkətləri pul çıxarışı tələb edə bilər.');
    }
    const { amount, bankAccount } = req.body;
    if (!amount || !bankAccount) throw ApiError.badRequest('Məbləğ və Bank hesabı daxil edilməlidir.');
    const result = await financeService.requestPayout(req.user.companyId, amount, bankAccount);
    return res.status(201).json({ status: 'success', msg: 'Çıxarış sorğusu yaradıldı', data: result });
  });

  processPayout = asyncHandler(async (req, res) => {
    const { payoutId } = req.params;
    const { status, reason } = req.body;
    if (!status) throw ApiError.badRequest('Status daxil edilməlidir.');
    const result = await financeService.processPayout(payoutId, status, reason);
    return res.json({ status: 'success', msg: 'Çıxarış sorğusu emal edildi', data: result });
  });

  approvePayout = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const result = await financeService.processPayout(id, 'Completed');
    return res.json({ status: 'success', msg: 'Çıxarış sorğusu təsdiqləndi', data: result });
  });

  rejectPayout = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { reason } = req.body || {};
    const result = await financeService.processPayout(id, 'Failed', reason);
    return res.json({ status: 'success', msg: 'Çıxarış sorğusu rədd edildi', data: result });
  });

  getAllPayouts = asyncHandler(async (req, res) => {
    const result = await financeService.getAllPayouts(req.query);
    return res.json({ status: 'success', msg: 'Bütün çıxarış sorğuları gətirildi', data: result });
  });

  getPlatformStats = asyncHandler(async (req, res) => {
    const result = await financeService.getPlatformStats();
    return res.json({ status: 'success', msg: 'Platforma maliyyə statistikası gətirildi', data: result });
  });

  getLedger = asyncHandler(async (req, res) => {
    const { items, meta } = await ledgerService.getLedgerEntries(req.query);
    return res.json({
      status: 'success',
      msg: 'Baş kitab (Ledger) qeydləri gətirildi',
      data: items,
      meta
    });
  });

  exportTransactions = asyncHandler(async (req, res) => {
    const companyId = req.user.role === ROLES.SUPERADMIN ? (req.query.companyId || null) : req.user.companyId;
    if (req.user.role !== ROLES.SUPERADMIN && !companyId) {
      throw ApiError.badRequest('Şirkət ID təyin edilməyib.');
    }
    const buffer = await financeService.exportTransactionsToExcel(req.query, companyId);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=transactions.xlsx');
    return res.send(buffer);
  });

  // Azərbaycan DVX e-Qaimə XML Generator (mülkiyyət və rol yoxlamalı)
  getEQaimeXML = asyncHandler(async (req, res) => {
    const { bookingId } = req.params;
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { tour: true, company: { include: { plan: true } } }
    });
    if (!booking || booking.deletedAt) {
      throw ApiError.notFound('Rezervasiya tapılmadı.');
    }
    if (!verifyBookingInvoiceAccess(req.user, booking)) {
      throw ApiError.forbidden('Bu rezervasiyanın e-Qaimə sənədinə giriş icazəniz yoxdur.');
    }

    if (req.user.role !== ROLES.SUPERADMIN) {
      const plan = await resolveCompanyPlan(booking.company);
      const entitlements = getPlanEntitlements(plan);
      if (!entitlements.canExportEQaime) {
        throw ApiError.forbidden('Avtomatlaşdırılmış e-Qaimə XML ixracı Biznes (99 AZN) və Korporativ (149 AZN) planlarında aktivdir.');
      }
    }

    const result = await taxEngine.generateInvoiceForBooking(bookingId, booking);
    return res.json({
      status: 'success',
      msg: 'e-Qaimə XML sənədi uğurla generasiya edildi',
      data: result
    });
  });

  // Kommersiya Faktura PDF Endirilməsi (mülkiyyət yoxlamalı və tour daxil)
  getInvoicePDF = asyncHandler(async (req, res) => {
    const { bookingId } = req.params;
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { company: true, tour: true }
    });
    if (!booking || booking.deletedAt) {
      throw ApiError.notFound('Rezervasiya tapılmadı.');
    }
    if (!verifyBookingInvoiceAccess(req.user, booking)) {
      throw ApiError.forbidden('Bu rezervasiyanın fakturasına giriş icazəniz yoxdur.');
    }

    const pdfBuffer = await PDFGenerator.generateInvoicePDF(booking, booking.company);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=invoice-${booking.id}.pdf`);
    return res.send(pdfBuffer);
  });

  // İkiqat Yazılışlı Maliyyə Baş Kitabı (Ledger) Auditi (SuperAdmin)
  getLedgerAudit = asyncHandler(async (req, res) => {
    const companyId = req.query.companyId || null;
    const result = await ledgerService.getAuditEntries(companyId);
    return res.json({
      status: 'success',
      msg: 'Maliyyə auditi qeydləri gətirildi',
      data: result
    });
  });

  // --- VENDOR ENDPOINTS ---

  getVendorOverview = asyncHandler(async (req, res) => {
    const companyId = resolveScopedCompanyId(req);
    if (!companyId) throw ApiError.badRequest('Şirkət ID təyin edilməyib.');

    const result = await financeService.getVendorOverview(companyId);
    return res.json({ status: 'success', msg: 'Maliyyə icmalı gətirildi', data: result });
  });

  getVendorTransactions = asyncHandler(async (req, res) => {
    const companyId = resolveScopedCompanyId(req);
    if (!companyId) throw ApiError.badRequest('Şirkət ID təyin edilməyib.');

    const result = await financeService.getVendorTransactions(companyId, req.query);
    return res.json({ status: 'success', msg: 'Maliyyə əməliyyatları gətirildi', data: result });
  });

  getVendorPayouts = asyncHandler(async (req, res) => {
    const companyId = resolveScopedCompanyId(req);
    if (!companyId) throw ApiError.badRequest('Şirkət ID təyin edilməyib.');

    const result = await financeService.getVendorPayouts(companyId);
    return res.json({ status: 'success', msg: 'Çıxarış sorğuları gətirildi', data: result });
  });

  cancelPayout = asyncHandler(async (req, res) => {
    const companyId = req.user.companyId;
    if (!companyId) throw ApiError.badRequest('Yalnız şirkət istifadəçiləri çıxarışı ləğv edə bilər.');

    const { payoutId } = req.params;
    if (!payoutId) throw ApiError.badRequest('Payout ID daxil edilməlidir.');

    const result = await financeService.cancelPayout(companyId, payoutId);
    return res.json({ status: 'success', msg: result.message, data: result });
  });

  getVendorEscrowDetails = asyncHandler(async (req, res) => {
    const companyId = resolveScopedCompanyId(req);
    if (!companyId) throw ApiError.badRequest('Şirkət ID təyin edilməyib.');

    const result = await financeService.getVendorEscrowDetails(companyId);
    return res.json({ status: 'success', msg: 'Gözləmədəki balans tərkibi gətirildi', data: result });
  });

  updateBankDetails = asyncHandler(async (req, res) => {
    const companyId = req.user.companyId;
    if (!companyId) throw ApiError.badRequest('Şirkət ID təyin edilməyib.');

    const result = await financeService.updateBankDetails(companyId, req.body);
    return res.json({ status: 'success', msg: 'Bank rekvizitləri uğurla yeniləndi', data: result });
  });

  getPlatformBankDetails = asyncHandler(async (_req, res) => {
    const result = financeService.getPlatformBankDetails();
    return res.json({
      status: 'success',
      msg: 'Platforma bank rekvizitləri gətirildi',
      data: result
    });
  });

  topUpWallet = asyncHandler(async (req, res) => {
    const companyId =
      req.user.role === ROLES.SUPERADMIN
        ? req.body?.companyId || req.query.companyId || req.user.companyId || null
        : req.user.companyId;
    if (!companyId) {
      throw ApiError.badRequest('Şirkət ID təyin edilməyib.');
    }
    const result = await financeService.topUpWallet(companyId, req.body);
    return res.status(result.balanceCredited ? 200 : 201).json({
      status: 'success',
      msg: result.message,
      data: result
    });
  });
}

export const financeController = new FinanceController();
export default financeController;
