import { asyncHandler } from '../../core/utils.js';
import notificationsService from './notifications.service.js';
import ApiError from '../../core/api.error.js';

class NotificationsController {
  sendNotification = asyncHandler(async (req, res) => {
    const { userId, type, title, message, email } = req.body || {};
    if (!title || !message) {
      throw ApiError.badRequest('Title və message sahələri tələb olunur.');
    }

    await notificationsService.send({ userId, type, title, message, email });
    return res.json({
      status: 'success',
      success: true,
      msg: 'Bildiriş uğurla göndərildi.',
      message: 'Bildiriş uğurla göndərildi.'
    });
  });
}

export const notificationsController = new NotificationsController();
export default notificationsController;
