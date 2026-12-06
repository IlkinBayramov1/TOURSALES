import chatService from './chat.service.js';
import { asyncHandler } from '../../core/utils.js';
import ApiError from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';

const deriveChatRole = (user) => {
  if (user?.role === ROLES.SUPERADMIN) return 'ADMIN';
  if (user?.role === ROLES.VENDOR) return 'VENDOR';
  return 'USER';
};

class ChatController {
  startOrGet = asyncHandler(async (req, res) => {
    const {
      companyId,
      userId: targetUserId,
      contextType,
      contextTourId,
      contextHotelId,
      contextBookingId,
      contextCustomTourRequestId,
      contextCustomTourBidId,
    } = req.body || {};

    let resolvedUserId = req.user.id;
    let resolvedCompanyId = companyId;

    if (req.user.role === ROLES.VENDOR) {
      resolvedCompanyId = req.user.companyId;
      if (targetUserId) {
        resolvedUserId = targetUserId;
      }
    } else if (req.user.role === ROLES.SUPERADMIN && targetUserId) {
      resolvedUserId = targetUserId;
    }

    const conversation = await chatService.startOrGetConversation({
      userId: resolvedUserId,
      companyId: resolvedCompanyId,
      contextType,
      contextTourId,
      contextHotelId,
      contextBookingId,
      contextCustomTourRequestId,
      contextCustomTourBidId,
      callerRole: req.user.role,
    });

    return res.status(200).json({
      success: true,
      data: conversation,
    });
  });

  getMyConversations = asyncHandler(async (req, res) => {
    const isVendor = req.user.role === ROLES.VENDOR && Boolean(req.user.companyId);

    const conversations = isVendor
      ? await chatService.getVendorConversations(req.user.companyId)
      : await chatService.getUserConversations(req.user.id);

    return res.status(200).json({
      success: true,
      data: conversations,
    });
  });

  getMessages = asyncHandler(async (req, res) => {
    const { conversationId } = req.params;
    const messages = await chatService.getMessages(
      conversationId,
      req.user.id,
      req.user.companyId,
      req.user.role
    );

    return res.status(200).json({
      success: true,
      data: messages,
    });
  });

  sendMessage = asyncHandler(async (req, res) => {
    const { conversationId } = req.params;
    const { content, attachments } = req.body || {};
    const senderRole = deriveChatRole(req.user);

    const message = await chatService.sendMessage({
      conversationId,
      currentUser: req.user,
      senderId: req.user.id,
      senderRole,
      content,
      attachments,
    });

    return res.status(201).json({
      success: true,
      data: message,
    });
  });

  markAsRead = asyncHandler(async (req, res) => {
    const { conversationId } = req.params;
    const readerRole = deriveChatRole(req.user) === 'USER' ? 'USER' : 'VENDOR';

    const result = await chatService.markAsRead(conversationId, readerRole, req.user);
    return res.status(200).json(result);
  });

  getCannedResponses = asyncHandler(async (req, res) => {
    const companyId =
      req.user.role === ROLES.SUPERADMIN
        ? req.query.companyId || req.user.companyId
        : req.user.companyId;
    if (!companyId) {
      throw ApiError.badRequest('Şirkət ID təyin edilməyib.');
    }

    const responses = await chatService.getCannedResponses(companyId);

    return res.status(200).json({
      success: true,
      data: responses,
    });
  });

  createCannedResponse = asyncHandler(async (req, res) => {
    const companyId =
      req.user.role === ROLES.SUPERADMIN
        ? req.body?.companyId || req.user.companyId
        : req.user.companyId;
    if (!companyId) {
      throw ApiError.badRequest('Şirkət ID təyin edilməyib.');
    }

    const { title, shortcut, content, category } = req.body || {};

    const response = await chatService.createCannedResponse(companyId, {
      title,
      shortcut,
      content,
      category,
    });

    return res.status(201).json({
      success: true,
      data: response,
    });
  });

  deleteCannedResponse = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const companyId =
      req.user.role === ROLES.SUPERADMIN
        ? req.query.companyId || req.user.companyId
        : req.user.companyId;
    if (!companyId) {
      throw ApiError.forbidden('Bu əməliyyat üçün icazəniz yoxdur.');
    }

    await chatService.deleteCannedResponse(id, companyId);
    return res.status(200).json({ success: true, message: 'Şablon cavab silindi' });
  });

  getCustomerProfile = asyncHandler(async (req, res) => {
    const { conversationId } = req.params;

    const profile = await chatService.getCustomerCrmProfileByConversation(conversationId, req.user);

    return res.status(200).json({
      success: true,
      data: profile,
    });
  });

  updateConversationStatus = asyncHandler(async (req, res) => {
    const { conversationId } = req.params;
    const { status } = req.body || {};

    const updated = await chatService.updateConversationStatus(conversationId, req.user, status);
    return res.status(200).json({
      success: true,
      data: updated,
    });
  });

  deleteConversation = asyncHandler(async (req, res) => {
    const { conversationId } = req.params;
    const result = await chatService.deleteConversation(
      conversationId,
      req.user.id,
      req.user.companyId,
      req.user.role
    );

    return res.status(200).json(result);
  });
}

export const chatController = new ChatController();
export default chatController;
