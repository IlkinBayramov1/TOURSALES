import { customToursService } from './custom-tours.service.js';
import { asyncHandler } from '../../core/utils.js';
import ApiError from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';

const resolveVendorCompanyId = (req) => {
  if (req.user.role === ROLES.SUPERADMIN) {
    return req.query.companyId || req.body?.companyId || req.user.companyId || null;
  }
  return req.user.companyId || null;
};

class CustomToursController {
  // POST /api/v1/custom-tours/estimate
  calculateEstimate = asyncHandler(async (req, res) => {
    const estimate = await customToursService.calculateEstimate(req.body);
    return res.status(200).json({
      success: true,
      data: estimate,
    });
  });

  // POST /api/v1/custom-tours/requests
  createRequest = asyncHandler(async (req, res) => {
    const request = await customToursService.createCustomRequest(req.user.id, req.body);
    return res.status(201).json({
      success: true,
      data: request,
    });
  });

  // GET /api/v1/custom-tours/my-requests
  getMyRequests = asyncHandler(async (req, res) => {
    const requests = await customToursService.getMyRequests(req.user.id);
    return res.status(200).json({
      success: true,
      data: requests,
    });
  });

  // GET /api/v1/custom-tours/requests/:id
  getRequestDetails = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const request = await customToursService.getRequestDetails(id, req.user);
    if (!request) {
      throw ApiError.notFound('Fərdi tur sorğusu tapılmadı.');
    }

    return res.status(200).json({
      success: true,
      data: request,
    });
  });

  // POST /api/v1/custom-tours/requests/:id/cancel
  cancelRequest = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const cancelled = await customToursService.cancelRequest(id, req.user);

    return res.status(200).json({
      success: true,
      data: cancelled,
      message: 'Fərdi tur sorğusu uğurla ləğv edildi.',
    });
  });

  // GET /api/v1/custom-tours/vendor/tender-board
  getTenderBoard = asyncHandler(async (req, res) => {
    const companyId = resolveVendorCompanyId(req);
    if (req.user.role !== ROLES.SUPERADMIN && !companyId) {
      throw ApiError.badRequest('Şirkət profili təyin edilməyib.');
    }
    const { destination, vehicleType, status } = req.query;

    const board = await customToursService.getTenderBoard(companyId, {
      destination,
      vehicleType,
      status,
    });

    return res.status(200).json({
      success: true,
      data: board,
    });
  });

  // POST /api/v1/custom-tours/requests/:id/bids
  submitBid = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const companyId = resolveVendorCompanyId(req);
    if (!companyId) {
      throw ApiError.badRequest('Təklif vermək üçün tərəfdaş şirkət tələb olunur.');
    }

    const bid = await customToursService.submitBid(companyId, id, req.body);
    return res.status(201).json({
      success: true,
      data: bid,
      message: 'Təklifiniz uğurla müştəriyə göndərildi.',
    });
  });

  // GET /api/v1/custom-tours/vendor/my-bids
  getMyBids = asyncHandler(async (req, res) => {
    const companyId = resolveVendorCompanyId(req);
    if (!companyId) {
      throw ApiError.badRequest('Şirkət təyin edilməyib.');
    }

    const bids = await customToursService.getMyBids(companyId);
    return res.status(200).json({
      success: true,
      data: bids,
    });
  });

  // GET /api/v1/custom-tours/vendor/stats
  getVendorStats = asyncHandler(async (req, res) => {
    const companyId = resolveVendorCompanyId(req);
    if (req.user.role !== ROLES.SUPERADMIN && !companyId) {
      throw ApiError.badRequest('Şirkət təyin edilməyib.');
    }
    const stats = await customToursService.getVendorTenderStats(companyId);
    return res.status(200).json({
      success: true,
      data: stats,
    });
  });

  // PUT /api/v1/custom-tours/bids/:bidId
  updateBid = asyncHandler(async (req, res) => {
    const { bidId } = req.params;
    const companyId = resolveVendorCompanyId(req);
    if (!companyId) {
      throw ApiError.badRequest('Şirkət təyin edilməyib.');
    }
    const updated = await customToursService.updateBid(companyId, bidId, req.body);
    return res.status(200).json({
      success: true,
      data: updated,
      message: 'Təklifiniz uğurla yeniləndi.',
    });
  });

  // DELETE /api/v1/custom-tours/bids/:bidId
  withdrawBid = asyncHandler(async (req, res) => {
    const { bidId } = req.params;
    const companyId = resolveVendorCompanyId(req);
    if (!companyId) {
      throw ApiError.badRequest('Şirkət təyin edilməyib.');
    }
    const result = await customToursService.withdrawBid(companyId, bidId);
    return res.status(200).json({
      success: true,
      data: result,
      message: result.message,
    });
  });

  // POST /api/v1/custom-tours/bids/:bidId/accept
  acceptBid = asyncHandler(async (req, res) => {
    const { bidId } = req.params;
    const { requestId } = req.body || {};

    const updated = await customToursService.acceptBid(requestId, bidId, req.user.id);
    return res.status(200).json({
      success: true,
      data: updated,
      message: 'Təklif uğurla qəbul edildi. Ödəniş mərhələsinə keçə bilərsiniz.',
    });
  });

  // POST /api/v1/custom-tours/bids/:bidId/checkout
  checkoutBooking = asyncHandler(async (req, res) => {
    const { bidId } = req.params;
    const { requestId, paymentType, installmentMonths, cardLast4, paymentReference } = req.body || {};

    const booking = await customToursService.checkoutBooking(requestId, bidId, req.user.id, {
      paymentType,
      installmentMonths,
      cardLast4,
      paymentReference,
    });

    return res.status(200).json({
      success: true,
      data: booking,
      message: 'Fərdi tur rezervasiyası və ödənişi təsdiqləndi.',
    });
  });
}

export default new CustomToursController();
