import ticketsService from './tickets.service.js';
import ticketsAdminService from './tickets.admin.service.js';
import { asyncHandler } from '../../core/utils.js';
import ApiError from '../../core/api.error.js';
import { ROLES, isAdminStaffRole } from '../../config/constants.js';

const deriveSenderRole = (user) => {
  if (isAdminStaffRole(user?.role)) return 'ADMIN';
  if (user?.role === ROLES.VENDOR) return 'VENDOR';
  return 'USER';
};

class TicketsController {
  getMeta = asyncHandler(async (_req, res) => {
    const meta = ticketsService.getSupportMetadata();
    return res.status(200).json({
      success: true,
      data: meta,
    });
  });

  getTicketsRoot = asyncHandler(async (req, res) => {
    if (isAdminStaffRole(req.user.role)) {
      const result = await ticketsService.getAllTicketsAdmin(req.query, {
        withStats: true,
        currentUser: req.user,
      });
      return res.status(200).json({
        success: true,
        data: result.tickets,
        stats: result.stats,
      });
    }

    if (req.user.role === ROLES.VENDOR) {
      if (!req.user.companyId) {
        throw ApiError.badRequest('Şirkət profili təyin edilməyib.');
      }
      const result = await ticketsService.getVendorTickets(req.user.companyId, req.query, req.user);
      return res.status(200).json({
        success: true,
        data: result.tickets,
        stats: result.stats,
      });
    }

    const result = await ticketsService.getMyTickets(req.user.id, req.query, { withStats: true });
    return res.status(200).json({
      success: true,
      data: result.tickets,
      stats: result.stats,
    });
  });

  createTicket = asyncHandler(async (req, res) => {
    const senderRole = deriveSenderRole(req.user);
    const companyId =
      req.user.role === ROLES.VENDOR
        ? req.user.companyId
        : req.body?.companyId || null;

    const ticket = await ticketsService.createTicket(req.user.id, {
      ...req.body,
      companyId,
      senderRole,
      agencyRole: req.user?.agencyRole || null,
    });

    return res.status(201).json({
      success: true,
      data: ticket,
    });
  });

  getMyTickets = asyncHandler(async (req, res) => {
    const result = await ticketsService.getMyTickets(req.user.id, req.query, { withStats: true });

    return res.status(200).json({
      success: true,
      data: result.tickets,
      stats: result.stats,
    });
  });

  getVendorTickets = asyncHandler(async (req, res) => {
    const companyId =
      req.user.role === ROLES.SUPERADMIN
        ? req.query.companyId || req.user.companyId
        : req.user.companyId;
    if (!companyId) {
      throw ApiError.badRequest('Şirkət ID təyin edilməyib.');
    }

    const result = await ticketsService.getVendorTickets(companyId, req.query, req.user);

    return res.status(200).json({
      success: true,
      data: result.tickets,
      stats: result.stats,
    });
  });

  getVendorContext = asyncHandler(async (req, res) => {
    const companyId =
      req.user.role === ROLES.SUPERADMIN
        ? req.query.companyId || req.user.companyId
        : req.user.companyId;
    if (!companyId) {
      throw ApiError.badRequest('Şirkət ID təyin edilməyib.');
    }

    const context = await ticketsService.getVendorContext(companyId, req.user);
    return res.status(200).json({
      success: true,
      data: context,
    });
  });

  getAllTicketsAdmin = asyncHandler(async (req, res) => {
    const result = await ticketsService.getAllTicketsAdmin(req.query, {
      withStats: true,
      currentUser: req.user,
    });

    return res.status(200).json({
      success: true,
      data: result.tickets,
      stats: result.stats,
    });
  });

  // -------- Admin Support Center Controls & Settings --------
  getAdminSettings = asyncHandler(async (req, res) => {
    const data = await ticketsAdminService.getSupportSettings(req.user);
    return res.status(200).json({ success: true, data });
  });

  updateAdminSettings = asyncHandler(async (req, res) => {
    const data = await ticketsAdminService.updateSupportSettings(req.user, req.body || {});
    return res.status(200).json({ success: true, data });
  });

  listSupportStaff = asyncHandler(async (req, res) => {
    const minimalForAssign = req.query.forAssign === 'true' || req.query.forAssign === true;
    const data = await ticketsAdminService.listSupportStaff(req.user, { minimalForAssign });
    return res.status(200).json({ success: true, data });
  });

  createSupportStaff = asyncHandler(async (req, res) => {
    const data = await ticketsAdminService.createSupportStaff(req.user, req.body || {});
    return res.status(201).json({ success: true, data });
  });

  updateSupportStaff = asyncHandler(async (req, res) => {
    const data = await ticketsAdminService.updateSupportStaff(req.user, req.params.id, req.body || {});
    return res.status(200).json({ success: true, data });
  });

  listCannedResponses = asyncHandler(async (req, res) => {
    const data = await ticketsAdminService.listCannedResponses(req.user);
    return res.status(200).json({ success: true, data });
  });

  createCannedResponse = asyncHandler(async (req, res) => {
    const data = await ticketsAdminService.createCannedResponse(req.user, req.body || {});
    return res.status(201).json({ success: true, data });
  });

  deleteCannedResponse = asyncHandler(async (req, res) => {
    const data = await ticketsAdminService.deleteCannedResponse(req.user, req.params.id);
    return res.status(200).json({ success: true, data });
  });

  getAdminReports = asyncHandler(async (req, res) => {
    const data = await ticketsAdminService.getSupportReports(req.user);
    return res.status(200).json({ success: true, data });
  });

  assignTicket = asyncHandler(async (req, res) => {
    await ticketsAdminService.assignTicket(req.params.id, req.user, req.body?.assignedAdminId);
    const updated = await ticketsService.getTicketDetails(req.params.id, req.user);
    return res.status(200).json({ success: true, data: updated });
  });

  changeDepartment = asyncHandler(async (req, res) => {
    await ticketsAdminService.changeDepartment(req.params.id, req.user, req.body?.department);
    const updated = await ticketsService.getTicketDetails(req.params.id, req.user);
    return res.status(200).json({ success: true, data: updated });
  });

  changePriority = asyncHandler(async (req, res) => {
    await ticketsAdminService.changePriority(req.params.id, req.user, req.body?.priority);
    const updated = await ticketsService.getTicketDetails(req.params.id, req.user);
    return res.status(200).json({ success: true, data: updated });
  });

  mergeTickets = asyncHandler(async (req, res) => {
    const merged = await ticketsAdminService.mergeTickets(req.params.id, req.user, req.body?.targetTicketId);
    return res.status(200).json({ success: true, data: merged });
  });

  askAgency = asyncHandler(async (req, res) => {
    const createdInquiry = await ticketsAdminService.askAgencyFromCustomerTicket(
      req.params.id,
      req.user,
      req.body || {}
    );
    return res.status(201).json({ success: true, data: createdInquiry });
  });

  proposeRefund = asyncHandler(async (req, res) => {
    await ticketsAdminService.proposeRefund(req.params.id, req.user, req.body || {});
    const data = await ticketsService.getTicketDetails(req.params.id, req.user);
    return res.status(200).json({ success: true, data });
  });

  approveRefund = asyncHandler(async (req, res) => {
    await ticketsAdminService.approveRefundDecision(req.params.id, req.user, req.body || {});
    const data = await ticketsService.getTicketDetails(req.params.id, req.user);
    return res.status(200).json({ success: true, data });
  });

  transferRefundProof = asyncHandler(async (req, res) => {
    await ticketsAdminService.recordBankRefundTransfer(req.params.id, req.user, req.body || {});
    const data = await ticketsService.getTicketDetails(req.params.id, req.user);
    return res.status(200).json({ success: true, data });
  });

  freezeCompanyFunds = asyncHandler(async (req, res) => {
    const data = await ticketsAdminService.freezeCompanyFunds(req.params.companyId, req.user, req.body || {});
    return res.status(200).json({ success: true, data });
  });

  unfreezeCompanyFunds = asyncHandler(async (req, res) => {
    const data = await ticketsAdminService.unfreezeCompanyFunds(req.params.companyId, req.user, req.body || {});
    return res.status(200).json({ success: true, data });
  });

  claimTicket = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const claimed = await ticketsService.claimTicket(id, req.user);

    return res.status(200).json({
      success: true,
      data: claimed,
    });
  });

  markAsRead = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const updated = await ticketsService.markTicketRead(id, req.user);

    return res.status(200).json({
      success: true,
      data: updated,
    });
  });

  rateTicket = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { rating, comment } = req.body || {};
    const updated = await ticketsService.rateTicket(id, req.user, { rating, comment });

    return res.status(200).json({
      success: true,
      msg: 'Qiymətləndirməniz qeydə alındı.',
      data: updated,
    });
  });

  getTicketDetails = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const ticket = await ticketsService.getTicketDetails(id, req.user);

    return res.status(200).json({
      success: true,
      data: ticket,
    });
  });

  replyTicket = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { message, isInternalNote, visibility, attachments } = req.body || {};

    const senderRole = deriveSenderRole(req.user);
    const isAdminSender = senderRole === 'ADMIN';

    const reply = await ticketsService.replyTicket(id, req.user, {
      senderId: req.user.id,
      senderRole,
      message,
      isInternalNote: isAdminSender ? Boolean(isInternalNote) : false,
      visibility: isAdminSender ? visibility : 'PUBLIC',
      attachments,
    });

    return res.status(201).json({
      success: true,
      data: reply,
    });
  });

  updateTicketStatus = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const updated = await ticketsService.updateTicketStatus(id, req.user, req.body || {});

    return res.status(200).json({
      success: true,
      data: updated,
    });
  });

  escalateToAdmin = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { reason } = req.body || {};

    const escalated = await ticketsService.escalateToAdmin(id, req.user, reason);

    return res.status(200).json({
      success: true,
      data: escalated,
    });
  });
}

export const ticketsController = new TicketsController();
export default ticketsController;
