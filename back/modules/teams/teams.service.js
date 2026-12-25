import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import prisma from '../../config/db.js';
import env from '../../config/env.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import { ApiError } from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';
import { resolveCompanyPlan, getPlanQuotas, getPlanEntitlements } from '../subscriptions/plan.helper.js';
import { notificationsService } from '../notifications/notifications.service.js';

const INVITE_TTL_HOURS = 72;

const generateSecureTempPassword = () => crypto.randomBytes(8).toString('base64url');
const generateInviteToken = () => crypto.randomBytes(32).toString('hex');
const hashInviteToken = (rawToken) =>
  crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');

const buildVendorBaseUrl = (requestOrigin = '') => {
  if (requestOrigin) {
    try {
      const parsed = new URL(requestOrigin);
      const envVendorUrl = (process.env.FRONTEND_VENDOR_URL || '').trim().replace(/\/+$/, '');
      if (envVendorUrl && envVendorUrl.startsWith(parsed.origin)) {
        return envVendorUrl;
      }
      if (parsed.pathname.startsWith('/vendor') || parsed.port === '5173') {
        return `${parsed.origin}/vendor`;
      }
      if (envVendorUrl) return envVendorUrl;
      return `${parsed.origin}/vendor`;
    } catch {
      // fallback below
    }
  }
  if (process.env.FRONTEND_VENDOR_URL && process.env.FRONTEND_VENDOR_URL.trim()) {
    return process.env.FRONTEND_VENDOR_URL.trim().replace(/\/+$/, '');
  }
  const webUrl = (env.FRONTEND_WEB_URL || 'http://localhost:5173').replace(/\/+$/, '');
  return `${webUrl}/vendor`;
};

const formatInviteItem = (inv, now = new Date()) => {
  const isExpired = inv.status === 'PENDING' && new Date(inv.expiresAt) <= now;
  return {
    id: inv.id,
    companyId: inv.companyId,
    email: inv.email,
    role: (inv.agencyRole || 'GUIDE').toUpperCase(),
    agencyRole: (inv.agencyRole || 'GUIDE').toUpperCase(),
    invitedName: inv.invitedName || null,
    note: inv.note || null,
    status: isExpired ? 'EXPIRED' : inv.status,
    invitedById: inv.invitedById || null,
    invitedByName: inv.invitedByName || 'Şirkət Rəhbəri',
    expiresAt: inv.expiresAt,
    acceptedAt: inv.acceptedAt || null,
    acceptedUserId: inv.acceptedUserId || null,
    createdAt: inv.createdAt,
  };
};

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
  async getCompanyQuotaSummary(companyId, companyRecord = null) {
    const now = new Date();
    const company =
      companyRecord ||
      (await prisma.company.findFirst({
        where: { id: companyId, deletedAt: null },
        include: { plan: true },
      }));

    let planName = 'Starter';
    let maxMembers = 1;
    let canUseTeamRBAC = false;

    if (company) {
      const plan = await resolveCompanyPlan(company);
      planName = plan?.name || company.plan?.name || 'Starter';
      const quotas = getPlanQuotas(plan);
      const entitlements = getPlanEntitlements(plan);
      maxMembers = quotas.maxMembers;
      canUseTeamRBAC = Boolean(entitlements.canUseTeamRBAC) || maxMembers > 1 || maxMembers === -1;
    }

    const [activeMembers, pendingInvites] = await Promise.all([
      prisma.user.count({
        where: { companyId, deletedAt: null },
      }),
      prisma.companyInvite.count({
        where: {
          companyId,
          status: 'PENDING',
          expiresAt: { gt: now },
        },
      }),
    ]);

    const usedSlots = activeMembers + pendingInvites;
    const rbacRestricted = !canUseTeamRBAC && maxMembers <= 1;

    return {
      planName,
      maxMembers,
      activeMembers,
      pendingInvites,
      usedSlots,
      remainingSlots: maxMembers === -1 ? -1 : Math.max(0, maxMembers - usedSlots),
      canUseTeamRBAC,
      rbacRestricted,
    };
  }

  async getTeamMembers(companyId) {
    const now = new Date();
    const [users, rawInvites, quota] = await Promise.all([
      prisma.user.findMany({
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
      }),
      prisma.companyInvite.findMany({
        where: { companyId },
        orderBy: { createdAt: 'desc' },
      }),
      this.getCompanyQuotaSummary(companyId),
    ]);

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

    const invites = rawInvites.map((inv) => formatInviteItem(inv, now));
    const activePendingCount = invites.filter((inv) => inv.status === 'PENDING').length;

    const kpis = {
      total: members.length,
      managers: members.filter((m) => m.agencyRole === 'MANAGER').length,
      accountants: members.filter((m) => m.agencyRole === 'ACCOUNTANT').length,
      guides: members.filter((m) => m.agencyRole === 'GUIDE').length,
      pendingInvites: activePendingCount,
    };

    return { members, invites, kpis, quota };
  }

  async getCompanyInvites(companyId) {
    const now = new Date();
    const [rawInvites, quota] = await Promise.all([
      prisma.companyInvite.findMany({
        where: { companyId },
        orderBy: { createdAt: 'desc' },
      }),
      this.getCompanyQuotaSummary(companyId),
    ]);
    return {
      invites: rawInvites.map((inv) => formatInviteItem(inv, now)),
      quota,
    };
  }

  async _sendInviteEmailSafe({ email, companyName, invitedByName, role, inviteUrl }) {
    try {
      const roleLabels = {
        MANAGER: 'Menecer',
        ACCOUNTANT: 'Mühasib',
        GUIDE: 'Bələdçi',
        OWNER: 'Şirkət Rəhbəri',
      };
      const roleLabel = roleLabels[role] || role;
      await notificationsService.send({
        email,
        type: 'TEAM_INVITE',
        title: `${companyName} komandasına dəvət (${roleLabel})`,
        message: `${invitedByName || 'Şirkət rəhbərliyi'} sizi "${companyName}" agentliyinin TOURSALES Tərəfdaş Portalına "${roleLabel}" rolu ilə dəvət etdi.\n\nHesabınızı tamamlamaq və komandaya qoşulmaq üçün aşağıdakı linkə daxil olun (72 saat etibarlıdır):\n${inviteUrl}`,
      });
    } catch (err) {
      console.error('[Team Invite Email Error]', err?.message || err);
    }
  }

  async inviteMember(
    companyId,
    inviterUser,
    { name, invitedName, note, email, phone, role, password, mode },
    requestOrigin = ''
  ) {
    const isSuperAdmin = inviterUser?.role === ROLES.SUPERADMIN;
    const inviterRole = isSuperAdmin ? 'OWNER' : (inviterUser?.agencyRole || '').toUpperCase();
    if (inviterRole !== 'OWNER' && inviterRole !== 'MANAGER') {
      throw ApiError.forbidden('Yalnız şirkət rəhbəri və ya meneceri yeni əməkdaş dəvət edə bilər.');
    }

    const assignedRole = (role || 'GUIDE').toUpperCase();
    if (inviterRole === 'MANAGER' && (assignedRole === 'OWNER' || assignedRole === 'MANAGER')) {
      throw ApiError.forbidden('Menecer yalnız Bələdçi və ya Mühasib dəvət edə bilər.');
    }

    const company = await prisma.company.findFirst({
      where: { id: companyId, deletedAt: null },
      include: { plan: true },
    });
    if (!company) {
      throw ApiError.notFound('Agentlik tapılmadı.');
    }

    // 1. Abunəlik planı üzrə komanda üzvü kvotasının yoxlanılması (Aktivlər + Gözləyən Dəvətlər)
    const quota = await this.getCompanyQuotaSummary(companyId, company);

    if (quota.rbacRestricted) {
      throw ApiError.forbidden(
        `'${quota.planName}' planınız yeni işçi hesabı və RBAC icazəsini dəstəkləmir. Əməkdaş əlavə etmək üçün abunəlik planınızı yüksəldin.`
      );
    }

    if (quota.maxMembers !== -1 && quota.usedSlots >= quota.maxMembers) {
      throw ApiError.badRequest(
        `Abunəlik planınızın komanda üzvü limiti (${quota.maxMembers} nəfər — ${quota.activeMembers} aktiv + ${quota.pendingInvites} gözləyən dəvət) dolmuşdur. Daha çox əməkdaş əlavə etmək üçün planınızı yüksəldin və ya gözləyən dəvəti ləğv edin.`
      );
    }

    const normalizedEmail = String(email || '').toLowerCase().trim();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw ApiError.badRequest('Düzgün e-poçt ünvanı daxil edin.');
    }

    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existing) {
      throw ApiError.badRequest('Bu e-poçt ünvanı ilə artıq sistemdə istifadəçi mövcuddur.');
    }

    const validRoles = ['MANAGER', 'ACCOUNTANT', 'GUIDE', 'OWNER'];
    const safeRole = validRoles.includes(assignedRole) ? assignedRole : 'GUIDE';

    // Direct mode yalnız açıq şəkildə password və name veriləndə işləyir (geri uyğunluq)
    const isDirectCreate = mode === 'DIRECT' || (Boolean(password?.trim()) && Boolean(name?.trim()));

    if (isDirectCreate) {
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
        mode: 'DIRECT',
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
      };
    }

    // Eurotech Dəvət Linki axını (əsas axın)
    const now = new Date();
    const existingPendingInvite = await prisma.companyInvite.findFirst({
      where: {
        companyId,
        email: normalizedEmail,
        status: 'PENDING',
        expiresAt: { gt: now },
      },
    });

    if (existingPendingInvite) {
      throw ApiError.badRequest(
        'Bu e-poçt ünvanı üçün artıq aktiv dəvət linki mövcuddur. "Gözləyən Dəvətlər" siyahısından yeni link yarada və ya köhnəni ləğv edə bilərsiniz.'
      );
    }

    const rawToken = generateInviteToken();
    const tokenHash = hashInviteToken(rawToken);
    const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 60 * 60 * 1000);
    const inviteId = await generateUniqueId('INV', 'companyInvite');

    const createdInvite = await prisma.companyInvite.create({
      data: {
        id: inviteId,
        companyId,
        email: normalizedEmail,
        agencyRole: safeRole,
        invitedName: (invitedName || name || '').trim() || null,
        note: note?.trim() || null,
        tokenHash,
        status: 'PENDING',
        invitedById: inviterUser?.id || null,
        invitedByName: inviterUser?.name || 'Şirkət Rəhbəri',
        expiresAt,
      },
    });

    const inviteUrl = `${buildVendorBaseUrl(requestOrigin)}/join?token=${rawToken}`;

    await this._sendInviteEmailSafe({
      email: normalizedEmail,
      companyName: company.name,
      invitedByName: inviterUser?.name,
      role: safeRole,
      inviteUrl,
    });

    try {
      const audId = await generateUniqueId('AUD', 'auditLog');
      await prisma.auditLog.create({
        data: {
          id: audId,
          tenantId: companyId,
          entityName: 'TeamInvite',
          entityId: createdInvite.id,
          action: 'INVITE_LINK',
          performedBy: `${inviterUser?.name || 'Rəhbər'} (${inviterRole})`,
          newValues: JSON.stringify({
            email: normalizedEmail,
            role: safeRole,
            invitedName: createdInvite.invitedName,
            expiresAt,
          }),
          createdAt: new Date(),
        },
      });
    } catch (e) {
      console.error('Failed to write invite audit log:', e);
    }

    return {
      mode: 'INVITE_LINK',
      invite: formatInviteItem(createdInvite, now),
      inviteUrl,
    };
  }

  async resendInvite(companyId, inviterUser, inviteId, requestOrigin = '') {
    const isSuperAdmin = inviterUser?.role === ROLES.SUPERADMIN;
    const inviterRole = isSuperAdmin ? 'OWNER' : (inviterUser?.agencyRole || '').toUpperCase();
    if (inviterRole !== 'OWNER' && inviterRole !== 'MANAGER') {
      throw ApiError.forbidden('Dəvət linkini yeniləmək üçün səlahiyyətiniz çatmır.');
    }

    const invite = await prisma.companyInvite.findFirst({
      where: { id: inviteId, companyId },
      include: { company: { include: { plan: true } } },
    });

    if (!invite) {
      throw ApiError.notFound('Dəvət tapılmadı.');
    }

    if (invite.status === 'ACCEPTED') {
      throw ApiError.badRequest('Bu dəvət artıq qəbul edilib.');
    }

    const now = new Date();
    const currentlyActiveSlot = invite.status === 'PENDING' && new Date(invite.expiresAt) > now;
    if (!currentlyActiveSlot) {
      const quota = await this.getCompanyQuotaSummary(companyId, invite.company);
      if (quota.rbacRestricted) {
        throw ApiError.forbidden(
          `'${quota.planName}' planınız yeni əməkdaş dəvətini dəstəkləmir.`
        );
      }
      if (quota.maxMembers !== -1 && quota.usedSlots >= quota.maxMembers) {
        throw ApiError.badRequest(
          `Komanda üzvü limitiniz (${quota.maxMembers} nəfər) doludur. Yeni dəvət göndərmək üçün limit boşaldın və ya planı yüksəldin.`
        );
      }
    }

    const rawToken = generateInviteToken();
    const tokenHash = hashInviteToken(rawToken);
    const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 60 * 60 * 1000);

    const updated = await prisma.companyInvite.update({
      where: { id: inviteId },
      data: {
        tokenHash,
        status: 'PENDING',
        expiresAt,
        invitedById: inviterUser?.id || invite.invitedById,
        invitedByName: inviterUser?.name || invite.invitedByName,
      },
    });

    const inviteUrl = `${buildVendorBaseUrl(requestOrigin)}/join?token=${rawToken}`;

    await this._sendInviteEmailSafe({
      email: invite.email,
      companyName: invite.company?.name || 'Turizm Agentliyi',
      invitedByName: inviterUser?.name,
      role: invite.agencyRole,
      inviteUrl,
    });

    try {
      const audId = await generateUniqueId('AUD', 'auditLog');
      await prisma.auditLog.create({
        data: {
          id: audId,
          tenantId: companyId,
          entityName: 'TeamInvite',
          entityId: invite.id,
          action: 'INVITE_RESEND',
          performedBy: `${inviterUser?.name || 'Rəhbər'} (${inviterRole})`,
          newValues: JSON.stringify({ email: invite.email, role: invite.agencyRole, expiresAt }),
          createdAt: new Date(),
        },
      });
    } catch (e) {
      console.error('Failed to write resend audit log:', e);
    }

    return {
      invite: formatInviteItem(updated, new Date()),
      inviteUrl,
    };
  }

  async revokeInvite(companyId, inviterUser, inviteId) {
    const isSuperAdmin = inviterUser?.role === ROLES.SUPERADMIN;
    const inviterRole = isSuperAdmin ? 'OWNER' : (inviterUser?.agencyRole || '').toUpperCase();
    if (inviterRole !== 'OWNER' && inviterRole !== 'MANAGER') {
      throw ApiError.forbidden('Dəvəti ləğv etmək üçün səlahiyyətiniz çatmır.');
    }

    const invite = await prisma.companyInvite.findFirst({
      where: { id: inviteId, companyId },
    });

    if (!invite) {
      throw ApiError.notFound('Dəvət tapılmadı.');
    }

    if (invite.status === 'ACCEPTED') {
      throw ApiError.badRequest('Artıq qəbul edilmiş dəvəti ləğv etmək mümkün deyil.');
    }

    await prisma.companyInvite.update({
      where: { id: inviteId },
      data: {
        status: 'REVOKED',
        expiresAt: new Date(),
      },
    });

    try {
      const audId = await generateUniqueId('AUD', 'auditLog');
      await prisma.auditLog.create({
        data: {
          id: audId,
          tenantId: companyId,
          entityName: 'TeamInvite',
          entityId: invite.id,
          action: 'INVITE_REVOKE',
          performedBy: `${inviterUser?.name || 'Rəhbər'} (${inviterRole})`,
          oldValues: JSON.stringify({ status: invite.status, email: invite.email }),
          newValues: JSON.stringify({ status: 'REVOKED' }),
          createdAt: new Date(),
        },
      });
    } catch (e) {
      console.error('Failed to write revoke audit log:', e);
    }

    return { success: true, message: 'Dəvət linki ləğv edildi və kvota yeri azad olundu.' };
  }

  async verifyInviteToken(rawToken) {
    if (!rawToken || String(rawToken).trim().length < 16) {
      throw ApiError.badRequest('Dəvət linki etibarsızdır və ya token çatışmır.');
    }

    const tokenHash = hashInviteToken(String(rawToken).trim());
    const invite = await prisma.companyInvite.findUnique({
      where: { tokenHash },
      include: {
        company: {
          select: { id: true, name: true, logoUrl: true, status: true, deletedAt: true },
        },
      },
    });

    if (!invite || !invite.company || invite.company.deletedAt) {
      throw ApiError.notFound('Dəvət linki tapılmadı və ya artıq etibarsızdır.');
    }

    if (invite.status === 'ACCEPTED') {
      throw ApiError.badRequest('Bu dəvət linki artıq istifadə olunub. Hesabınıza daxil ola bilərsiniz.');
    }

    if (invite.status === 'REVOKED') {
      throw ApiError.badRequest('Bu dəvət linki agentlik rəhbərliyi tərəfindən ləğv edilib.');
    }

    if (invite.status === 'EXPIRED' || new Date(invite.expiresAt) <= new Date()) {
      if (invite.status === 'PENDING') {
        await prisma.companyInvite.update({
          where: { id: invite.id },
          data: { status: 'EXPIRED' },
        });
      }
      throw ApiError.badRequest('Bu dəvət linkinin etibarlılıq müddəti bitib. Agentlikdən yeni dəvət linki istəyin.');
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: invite.email.toLowerCase().trim() },
      select: { id: true },
    });
    if (existingUser) {
      throw ApiError.badRequest('Bu e-poçt ünvanı ilə sistemdə artıq hesab mövcuddur.');
    }

    return {
      valid: true,
      inviteId: invite.id,
      email: invite.email,
      invitedName: invite.invitedName || '',
      note: invite.note || null,
      role: (invite.agencyRole || 'GUIDE').toUpperCase(),
      companyId: invite.company.id,
      companyName: invite.company.name,
      companyLogo: invite.company.logoUrl || null,
      invitedByName: invite.invitedByName || 'Şirkət Rəhbəri',
      expiresAt: invite.expiresAt,
    };
  }

  async acceptInvite(rawToken, { name, phone, password }) {
    if (!rawToken || String(rawToken).trim().length < 16) {
      throw ApiError.badRequest('Dəvət tokeni etibarsızdır.');
    }
    const cleanName = String(name || '').trim();
    if (cleanName.length < 2) {
      throw ApiError.badRequest('Ad və soyad minimum 2 simvol olmalıdır.');
    }
    const cleanPassword = String(password || '');
    if (cleanPassword.length < 8) {
      throw ApiError.badRequest('Şifrə ən azı 8 simvoldan ibarət olmalıdır.');
    }

    const tokenHash = hashInviteToken(String(rawToken).trim());
    const hashedPassword = await bcrypt.hash(cleanPassword, 10);
    const now = new Date();

    const createdResult = await prisma.$transaction(async (tx) => {
      const invite = await tx.companyInvite.findUnique({
        where: { tokenHash },
        include: {
          company: { include: { plan: true } },
        },
      });

      if (!invite || !invite.company || invite.company.deletedAt) {
        throw ApiError.notFound('Dəvət linki tapılmadı və ya etibarsızdır.');
      }
      if (invite.status === 'ACCEPTED') {
        throw ApiError.badRequest('Bu dəvət linki artıq istifadə olunub.');
      }
      if (invite.status === 'REVOKED') {
        throw ApiError.badRequest('Bu dəvət linki ləğv edilib.');
      }
      if (invite.status === 'EXPIRED' || new Date(invite.expiresAt) <= now) {
        await tx.companyInvite.update({
          where: { id: invite.id },
          data: { status: 'EXPIRED' },
        });
        throw ApiError.badRequest('Dəvət linkinin müddəti bitib.');
      }

      const normalizedEmail = invite.email.toLowerCase().trim();
      const existingUser = await tx.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      });
      if (existingUser) {
        throw ApiError.badRequest('Bu e-poçt ünvanı ilə artıq istifadəçi mövcuddur.');
      }

      const userId = await generateUniqueId('U', 'user');
      const newUser = await tx.user.create({
        data: {
          id: userId,
          name: cleanName,
          email: normalizedEmail,
          password: hashedPassword,
          hashAlgorithm: 'BCRYPT',
          role: 'Vendor',
          agencyRole: (invite.agencyRole || 'GUIDE').toUpperCase(),
          companyId: invite.companyId,
          phoneNumber: phone ? String(phone).trim() : null,
          status: 'Active',
          createdAt: now,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          agencyRole: true,
          companyId: true,
          phoneNumber: true,
          status: true,
          createdAt: true,
        },
      });

      await tx.companyInvite.update({
        where: { id: invite.id },
        data: {
          status: 'ACCEPTED',
          acceptedAt: now,
          acceptedUserId: newUser.id,
        },
      });

      return {
        user: newUser,
        inviteId: invite.id,
        companyId: invite.companyId,
        companyName: invite.company.name,
      };
    });

    try {
      const audId = await generateUniqueId('AUD', 'auditLog');
      await prisma.auditLog.create({
        data: {
          id: audId,
          tenantId: createdResult.companyId,
          entityName: 'TeamInvite',
          entityId: createdResult.inviteId,
          action: 'INVITE_ACCEPT',
          performedBy: `${createdResult.user.name} (${createdResult.user.agencyRole})`,
          newValues: JSON.stringify({
            userId: createdResult.user.id,
            email: createdResult.user.email,
            role: createdResult.user.agencyRole,
          }),
          createdAt: new Date(),
        },
      });
    } catch (e) {
      console.error('Failed to write invite accept audit log:', e);
    }

    return createdResult;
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
      {
        module: 'Dəstək Biletləri (Support)',
        description: 'Agentliyin platforma dəstəyinə açdığı müraciətlər və qiymətləndirmə',
        owner: 'Tam Giriş (Bütün Şöbələr)',
        manager: 'Tam Giriş (Bütün Şöbələr)',
        accountant: 'Yalnız Maliyyə Biletləri & Ulduz',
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
        { performedBy: { contains: q, mode: 'insensitive' } },
        { entityName: { contains: q, mode: 'insensitive' } },
        { newValues: { contains: q, mode: 'insensitive' } },
        { oldValues: { contains: q, mode: 'insensitive' } },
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
