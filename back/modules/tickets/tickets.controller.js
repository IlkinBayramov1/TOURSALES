import ticketsService from './tickets.service.js';
import { asyncHandler } from '../../core/utils.js';
import ApiError from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';

const deriveSenderRole = (user) => {
  if (user?.role === ROLES.SUPERADMIN) return 'ADMIN';
  if (user?.role === ROLES.VENDOR) return 'VENDOR';
  return 'USER';
};

class TicketsController {
  getTicketsRoot = asyncHandler(async (req, res) => {
    if (req.user.role === ROLES.SUPERADMIN) {
      const tickets = await ticketsService.getAllTicketsAdmin(req.query);
      return res.status(200).json({
        success: true,
        data: tickets,
      });
    }

    if (req.user.role === ROLES.VENDOR) {
      if (!req.user.companyId) {
        throw ApiError.badRequest('Şirkət profili təyin edilməyib.');
      }
      const result = await ticketsService.getVendorTickets(req.user.companyId, req.query);
      return res.status(200).json({
        success: true,
        data: result.tickets,
        stats: result.stats,
      });
    }

    const tickets = await ticketsService.getMyTickets(req.user.id, req.query);
    return res.status(200).json({
      success: true,
      data: tickets,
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
    });

    return res.status(201).json({
      success: true,
      data: ticket,
    });
  });

  getMyTickets = asyncHandler(async (req, res) => {
    const tickets = await ticketsService.getMyTickets(req.user.id, req.query);

    return res.status(200).json({
      success: true,
      data: tickets,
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

    const result = await ticketsService.getVendorTickets(companyId, req.query);

    return res.status(200).json({
      success: true,
      data: result.tickets,
      stats: result.stats,
    });
  });

  getAllTicketsAdmin = asyncHandler(async (req, res) => {
    const tickets = await ticketsService.getAllTicketsAdmin(req.query);

    return res.status(200).json({
      success: true,
      data: tickets,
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
    const { message, isInternalNote, attachments } = req.body || {};

    const senderRole = deriveSenderRole(req.user);
    const canWriteInternalNote = senderRole === 'ADMIN' || senderRole === 'VENDOR';

    const reply = await ticketsService.replyTicket(id, req.user, {
      senderId: req.user.id,
      senderRole,
      message,
      isInternalNote: canWriteInternalNote ? Boolean(isInternalNote) : false,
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
