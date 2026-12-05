import { yieldPricingService } from './yield-pricing.service.js';
import ApiError from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';

export const yieldPricingController = {
  getTourPrice: async (req, res, next) => {
    try {
      const { tourId } = req.params;
      const data = await yieldPricingService.evaluateTourDynamicPrice(tourId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  },

  updateTourRules: async (req, res, next) => {
    try {
      const { tourId } = req.params;
      const data = await yieldPricingService.updateTourYieldRules(tourId, req.body, req.user);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  },

  getCompanyOverview: async (req, res, next) => {
    try {
      const companyId =
        req.user.role === ROLES.SUPERADMIN
          ? req.query.companyId || req.user.companyId || null
          : req.user.companyId;
      if (req.user.role !== ROLES.SUPERADMIN && !companyId) {
        throw ApiError.badRequest('Şirkət profili təyin edilməyib.');
      }
      const data = await yieldPricingService.getCompanyToursYieldOverview(companyId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  },
};
