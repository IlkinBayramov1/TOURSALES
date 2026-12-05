import { asyncHandler } from '../../core/utils.js';
import { adsService } from './ads.service.js';
import ApiError from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';

function resolveCompanyScope(req, { requiredForVendor = true, fromBody = false } = {}) {
  if (req.user.role === ROLES.SUPERADMIN) {
    return (fromBody ? req.body.companyId : req.query.companyId) || null;
  }
  if (requiredForVendor && !req.user.companyId) {
    throw ApiError.forbidden('Bu əməliyyat üçün istifadəçinin şirkəti olmalıdır.');
  }
  return req.user.companyId;
}

class AdsController {
  getPackages = asyncHandler(async (req, res) => {
    const result = await adsService.getPackages();
    return res.json({ status: 'success', msg: 'Reklam paketləri gətirildi', data: result });
  });

  createPackage = asyncHandler(async (req, res) => {
    const result = await adsService.createPackage(req.body);
    return res.status(201).json({ status: 'success', msg: 'Reklam paketi yaradıldı', data: result });
  });

  purchaseAd = asyncHandler(async (req, res) => {
    const companyId = resolveCompanyScope(req, { fromBody: true });
    if (!companyId) {
      throw ApiError.badRequest('Bu əməliyyat üçün şirkət ID təyin edilməlidir.');
    }
    const result = await adsService.purchaseAd(companyId, req.body, req.user);
    return res.status(201).json({ status: 'success', msg: 'Reklam sorğusu uğurla qeydə alındı', data: result });
  });

  getAds = asyncHandler(async (req, res) => {
    const companyId = resolveCompanyScope(req);
    const result = await adsService.getAds(req.query, companyId);
    return res.json({ status: 'success', msg: 'Reklamlar uğurla gətirildi', data: result });
  });

  toggleStatus = asyncHandler(async (req, res) => {
    const companyId = resolveCompanyScope(req);
    const result = await adsService.toggleAdStatus(companyId, req.params.id, req.user);
    return res.json({ status: 'success', msg: 'Reklam statusu yeniləndi', data: result });
  });

  deleteAd = asyncHandler(async (req, res) => {
    const companyId = resolveCompanyScope(req);
    const result = await adsService.deleteAd(companyId, req.params.id, req.user);
    return res.json({ status: 'success', msg: result.message });
  });

  getKPI = asyncHandler(async (req, res) => {
    const companyId = resolveCompanyScope(req);
    const result = await adsService.getAdsKPI(companyId);
    return res.json({ status: 'success', msg: 'Reklam KPI hesabatı gətirildi', data: result });
  });

  getPublicAds = asyncHandler(async (req, res) => {
    const { position, limit } = req.query;
    const result = await adsService.getPublicAds({ position, limit });
    return res.json({ status: 'success', msg: 'İctimai reklamlar gətirildi', data: result });
  });

  recordClick = asyncHandler(async (req, res) => {
    const result = await adsService.recordAdClick(req.params.id);
    return res.json({ status: 'success', msg: 'Klik qeydə alındı', data: result });
  });
}

export const adsController = new AdsController();
export default adsController;
