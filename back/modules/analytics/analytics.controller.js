import { analyticsService } from './analytics.service.js';
import ApiError from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';

const resolveScopedCompanyId = (req) => {
  if (req.user.role === ROLES.SUPERADMIN) {
    return req.query.companyId || req.user.companyId || null;
  }
  if (!req.user.companyId) {
    throw ApiError.badRequest('Şirkət profili təyin edilməyib.');
  }
  return req.user.companyId;
};

export const analyticsController = {
  getSalesHeatmap: async (req, res, next) => {
    try {
      const companyId = resolveScopedCompanyId(req);
      const period = req.query.period || 'ALL';
      const data = await analyticsService.getSalesHeatmap(companyId, period);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  },

  getRouteProfitability: async (req, res, next) => {
    try {
      const companyId = resolveScopedCompanyId(req);
      const period = req.query.period || 'ALL';
      const data = await analyticsService.getRouteProfitability(companyId, period);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  },

  getCustomerRetention: async (req, res, next) => {
    try {
      const companyId = resolveScopedCompanyId(req);
      const period = req.query.period || 'ALL';
      const data = await analyticsService.getCustomerRetention(companyId, period);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  },

  getRevenueTrend: async (req, res, next) => {
    try {
      const companyId = resolveScopedCompanyId(req);
      const period = req.query.period || '30D';
      const data = await analyticsService.getRevenueTrend(companyId, period);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  },

  getYieldLogs: async (req, res, next) => {
    try {
      const companyId = resolveScopedCompanyId(req);
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
      const data = await analyticsService.getYieldLogs(companyId, limit, req.user?.role);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return next(error);
    }
  },
};
