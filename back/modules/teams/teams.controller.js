import { asyncHandler } from '../../core/utils.js';
import { teamsService } from './teams.service.js';

class TeamsController {
  getTeamMembers = asyncHandler(async (req, res) => {
    const companyId = req.user.companyId;
    if (!companyId) {
      return res.status(400).json({ status: 'fail', msg: 'Şirkət ID tapılmadı.' });
    }
    const result = await teamsService.getTeamMembers(companyId);
    return res.json({ status: 'success', msg: 'Komanda üzvləri gətirildi.', data: result });
  });

  inviteMember = asyncHandler(async (req, res) => {
    const companyId = req.user.companyId;
    if (!companyId) {
      return res.status(400).json({ status: 'fail', msg: 'Şirkət ID tapılmadı.' });
    }
    const { name, invitedName, note, email, phone, role, password, mode } = req.body;
    if (!email) {
      return res.status(400).json({ status: 'fail', msg: 'E-poçt ünvanı tələb olunur.' });
    }
    if (mode === 'DIRECT' && !name) {
      return res.status(400).json({ status: 'fail', msg: 'Birbaşa əlavə etmə üçün ad və e-poçt tələb olunur.' });
    }

    const requestOrigin = req.get('origin') || req.get('referer') || '';
    const result = await teamsService.inviteMember(
      companyId,
      req.user,
      { name, invitedName, note, email, phone, role, password, mode },
      requestOrigin
    );

    const msg =
      result?.mode === 'INVITE_LINK'
        ? 'Dəvət linki yaradıldı və əməkdaşa göndərilməyə hazırdır.'
        : 'Yeni əməkdaş komandaya əlavə edildi.';

    return res.status(201).json({ status: 'success', msg, data: result });
  });

  getInvites = asyncHandler(async (req, res) => {
    const companyId = req.user.companyId;
    if (!companyId) {
      return res.status(400).json({ status: 'fail', msg: 'Şirkət ID tapılmadı.' });
    }
    const result = await teamsService.getCompanyInvites(companyId);
    return res.json({ status: 'success', msg: 'Dəvətlər siyahısı gətirildi.', data: result });
  });

  resendInvite = asyncHandler(async (req, res) => {
    const companyId = req.user.companyId;
    const { inviteId } = req.params;
    if (!companyId || !inviteId) {
      return res.status(400).json({ status: 'fail', msg: 'Parametrlər tam deyil.' });
    }
    const requestOrigin = req.get('origin') || req.get('referer') || '';
    const result = await teamsService.resendInvite(companyId, req.user, inviteId, requestOrigin);
    return res.json({ status: 'success', msg: 'Yeni dəvət linki yaradıldı.', data: result });
  });

  revokeInvite = asyncHandler(async (req, res) => {
    const companyId = req.user.companyId;
    const { inviteId } = req.params;
    if (!companyId || !inviteId) {
      return res.status(400).json({ status: 'fail', msg: 'Parametrlər tam deyil.' });
    }
    const result = await teamsService.revokeInvite(companyId, req.user, inviteId);
    return res.json({ status: 'success', msg: result.message, data: result });
  });

  verifyInvite = asyncHandler(async (req, res) => {
    const token = String(req.query.token || '').trim();
    const result = await teamsService.verifyInviteToken(token);
    return res.json({ status: 'success', msg: 'Dəvət linki etibarlıdır.', data: result });
  });

  acceptInvite = asyncHandler(async (req, res) => {
    const { token, name, phone, password } = req.body || {};
    const result = await teamsService.acceptInvite(token, { name, phone, password });
    return res.status(201).json({
      status: 'success',
      msg: 'Hesabınız uğurla aktivləşdirildi. İndi giriş edə bilərsiniz.',
      data: result,
    });
  });

  updateMember = asyncHandler(async (req, res) => {
    const companyId = req.user.companyId;
    const { id } = req.params;
    if (!companyId || !id) {
      return res.status(400).json({ status: 'fail', msg: 'Parametrlər tam deyil.' });
    }
    const updated = await teamsService.updateMember(companyId, req.user, id, req.body);
    return res.json({ status: 'success', msg: 'Əməkdaş məlumatları yeniləndi.', data: updated });
  });

  removeMember = asyncHandler(async (req, res) => {
    const companyId = req.user.companyId;
    const { id } = req.params;
    if (!companyId || !id) {
      return res.status(400).json({ status: 'fail', msg: 'Parametrlər tam deyil.' });
    }
    const result = await teamsService.removeMember(companyId, req.user, id);
    return res.json({ status: 'success', msg: result.message, data: result });
  });

  getPermissionsMatrix = asyncHandler(async (req, res) => {
    const matrix = teamsService.getPermissionsMatrix();
    return res.json({ status: 'success', msg: 'İcazələr matrisi gətirildi.', data: matrix });
  });

  resetPassword = asyncHandler(async (req, res) => {
    const companyId = req.user.companyId;
    const { id } = req.params;
    const { password } = req.body;
    if (!companyId || !id) {
      return res.status(400).json({ status: 'fail', msg: 'Parametrlər tam deyil.' });
    }
    const result = await teamsService.resetMemberPassword(companyId, req.user, id, password);
    return res.json({ status: 'success', msg: result.message, data: result });
  });

  toggleStatus = asyncHandler(async (req, res) => {
    const companyId = req.user.companyId;
    const { id } = req.params;
    if (!companyId || !id) {
      return res.status(400).json({ status: 'fail', msg: 'Parametrlər tam deyil.' });
    }
    const result = await teamsService.toggleMemberStatus(companyId, req.user, id);
    return res.json({ status: 'success', msg: result.message, data: result });
  });

  getActivityLogs = asyncHandler(async (req, res) => {
    const companyId = req.user.companyId;
    if (!companyId) {
      return res.status(400).json({ status: 'fail', msg: 'Şirkət ID tapılmadı.' });
    }
    const logs = await teamsService.getActivityLogs(companyId, req.query);
    return res.json({ status: 'success', msg: 'Fəaliyyət jurnalı gətirildi.', data: logs });
  });
}

export const teamsController = new TeamsController();
export default teamsController;
