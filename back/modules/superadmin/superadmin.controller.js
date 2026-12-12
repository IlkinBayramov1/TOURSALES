import { asyncHandler } from '../../core/utils.js';
import { superAdminService } from './superadmin.service.js';

class SuperAdminController {
  getDashboardStats = asyncHandler(async (req, res) => {
    const result = await superAdminService.getDashboardStats();
    return res.json({
      status: 'success',
      msg: 'SuperAdmin idarəetmə paneli məlumatları uğurla gətirildi',
      data: result
    });
  });

  getAuditLogs = asyncHandler(async (req, res) => {
    const result = await superAdminService.getAuditLogs(req.query);
    return res.json({
      status: 'success',
      msg: 'Audit jurnalı uğurla gətirildi',
      data: result
    });
  });

  getCustomTours = asyncHandler(async (req, res) => {
    const result = await superAdminService.getCustomTours(req.query);
    return res.json({
      status: 'success',
      msg: 'Fərdi tur sorğuları uğurla gətirildi',
      data: result
    });
  });

  getCustomTourById = asyncHandler(async (req, res) => {
    const result = await superAdminService.getCustomTourById(req.params.id);
    return res.json({
      status: 'success',
      msg: 'Fərdi tur sorğusu detalları uğurla gətirildi',
      data: result
    });
  });

  updateCustomTourStatus = asyncHandler(async (req, res) => {
    const { status, reason } = req.body || {};
    const result = await superAdminService.updateCustomTourStatus(
      req.params.id,
      status,
      reason,
      req.user?.id
    );
    return res.json({
      status: 'success',
      msg: 'Fərdi tur sorğusunun statusu yeniləndi',
      data: result
    });
  });

  getConversations = asyncHandler(async (req, res) => {
    const result = await superAdminService.getConversations(req.query);
    return res.json({
      status: 'success',
      msg: 'Söhbətlər uğurla gətirildi',
      data: result
    });
  });

  getTourById = asyncHandler(async (req, res) => {
    const result = await superAdminService.getTourById(req.params.id);
    return res.json({
      status: 'success',
      msg: 'Tur detalı və rezervasiyaları gətirildi',
      data: result
    });
  });

  getBookingById = asyncHandler(async (req, res) => {
    const result = await superAdminService.getBookingById(req.params.id);
    return res.json({
      status: 'success',
      msg: 'Rezervasiya detalı gətirildi',
      data: result
    });
  });
}

export const superAdminController = new SuperAdminController();
export default superAdminController;
