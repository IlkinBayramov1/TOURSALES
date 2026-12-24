import { asyncHandler } from '../../core/utils.js';
import { subscriptionsService } from './subscriptions.service.js';
import ApiError from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';

const resolveCompanyId = (req) => {
  if (req.user.role === ROLES.SUPERADMIN) {
    return req.query.companyId || req.body?.companyId || req.user.companyId || null;
  }
  return req.user.companyId || null;
};

class SubscriptionsController {
  getAllPlans = asyncHandler(async (req, res) => {
    const includeArchived =
      req.user?.role === ROLES.SUPERADMIN && String(req.query.includeArchived) === 'true';
    const plans = await subscriptionsService.getAllPlans({ includeArchived });
    return res.json({
      status: 'success',
      msg: 'Abunəlik planları gətirildi.',
      data: plans
    });
  });

  createPlan = asyncHandler(async (req, res) => {
    const plan = await subscriptionsService.createPlan(req.body);
    return res.status(201).json({
      status: 'success',
      msg: 'Yeni plan yaradıldı.',
      data: plan
    });
  });

  updatePlan = asyncHandler(async (req, res) => {
    const plan = await subscriptionsService.updatePlan(req.params.id, req.body);
    return res.json({
      status: 'success',
      msg: 'Plan yeniləndi.',
      data: plan
    });
  });

  togglePlanActive = asyncHandler(async (req, res) => {
    const plan = await subscriptionsService.togglePlanActive(req.params.id, req.body?.isActive);
    return res.json({
      status: 'success',
      msg: plan.isActive ? 'Plan aktivləşdirildi.' : 'Plan arxivləşdirildi.',
      data: plan
    });
  });

  deletePlan = asyncHandler(async (req, res) => {
    const result = await subscriptionsService.deletePlan(req.params.id);
    return res.json({
      status: 'success',
      msg: 'Abunəlik planı uğurla silindi.',
      data: result
    });
  });

  getSubscribers = asyncHandler(async (req, res) => {
    const subscribers = await subscriptionsService.getSubscribers();
    return res.json({
      status: 'success',
      msg: 'Abunəçilər siyahısı gətirildi.',
      data: subscribers
    });
  });

  exportSubscribers = asyncHandler(async (req, res) => {
    const buffer = await subscriptionsService.exportSubscribersToExcel();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=subscribers.xlsx');
    return res.send(buffer);
  });

  getCurrentSubscription = asyncHandler(async (req, res) => {
    const companyId = resolveCompanyId(req);
    if (!companyId) {
      throw ApiError.badRequest('Şirkət ID tapılmadı.');
    }
    const result = await subscriptionsService.getCurrentSubscription(companyId);
    return res.json({ status: 'success', msg: 'Aktiv abunəlik gətirildi.', data: result });
  });

  getBillingHistory = asyncHandler(async (req, res) => {
    const companyId = resolveCompanyId(req);
    if (!companyId) {
      throw ApiError.badRequest('Şirkət ID tapılmadı.');
    }
    const history = await subscriptionsService.getBillingHistory(companyId);
    return res.json({ status: 'success', msg: 'Fakturalar gətirildi.', data: history });
  });

  getInvoiceDetails = asyncHandler(async (req, res) => {
    const companyId = req.user.role === ROLES.SUPERADMIN ? (req.query.companyId || null) : resolveCompanyId(req);
    const { paymentId } = req.params;
    if (!paymentId || (req.user.role !== ROLES.SUPERADMIN && !companyId)) {
      throw ApiError.badRequest('Məlumatlar tam deyil.');
    }
    const invoice = await subscriptionsService.getInvoiceDetails(companyId, paymentId);
    return res.json({ status: 'success', msg: 'Faktura detalları gətirildi.', data: invoice });
  });

  toggleAutoRenewal = asyncHandler(async (req, res) => {
    const companyId = resolveCompanyId(req);
    const { autoRenew } = req.body;
    if (!companyId) {
      throw ApiError.badRequest('Şirkət ID tapılmadı.');
    }
    const result = await subscriptionsService.toggleAutoRenewal(companyId, autoRenew);
    return res.json({ status: 'success', msg: result.message, data: result });
  });

  changePlan = asyncHandler(async (req, res) => {
    const companyId = resolveCompanyId(req);
    if (!companyId) {
      throw ApiError.badRequest('Şirkət ID tapılmadı.');
    }
    const { planId } = req.body;
    if (!planId) {
      throw ApiError.badRequest('Plan ID seçilməlidir.');
    }
    const result = await subscriptionsService.changePlan(companyId, req.body, req.user.role);
    return res.json({ status: 'success', msg: result.message, data: result });
  });

  triggerAutoRenewals = asyncHandler(async (req, res) => {
    const results = await subscriptionsService.processSubscriptionAutoRenewals();
    return res.json({
      status: 'success',
      msg: 'Abunəliklərin avtomatik yenilənmə prosesi icra olundu.',
      data: results
    });
  });

  confirmPendingPayment = asyncHandler(async (req, res) => {
    const { paymentId } = req.params;
    if (!paymentId) {
      throw ApiError.badRequest('Ödəniş ID tələb olunur.');
    }
    const result = await subscriptionsService.confirmPendingPayment(paymentId, req.user);
    return res.json({
      status: 'success',
      msg:
        result.type === 'WALLET_TOPUP'
          ? 'Balans artımı ödənişi uğurla təsdiqləndi və balans artırıldı.'
          : 'Abunəlik ödənişi uğurla təsdiqləndi və plan aktivləşdirildi.',
      data: result
    });
  });

  uploadPaymentProof = asyncHandler(async (req, res) => {
    const companyId = req.user.role === ROLES.SUPERADMIN ? (req.body?.companyId || null) : resolveCompanyId(req);
    const { paymentId } = req.params;
    if (!paymentId || (req.user.role !== ROLES.SUPERADMIN && !companyId)) {
      throw ApiError.badRequest('Faktura və şirkət məlumatları tələb olunur.');
    }
    const result = await subscriptionsService.uploadPaymentProof(companyId, paymentId, req.body, req.user);
    return res.json({
      status: 'success',
      msg: result.message,
      data: result
    });
  });

  cancelPendingPayment = asyncHandler(async (req, res) => {
    const companyId = req.user.role === ROLES.SUPERADMIN ? (req.body?.companyId || null) : resolveCompanyId(req);
    const { paymentId } = req.params;
    if (!paymentId || (req.user.role !== ROLES.SUPERADMIN && !companyId)) {
      throw ApiError.badRequest('Faktura və şirkət məlumatları tələb olunur.');
    }
    const result = await subscriptionsService.cancelPendingPayment(companyId, paymentId, req.user);
    return res.json({
      status: 'success',
      msg: result.message,
      data: result
    });
  });

  getAdminInvoices = asyncHandler(async (req, res) => {
    const result = await subscriptionsService.getAdminInvoices(req.query);
    return res.json({
      status: 'success',
      msg: 'Fakturalar siyahısı gətirildi.',
      data: result
    });
  });

  rejectPendingPayment = asyncHandler(async (req, res) => {
    const { paymentId } = req.params;
    if (!paymentId) {
      throw ApiError.badRequest('Ödəniş ID tələb olunur.');
    }
    const result = await subscriptionsService.rejectPendingPayment(paymentId, req.body?.reason, req.user);
    return res.json({
      status: 'success',
      msg: result.message,
      data: result
    });
  });

  assignCompanyPlan = asyncHandler(async (req, res) => {
    const result = await subscriptionsService.assignCompanyPlan(req.body, req.user);
    return res.json({
      status: 'success',
      msg: result.message,
      data: result
    });
  });
}

export const subscriptionsController = new SubscriptionsController();
export default subscriptionsController;
