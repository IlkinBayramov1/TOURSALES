import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import prisma from '../../config/db.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import { ApiError } from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';
import { resolveCompanyPlan, getPlanQuotas, getPlanEntitlements } from '../subscriptions/plan.helper.js';

const generateSecureTempPassword = () => crypto.randomBytes(8).toString('base64url');

const revokeAllUserSessions = async (userId, reason, tx = prisma) => {
  await Promise.all([
    tx.session.deleteMany({ where: { userId } }),
    tx.refreshSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: reason }
    })
  ]);
};

class TeamsService {
  async getTeamMembers(companyId) {
    const users = await prisma.user.findMany({
      where: {
        companyId,
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        agencyRole: true,
        phoneNumber: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
        guidedTours: {
          where: { deletedAt: null, status: 'Active' },
          select: { id: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const members = users.map((u) => ({
      id: u.id,
      userId: u.id,
      companyId,
      name: u.name || 'Ad qeyd olunmayıb',
      email: u.email,
      role: (u.agencyRole || 'GUIDE').toUpperCase(),
      agencyRole: u.agencyRole || 'GUIDE',
      phoneNumber: u.phoneNumber || '—',
      status: u.status || 'Active',
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
      assignedToursCount: u.guidedTours ? u.guidedTours.length : 0,
    }));

    const kpis = {
      total: members.length,
      managers: members.filter((m) => m.agencyRole === 'MANAGER').length,
      accountants: members.filter((m) => m.agencyRole === 'ACCOUNTANT').length,
      guides: members.filter((m) => m.agencyRole === 'GUIDE').length,
    };

    return { members, kpis };
  }

  async inviteMember(companyId, inviterUser, { name, email, phone, role, password }) {
    const isSuperAdmin = inviterUser?.role === ROLES.SUPERADMIN;
    const inviterRole = isSuperAdmin ? 'OWNER' : (inviterUser?.agencyRole || '').toUpperCase();
    if (inviterRole !== 'OWNER' && inviterRole !== 'MANAGER') {
      throw ApiError.forbidden('Yalnız şirkət rəhbəri və ya meneceri yeni əməkdaş əlavə edə bilər.');
    }

    const assignedRole = (role || 'GUIDE').toUpperCase();
    if (inviterRole === 'MANAGER' && (assignedRole === 'OWNER' || assignedRole === 'MANAGER')) {
      throw ApiError.forbidden('Menecer yalnız Bələdçi və ya Mühasib dəvət edə bilər.');
    }

    // 1. Abunəlik planı üzrə komanda üzvü kvotasının yoxlanılması (SaaS Quota Guard)
    const company = await prisma.company.findFirst({
      where: { id: companyId, deletedAt: null },
      include: { plan: true },
    });

    if (company) {
      const plan = await resolveCompanyPlan(company);
      const { maxMembers } = getPlanQuotas(plan);
      const { canUseTeamRBAC } = getPlanEntitlements(plan);

      if (!canUseTeamRBAC && maxMembers <= 1) {
        throw ApiError.forbidden(
          `'${plan?.name || 'Hazırkı'}' planınız yeni işçi hesabı və RBAC icazəsini dəstəkləmir. Əməkdaş əlavə etmək üçün abunəlik planınızı yüksəldin.`
        );
      }

      if (maxMembers !== -1) {
        const activeMembersCount = await prisma.user.count({
          where: { companyId, deletedAt: null },
        });
        if (activeMembersCount >= maxMembers) {
          throw ApiError.badRequest(
            `Abunəlik planınızın komanda üzvü limiti (${maxMembers} nəfər) dolmuşdur. Daha çox əməkdaş əlavə etmək üçün planınızı yüksəldin.`
          );
        }
      }
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existing) {
      throw ApiError.badRequest('Bu e-poçt ünvanı ilə artıq sistemdə istifadəçi mövcuddur.');
    }

    const validRoles = ['MANAGER', 'ACCOUNTANT', 'GUIDE', 'OWNER'];
    const safeRole = validRoles.includes(assignedRole) ? assignedRole : 'GUIDE';

    const generatedPassword = !password?.trim();
    const plainPassword = password?.trim() || generateSecureTempPassword();
    if (plainPassword.length < 8) {
      throw ApiError.badRequest('Şifrə ən azı 8 simvoldan ibarət olmalıdır.');
    }

    const hashedPassword = await bcrypt.hash(plainPassword, 10);
    const userId = await generateUniqueId('U', 'user');

    const newUser = await prisma.user.create({
      data: {
        id: userId,
        name: String(name).trim(),
        email: normalizedEmail,
        password: hashedPassword,
        hashAlgorithm: 'BCRYPT',
        role: 'Vendor',
        agencyRole: safeRole,
        companyId,
        phoneNumber: phone?.trim() || null,
        status: 'Active',
        createdAt: new Date(),
      },
      select: {
        id: true,
        name: true,
        email: true,
        agencyRole: true,
        phoneNumber: true,
        status: true,
        createdAt: true,
      },
    });

    try {
      const audId = await generateUniqueId('AUD', 'auditLog');
      await prisma.auditLog.create({
        data: {
          id: audId,
          tenantId: companyId,
          entityName: 'TeamMember',
          entityId: newUser.id,
          action: 'INVITE',
          performedBy: `${inviterUser?.name || 'Rəhbər'} (${inviterRole})`,
          newValues: JSON.stringify({ name: newUser.name, email: newUser.email, role: safeRole }),
          createdAt: new Date(),
        },
      });
    } catch (e) {
      console.error('Failed to write audit log:', e);
    }

    return {
      id: newUser.id,
      userId: newUser.id,
      companyId,
      name: newUser.name,
      email: newUser.email,
      role: newUser.agencyRole,
      agencyRole: newUser.agencyRole,
      phoneNumber: newUser.phoneNumber || '—',
      status: newUser.status,
      createdAt: newUser.createdAt,
      assignedToursCount: 0,
      ...(generatedPassword ? { tempPassword: plainPassword } : {}),
    };
  }

  async updateMember(companyId, inviterUser, memberId, { name, phone, role, status }) {
    const isSuperAdmin = inviterUser?.role === ROLES.SUPERADMIN;
    const inviterRole = isSuperAdmin ? 'OWNER' : (inviterUser?.agencyRole || '').toUpperCase();
    if (inviterRole !== 'OWNER' && inviterRole !== 'MANAGER') {
      throw ApiError.forbidden('Əməkdaş məlumatlarını yeniləmək üçün səlahiyyətiniz çatmır.');
    }

    const user = await prisma.user.findFirst({
      where: { id: memberId, companyId, deletedAt: null },
    });

    if (!user) {
      throw ApiError.notFound('Əməkdaş tapılmadı.');
    }

    const targetRole = (user.agencyRole || 'GUIDE').toUpperCase();

    // Rol iyerarxiyası: MANAGER nə OWNER-i, nə də digər MANAGER-i redaktə edə bilməz
    if (targetRole === 'OWNER' && inviterRole !== 'OWNER') {
      throw ApiError.forbidden('Şirkət rəhbərinin məlumatlarını yalnız rəhbər özü redaktə edə bilər.');
    }
    if (targetRole === 'MANAGER' && inviterRole !== 'OWNER') {
      throw ApiError.forbidden('Menecerin məlumatlarını yalnız şirkət rəhbəri redaktə edə bilər.');
    }

    const requestedRole = role ? String(role).toUpperCase() : null;
    if (requestedRole === 'OWNER' && inviterRole !== 'OWNER') {
      throw ApiError.forbidden('Yalnız şirkət rəhbəri rəhbər təyin edə bilər.');
    }
    if (requestedRole === 'MANAGER' && inviterRole !== 'OWNER') {
      throw ApiError.forbidden('Menecer rolunu yalnız şirkət rəhbəri təyin edə bilər.');
    }

    const updateData = {};
    if (name) updateData.name = String(name).trim();
    if (phone !== undefined) updateData.phoneNumber = phone?.trim() || null;
    if (requestedRole) {
      const validRoles = ['MANAGER', 'ACCOUNTANT', 'GUIDE', 'OWNER'];
      if (validRoles.includes(requestedRole)) {
        updateData.agencyRole = requestedRole;
      }
    }
    if (status) {
      const validStatuses = ['Active', 'Suspended'];
      if (validStatuses.includes(status)) {
        if (targetRole === 'OWNER' && status === 'Suspended') {
          throw ApiError.badRequest('Şirkət rəhbərinin statusu dondurula bilməz.');
        }
        updateData.status = status;
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.user.update({
        where: { id: memberId },
        data: updateData,
        select: {
          id: true,
          name: true,
          email: true,
          agencyRole: true,
          phoneNumber: true,
          status: true,
          createdAt: true,
        },
      });

      if (updateData.status === 'Suspended') {
        await revokeAllUserSessions(memberId, 'MEMBER_SUSPENDED', tx);
      }

      return saved;
    });

    try {
      const audId = await generateUniqueId('AUD', 'auditLog');
      await prisma.auditLog.create({
        data: {
          id: audId,
          tenantId: companyId,
          entityName: 'TeamMember',
          entityId: memberId,
          action: 'UPDATE',
          performedBy: `${inviterUser?.name || 'Rəhbər'} (${inviterRole})`,
          oldValues: JSON.stringify({ role: user.agencyRole, status: user.status }),
          newValues: JSON.stringify(updateData),
          createdAt: new Date(),
        },
      });
    } catch (e) {
      console.error('Failed to write audit log:', e);
    }

    return updated;
  }

  async removeMember(companyId, inviterUser, memberId) {
    const isSuperAdmin = inviterUser?.role === ROLES.SUPERADMIN;
    const inviterRole = isSuperAdmin ? 'OWNER' : (inviterUser?.agencyRole || '').toUpperCase();
    if (inviterRole !== 'OWNER' && inviterRole !== 'MANAGER') {
      throw ApiError.forbidden('Əməkdaşı silmək üçün səlahiyyətiniz çatmır.');
    }

    const user = await prisma.user.findFirst({
      where: { id: memberId, companyId, deletedAt: null },
    });

    if (!user) {
      throw ApiError.notFound('Əməkdaş tapılmadı.');
    }

    const targetRole = (user.agencyRole || 'GUIDE').toUpperCase();
    if (targetRole === 'OWNER') {
      throw ApiError.badRequest('Şirkət sahibini komandadan silmək mümkün deyil.');
    }

    if (targetRole === 'MANAGER' && inviterRole !== 'OWNER') {
      throw ApiError.forbidden('Meneceri yalnız şirkət rəhbəri silə bilər.');
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: memberId },
        data: {
          companyId: null,
          deletedAt: new Date(),
          status: 'Suspended',
        },
      });
      await revokeAllUserSessions(memberId, 'MEMBER_REMOVED', tx);
    });

    try {
      const audId = await generateUniqueId('AUD', 'auditLog');
      await prisma.auditLog.create({
        data: {
          id: audId,
          tenantId: companyId,
          entityName: 'TeamMember',
          entityId: memberId,
          action: 'REMOVE',
          performedBy: `${inviterUser?.name || 'Rəhbər'} (${inviterRole})`,
          oldValues: JSON.stringify({ name: user.name, email: user.email, role: user.agencyRole }),
          createdAt: new Date(),
        },
      });
    } catch (e) {
      console.error('Failed to write audit log:', e);
    }

    return { success: true, message: 'Əməkdaş komandadan uğurla silindi və bütün sessiyaları ləğv edildi.' };
  }

  async resetMemberPassword(companyId, inviterUser, memberId, newPassword) {
    const isSuperAdmin = inviterUser?.role === ROLES.SUPERADMIN;
    const inviterRole = isSuperAdmin ? 'OWNER' : (inviterUser?.agencyRole || '').toUpperCase();
    if (inviterRole !== 'OWNER' && inviterRole !== 'MANAGER') {
      throw ApiError.forbidden('Şifrəni sıfırlamaq üçün səlahiyyətiniz çatmır.');
    }

    const user = await prisma.user.findFirst({
      where: { id: memberId, companyId, deletedAt: null },
    });

    if (!user) {
      throw ApiError.notFound('Əməkdaş tapılmadı.');
    }

    const targetRole = (user.agencyRole || 'GUIDE').toUpperCase();

    // Rol iyerarxiyası: MANAGER nə OWNER-in, nə də digər MANAGER-in şifrəsini sıfırlaya bilməz
    if (targetRole === 'OWNER' && inviterRole !== 'OWNER') {
      throw ApiError.forbidden('Şirkət rəhbərinin şifrəsini yalnız rəhbər özü dəyişə bilər.');
    }
    if (targetRole === 'MANAGER' && inviterRole !== 'OWNER') {
      throw ApiError.forbidden('Menecerin şifrəsini yalnız şirkət rəhbəri sıfırlaya bilər.');
    }

    // Kriptoqrafik təhlükəsiz müvəqqəti şifrə generasiyası
    const plainPassword = newPassword?.trim() || generateSecureTempPassword();
    if (plainPassword.length < 8) {
      throw ApiError.badRequest('Yeni şifrə ən azı 8 simvoldan ibarət olmalıdır.');
    }
    const hashedPassword = await bcrypt.hash(plainPassword, 10);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: memberId },
        data: { password: hashedPassword, hashAlgorithm: 'BCRYPT' },
      });
      await revokeAllUserSessions(memberId, 'PASSWORD_RESET_BY_ADMIN', tx);
    });

    try {
      const audId = await generateUniqueId('AUD', 'auditLog');
      await prisma.auditLog.create({
        data: {
          id: audId,
          tenantId: companyId,
          entityName: 'TeamMember',
          entityId: memberId,
          action: 'RESET_PASSWORD',
          performedBy: `${inviterUser?.name || 'Rəhbər'} (${inviterRole})`,
          newValues: JSON.stringify({ email: user.email, note: 'Şifrə rəhbərlik tərəfindən sıfırlandı, sessiyalar ləğv edildi' }),
          createdAt: new Date(),
        },
      });
    } catch (e) {
      console.error('Audit log error:', e);
    }

    return {
      success: true,
      message: `'${user.name}' adlı əməkdaşın şifrəsi uğurla yeniləndi və bütün aktiv sessiyaları sonlandırıldı.`,
      tempPassword: plainPassword,
      email: user.email,
      name: user.name,
    };
  }

  async toggleMemberStatus(companyId, inviterUser, memberId) {
    const isSuperAdmin = inviterUser?.role === ROLES.SUPERADMIN;
    const inviterRole = isSuperAdmin ? 'OWNER' : (inviterUser?.agencyRole || '').toUpperCase();
    if (inviterRole !== 'OWNER' && inviterRole !== 'MANAGER') {
      throw ApiError.forbidden('Statusu dəyişmək üçün səlahiyyətiniz çatmır.');
    }

    const user = await prisma.user.findFirst({
      where: { id: memberId, companyId, deletedAt: null },
    });

    if (!user) {
      throw ApiError.notFound('Əməkdaş tapılmadı.');
    }

    const targetRole = (user.agencyRole || 'GUIDE').toUpperCase();
    if (targetRole === 'OWNER') {
      if (inviterRole !== 'OWNER') {
        throw ApiError.forbidden('Şirkət rəhbərinin statusunu dəyişmək səlahiyyətiniz yoxdur.');
      }
      throw ApiError.badRequest('Şirkət rəhbərinin statusu dondurula bilməz.');
    }

    if (targetRole === 'MANAGER' && inviterRole !== 'OWNER') {
      throw ApiError.forbidden('Menecerin statusunu yalnız şirkət rəhbəri dəyişə bilər.');
    }

    const nextStatus = user.status === 'Active' ? 'Suspended' : 'Active';

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.user.update({
        where: { id: memberId },
        data: { status: nextStatus },
        select: {
          id: true,
          name: true,
          email: true,
          status: true,
          agencyRole: true,
        },
      });

      if (nextStatus === 'Suspended') {
        await revokeAllUserSessions(memberId, 'MEMBER_SUSPENDED', tx);
      }

      return saved;
    });

    try {
      const audId = await generateUniqueId('AUD', 'auditLog');
      await prisma.auditLog.create({
        data: {
          id: audId,
          tenantId: companyId,
          entityName: 'TeamMember',
          entityId: memberId,
          action: nextStatus === 'Suspended' ? 'SUSPEND' : 'ACTIVATE',
          performedBy: `${inviterUser?.name || 'Rəhbər'} (${inviterRole})`,
          oldValues: JSON.stringify({ status: user.status }),
          newValues: JSON.stringify({ status: nextStatus }),
          createdAt: new Date(),
        },
      });
    } catch (e) {
      console.error('Audit log error:', e);
    }

    return {
      success: true,
      status: updated.status,
      message:
        nextStatus === 'Suspended'
          ? `'${user.name}' adlı əməkdaşın girişi donduruldu və sessiyaları sonlandırıldı.`
          : `'${user.name}' adlı əməkdaşın girişi yenidən aktivləşdirildi.`,
      user: updated,
    };
  }

  getPermissionsMatrix() {
    return [
      {
        module: 'Turların İdarəsi (Tours)',
        description: 'Tur yaratmaq, redaktə etmək, qiymət və proqramı dəyişmək',
        owner: 'Tam Giriş (Yarat / Redaktə / Sil)',
        manager: 'Tam Giriş (Yarat / Redaktə)',
        accountant: 'Yalnız Baxış',
        guide: 'Giriş Yoxdur',
      },
      {
        module: 'Sifarişlər və Minik (Bookings)',
        description: 'Bilet satışları, sərnişin manifesti və yer nömrələri',
        owner: 'Tam Giriş (Bax / İxrac / Ləğv)',
        manager: 'Tam Giriş (Bax / İxrac / Ləğv)',
        accountant: 'Yalnız Baxış & Maliyyə İxracı',
        guide: 'Yalnız Sərnişin Siyahısı',
      },
      {
        module: 'QR Bilet Check-in (Minik Skaneri)',
        description: 'Avtobusa minik zamanı QR kodların skan edilməsi',
        owner: 'Bəli',
        manager: 'Bəli',
        accountant: 'Xeyr',
        guide: 'Əsas Səlahiyyət (Bəli)',
      },
      {
        module: 'Maliyyə Balansı və Çıxarış (Finance & Payouts)',
        description: 'Balans, bank hesabına çıxarış sorğuları və dövriyyə',
        owner: 'Tam Giriş & Təsdiq',
        manager: 'Yalnız İcmal Göstəriciləri',
        accountant: 'Tam Giriş (Sorğu Göndər / İxrac)',
        guide: 'Giriş Yoxdur',
      },
      {
        module: 'Abunəlik Planları və Fakturalar (Subscriptions)',
        description: 'Tarif dəyişimi, ödəniş fakturaları və invoyslar',
        owner: 'Tam Giriş & Plan Keçidi',
        manager: 'Giriş Yoxdur',
        accountant: 'Fakturalara Baxış & Çap',
        guide: 'Giriş Yoxdur',
      },
      {
        module: 'Komanda və Giriş İcazələri (RBAC Team)',
        description: 'Yeni işçilər əlavə etmək, rolları dəyişmək, şifrələr',
        owner: 'Tam Nəzarət',
        manager: 'Yalnız Bələdçi / Mühasib Əlavə Etmək',
        accountant: 'Giriş Yoxdur',
        guide: 'Giriş Yoxdur',
      },
      {
        module: 'API Açarları və Sistem İnteqrasiyası',
        description: 'Tərəfdaş sayt və proqramlar üçün API açarları',
        owner: 'Tam Giriş',
        manager: 'Giriş Yoxdur',
        accountant: 'Yalnız Baxış',
        guide: 'Giriş Yoxdur',
      },
    ];
  }

  async getActivityLogs(companyId, query = {}) {
    const { action, search, limit } = query;
    const where = { tenantId: companyId };

    if (action && action !== 'ALL') {
      where.action = action;
    }

    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { performedBy: { contains: q } },
        { entityName: { contains: q } },
        { newValues: { contains: q } },
        { oldValues: { contains: q } },
      ];
    }

    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));

    const logs = await prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
    });

    return logs.map((l) => ({
      id: l.id,
      entityName: l.entityName,
      entityId: l.entityId,
      action: l.action,
      performedBy: l.performedBy || 'Sistem',
      oldValues: l.oldValues,
      newValues: l.newValues,
      details: l.newValues || l.oldValues || '—',
      createdAt: l.createdAt,
    }));
  }
}

export const teamsService = new TeamsService();
export default teamsService;
