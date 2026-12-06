import { asyncHandler } from '../../core/utils.js';
import { authService } from './auth.service.js';
import ApiError from '../../core/api.error.js';

const getRequestContext = (req) => ({
  ipAddress: req.ip || req.socket?.remoteAddress || 'Unknown',
  userAgent: req.headers['user-agent'] || 'Unknown Device',
});

class AuthController {
  register = asyncHandler(async (req, res) => {
    const { ipAddress, userAgent } = getRequestContext(req);
    const result = await authService.register(req.body, userAgent, ipAddress, userAgent);
    return res.status(201).json({
      status: 'success',
      msg: 'Qeydiyyat uğurla tamamlandı.',
      data: result
    });
  });

  login = asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const { ipAddress, userAgent } = getRequestContext(req);
    const result = await authService.login(email, password, userAgent, ipAddress, userAgent);
    return res.json({
      status: 'success',
      msg: result.twoFactorRequired ? '2FA doğrulaması tələb olunur.' : 'Giriş uğurla tamamlandı.',
      data: result
    });
  });

  verify2FA = asyncHandler(async (req, res) => {
    const tempToken = req.body.tempToken || req.body.token || req.body.userId;
    const { code } = req.body;
    const { ipAddress, userAgent } = getRequestContext(req);
    if (!tempToken || !code) {
      throw ApiError.badRequest('Müvəqqəti token və 2FA kodu daxil edilməlidir.');
    }
    const result = await authService.verify2FAAndLogin(tempToken, code, userAgent, ipAddress, userAgent);
    return res.json({
      status: 'success',
      msg: '2FA doğrulaması uğurla keçdi. Giriş tamamlandı.',
      data: result
    });
  });

  setup2FA = asyncHandler(async (req, res) => {
    const result = await authService.setup2FA(req.user.id);
    return res.json({
      status: 'success',
      msg: '2FA quraşdırma məlumatları generasiya edildi.',
      data: result
    });
  });

  enable2FA = asyncHandler(async (req, res) => {
    const { code } = req.body;
    if (!code) throw ApiError.badRequest('Təsdiqləmə kodu lazımdır.');
    const result = await authService.enable2FA(req.user.id, code);
    return res.json({
      status: 'success',
      msg: 'Google Authenticator 2FA uğurla aktivləşdirildi.',
      data: result
    });
  });

  disable2FA = asyncHandler(async (req, res) => {
    const { password } = req.body;
    if (!password) throw ApiError.badRequest('Şifrə daxil edilməlidir.');
    const result = await authService.disable2FA(req.user.id, password);
    return res.json({
      status: 'success',
      msg: '2FA uğurla deaktiv edildi.',
      data: result
    });
  });

  getSessions = asyncHandler(async (req, res) => {
    const result = await authService.getSessions(req.user.id, req.token);
    return res.json({
      status: 'success',
      msg: 'Aktiv sessiyalar siyahısı gətirildi.',
      data: result
    });
  });

  killSession = asyncHandler(async (req, res) => {
    const { sessionId } = req.params;
    if (!sessionId) throw ApiError.badRequest('Sessiya ID daxil edilməlidir.');
    const result = await authService.killSession(req.user.id, sessionId);
    return res.json({
      status: 'success',
      msg: 'Sessiya uğurla sonlandırıldı.',
      data: result
    });
  });

  killOtherSessions = asyncHandler(async (req, res) => {
    const currentRefreshToken = req.body?.refreshToken || req.headers['x-refresh-token'] || null;
    const result = await authService.killOtherSessions(req.user.id, req.token, currentRefreshToken);
    return res.json({
      status: 'success',
      msg: 'Digər bütün aktiv sessiyalar sonlandırıldı.',
      data: result
    });
  });

  getMe = asyncHandler(async (req, res) => {
    const { password: _password, twoFactorSecret: _twoFactorSecret, ...safeUser } = req.user || {};
    return res.json({
      status: 'success',
      msg: 'İstifadəçi profili gətirildi.',
      data: { user: safeUser }
    });
  });

  refreshToken = asyncHandler(async (req, res) => {
    const { refreshToken } = req.body;
    if (!refreshToken) throw ApiError.badRequest('Refresh token tələb olunur.');
    const { ipAddress, userAgent } = getRequestContext(req);
    const result = await authService.refreshTokens(refreshToken, ipAddress, userAgent);
    return res.json({
      status: 'success',
      msg: 'Token uğurla yeniləndi.',
      data: result
    });
  });

  logout = asyncHandler(async (req, res) => {
    await authService.logoutCurrentSession(req.user.id, req.token, req.body?.refreshToken || null);
    return res.json({
      status: 'success',
      msg: 'Uğurla çıxış edildi.'
    });
  });
}

export const authController = new AuthController();
export default authController;
