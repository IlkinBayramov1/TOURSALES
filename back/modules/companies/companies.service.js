import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import prisma from '../../config/db.js';
import { generateExcel } from '../../utils/excel-generator.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import ApiError from '../../core/api.error.js';
import { ROLES } from '../../config/constants.js';
import { resolveRegionStops } from '../../config/azRegions.js';

const SALES_TYPES = ['TICKET_SALE', 'TICKET_SALE_DEPOSIT', 'TICKET_SALE_BALANCE', 'HOTEL_SALE', 'CUSTOM_TOUR_SALE'];

const COMPANY_STATUS_MAP = {
  active: 'Active',
  pending: 'Pending',
  suspended: 'Suspended',
  rejected: 'Rejected'
};

const normalizeCompanyStatus = (status) => {
  if (!status) return null;
  const key = String(status).trim().toLowerCase();
  return COMPANY_STATUS_MAP[key] || null;
};

function parseTourPackagesSafe(raw) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }

  return list
    .filter((pkg) => pkg && typeof pkg === 'object' && !Array.isArray(pkg))
    .map((pkg, idx) => {
      let inclusions = [];
      const rawInc = pkg.inclusions !== undefined ? pkg.inclusions : pkg.inclusionsText;
      if (Array.isArray(rawInc)) {
        inclusions = rawInc.map((i) => String(i ?? '').trim()).filter(Boolean);
      } else if (typeof rawInc === 'string' && rawInc.trim()) {
        const trimmedInc = rawInc.trim();
        if (trimmedInc.startsWith('[')) {
          try {
            const parsedInc = JSON.parse(trimmedInc);
            if (Array.isArray(parsedInc)) {
              inclusions = parsedInc.map((i) => String(i ?? '').trim()).filter(Boolean);
            }
          } catch {
            inclusions = trimmedInc.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
          }
        } else {
          inclusions = trimmedInc.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        }
      }
      const parsedPrice = Number(pkg.price);
      const parsedSort = Number(pkg.sortOrder);
      return {
        ...pkg,
        id: typeof pkg.id === 'string' ? pkg.id.trim() : String(pkg.id ?? '').trim(),
        name: typeof pkg.name === 'string' ? pkg.name.trim() : String(pkg.name ?? '').trim(),
        price: Number.isFinite(parsedPrice) ? Math.round(parsedPrice * 100) / 100 : 0,
        inclusions,
        sortOrder: Number.isFinite(parsedSort) ? Math.trunc(parsedSort) : idx,
      };
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

const formatDeviceFromUA = (ua = '') => {
  if (ua.includes('Windows')) return 'Windows PC (Chrome / Edge)';
  if (ua.includes('Macintosh')) return 'MacBook (Safari / Chrome)';
  if (ua.includes('iPhone') || ua.includes('iPad')) return 'Apple iOS Mobil Cihazı';
  if (ua.includes('Android')) return 'Android Mobil Cihazı';
  if (ua) return ua.slice(0, 64);
  return 'Veb Brauzer';
};

function formatCompanyResponse(c) {
  if (!c) return null;

  let parsedSocialLinks = {};
  if (c.socialLinks) {
    try {
      parsedSocialLinks = typeof c.socialLinks === 'string' ? JSON.parse(c.socialLinks) : c.socialLinks;
    } catch {
      parsedSocialLinks = {};
    }
  }

  let parsedNotificationSettings = {
    emailBookings: true,
    emailPayouts: true,
    smsAlerts: false,
    marketingTips: false
  };
  if (c.notificationSettings) {
    try {
      parsedNotificationSettings =
        typeof c.notificationSettings === 'string'
          ? JSON.parse(c.notificationSettings)
          : c.notificationSettings;
    } catch {
      // default
    }
  }

  return {
    ...c,
    phone: c.phoneNumber || '',
    bankIban: c.iban || '',
    rating: Number(c.rating) || 0,
    availableBalance: Number(c.availableBalance) || 0,
    pendingBalance: Number(c.pendingBalance) || 0,
    socialLinks: parsedSocialLinks,
    notificationSettings: parsedNotificationSettings
  };
}

class CompaniesService {
  // Vendorun öz profilinə baxması
  async getCompanyProfile(id) {
    const company = await prisma.company.findFirst({
      where: { id, deletedAt: null },
      include: { plan: true }
    });

    if (!company) {
      throw ApiError.notFound('Şirkət profili tapılmadı');
    }

    return formatCompanyResponse(company);
  }

  // Vendorun öz profilini yeniləməsi
  async updateCompanyProfile(id, data, user = null) {
    const previous = await prisma.company.findFirst({
      where: { id, deletedAt: null }
    });

    if (!previous) {
      throw ApiError.notFound('Şirkət profili tapılmadı');
    }

    const isSuperAdmin = user?.role === ROLES.SUPERADMIN;
    const agencyRole = (user?.agencyRole || '').toUpperCase();
    const canEditBanking = isSuperAdmin || agencyRole === 'OWNER' || agencyRole === 'ACCOUNTANT';

    // Əgər dəyişikliyi edən ACCOUNTANT-dırsa, şirkət adını və hüquqi adını dəyişə bilməz
    if (!isSuperAdmin && agencyRole === 'ACCOUNTANT') {
      if (data.name !== undefined && String(data.name).trim() !== previous.name) {
        throw ApiError.forbidden('Mühasib şirkətin adını dəyişə bilməz. Bu əməliyyat üçün rəhbərə müraciət edin.');
      }
      if (data.legalName !== undefined && String(data.legalName).trim() !== (previous.legalName || '')) {
        throw ApiError.forbidden('Mühasib şirkətin rəsmi hüquqi adını dəyişə bilməz.');
      }
    }

    // Bank və VÖEN sahələrinin redaktəsi yalnız OWNER, ACCOUNTANT və ya SuperAdmin üçün icazəlidir (MANAGER qadağandır)
    const rawIbanInput = data.iban !== undefined ? data.iban : data.bankIban;
    const rawSwiftInput = data.swiftBic !== undefined ? data.swiftBic : data.swiftCode;

    const normalizedIban = rawIbanInput !== undefined ? String(rawIbanInput).replace(/\s+/g, '').toUpperCase() : undefined;
    const normalizedSwift = rawSwiftInput !== undefined ? String(rawSwiftInput).replace(/\s+/g, '').toUpperCase() : undefined;
    const normalizedPayout = data.payoutAccount !== undefined ? String(data.payoutAccount).replace(/\s+/g, '').toUpperCase() : undefined;

    const attemptedBankingChange =
      (normalizedIban !== undefined && normalizedIban !== (previous.iban || '')) ||
      (data.bankName !== undefined && String(data.bankName).trim() !== (previous.bankName || '')) ||
      (normalizedSwift !== undefined && normalizedSwift !== (previous.swiftBic || '')) ||
      (data.accountHolder !== undefined) ||
      (data.voen !== undefined && String(data.voen).trim() !== (previous.voen || '')) ||
      (data.bankVoen !== undefined && String(data.bankVoen).trim() !== (previous.bankVoen || '')) ||
      (data.bankCode !== undefined && String(data.bankCode).trim() !== (previous.bankCode || '')) ||
      (normalizedPayout !== undefined && normalizedPayout !== (previous.payoutAccount || ''));

    if (!canEditBanking && attemptedBankingChange) {
      throw ApiError.forbidden(
        'Bank rekvizitlərini və VÖEN məlumatlarını yalnız şirkət rəhbəri (OWNER) və ya mühasib (ACCOUNTANT) dəyişə bilər.'
      );
    }

    const updateData = {};

    if (data.name !== undefined) updateData.name = String(data.name).trim();
    if (data.legalName !== undefined) updateData.legalName = String(data.legalName).trim();
    if (data.phoneNumber !== undefined || data.phone !== undefined) {
      updateData.phoneNumber = String(data.phoneNumber !== undefined ? data.phoneNumber : data.phone).trim();
    }
    if (data.email !== undefined) updateData.email = String(data.email).trim();
    if (data.address !== undefined) updateData.address = String(data.address).trim();
    if (data.city !== undefined) updateData.city = String(data.city).trim();
    if (data.website !== undefined) updateData.website = String(data.website).trim();
    if (data.description !== undefined) updateData.description = String(data.description).trim();
    if (data.workingHours !== undefined) updateData.workingHours = String(data.workingHours).trim();
    if (data.logoUrl !== undefined) updateData.logoUrl = data.logoUrl;
    if (data.coverUrl !== undefined) updateData.coverUrl = data.coverUrl;

    if (data.socialLinks !== undefined) {
      updateData.socialLinks = typeof data.socialLinks === 'object' ? JSON.stringify(data.socialLinks) : data.socialLinks;
    }

    if (canEditBanking) {
      if (normalizedIban !== undefined) updateData.iban = normalizedIban;
      if (data.bankName !== undefined) updateData.bankName = String(data.bankName).trim();
      if (data.voen !== undefined) updateData.voen = String(data.voen).trim();
      if (data.bankVoen !== undefined) updateData.bankVoen = String(data.bankVoen).trim();
      if (data.bankCode !== undefined) updateData.bankCode = String(data.bankCode).trim();
      if (normalizedSwift !== undefined) updateData.swiftBic = normalizedSwift;
      if (normalizedPayout !== undefined) updateData.payoutAccount = normalizedPayout;
      if (data.accountantName !== undefined) updateData.accountantName = String(data.accountantName).trim();
      if (data.accountantPhone !== undefined) updateData.accountantPhone = String(data.accountantPhone).trim();
    }

    if (data.notificationSettings !== undefined) {
      updateData.notificationSettings =
        typeof data.notificationSettings === 'object'
          ? JSON.stringify(data.notificationSettings)
          : data.notificationSettings;
    }

    const bankingChanged =
      (updateData.iban !== undefined && updateData.iban !== previous.iban) ||
      (updateData.bankName !== undefined && updateData.bankName !== previous.bankName) ||
      (updateData.payoutAccount !== undefined && updateData.payoutAccount !== previous.payoutAccount) ||
      (updateData.swiftBic !== undefined && updateData.swiftBic !== previous.swiftBic) ||
      (updateData.voen !== undefined && updateData.voen !== previous.voen) ||
      (updateData.bankVoen !== undefined && updateData.bankVoen !== previous.bankVoen);

    const updated = await prisma.company.update({
      where: { id },
      data: updateData,
      include: { plan: true }
    });

    await prisma.auditLog.create({
      data: {
        id: await generateUniqueId('AUD', 'auditLog'),
        tenantId: id,
        entityName: 'Company',
        entityId: id,
        action: bankingChanged ? 'UPDATE_BANKING_DETAILS' : 'UPDATE_COMPANY_PROFILE',
        performedBy: `${user?.name || user?.email || 'Rəhbər'} (${(user?.agencyRole || user?.role || 'OWNER').toUpperCase()})`,
        oldValues: JSON.stringify({
          name: previous.name,
          legalName: previous.legalName,
          email: previous.email,
          voen: previous.voen,
          iban: previous.iban,
          payoutAccount: previous.payoutAccount,
          bankName: previous.bankName
        }),
        newValues: JSON.stringify(updateData)
      }
    }).catch((err) => console.error('[AuditLog] Company profile update error:', err));

    return formatCompanyResponse(updated);
  }

  // Təhlükəsizlik: Şifrənin dəyişdirilməsi (legacy SHA256 dəstəyi + bütün aktiv sessiyaların ləğvi)
  async changePassword(userId, { currentPassword, newPassword }, user = null) {
    if (!currentPassword || !newPassword) {
      throw ApiError.badRequest('Cari və yeni şifrə tələb olunur');
    }

    if (String(newPassword).length < 8) {
      throw ApiError.badRequest('Yeni şifrə ən azı 8 simvoldan ibarət olmalıdır');
    }

    const targetUser = await prisma.user.findFirst({
      where: { id: userId, deletedAt: null }
    });

    if (!targetUser) {
      throw ApiError.notFound('İstifadəçi tapılmadı');
    }

    let isMatch = false;
    if (targetUser.hashAlgorithm === 'SHA256') {
      const legacyHash = crypto.createHash('sha256').update(currentPassword).digest('hex');
      isMatch = targetUser.password === legacyHash;
    } else {
      isMatch = await bcrypt.compare(currentPassword, targetUser.password);
    }

    if (!isMatch) {
      throw ApiError.badRequest('Cari şifrə yanlışdır');
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: {
          password: hashedPassword,
          hashAlgorithm: 'BCRYPT',
          updatedAt: new Date()
        }
      }),
      prisma.session.deleteMany({
        where: { userId }
      }),
      prisma.refreshSession.updateMany({
        where: { userId, revokedAt: null },
        data: {
          revokedAt: new Date(),
          revokeReason: 'PASSWORD_CHANGED'
        }
      })
    ]);

    await prisma.auditLog.create({
      data: {
        id: await generateUniqueId('AUD', 'auditLog'),
        tenantId: targetUser.companyId || 'SYSTEM',
        entityName: 'User',
        entityId: userId,
        action: 'CHANGE_PASSWORD',
        performedBy: `${user?.name || targetUser.name || targetUser.email} (${(user?.agencyRole || targetUser.role || 'VENDOR').toUpperCase()})`,
        newValues: JSON.stringify({ passwordChangedAt: new Date(), sessionsRevoked: true })
      }
    }).catch((err) => console.error('[AuditLog] Password change error:', err));

    return { message: 'Şifrəniz uğurla yeniləndi. Təhlükəsizlik üçün bütün aktiv sessiyalar sonlandırıldı.' };
  }

  // Təhlükəsizlik: Aktiv Sessiyaların Gətirilməsi (saxta 'sess-current' yaratmadan yalnız real DB qeydləri)
  async getActiveSessions(userId, currentToken = null) {
    const [refreshSessions, accessSessions] = await Promise.all([
      prisma.refreshSession.findMany({
        where: {
          userId,
          revokedAt: null,
          expiresAt: { gt: new Date() }
        },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.session.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' }
      })
    ]);

    if (refreshSessions.length > 0) {
      return refreshSessions.map((s, idx) => ({
        id: s.id,
        ipAddress: s.ipAddress || 'Naməlum',
        device: formatDeviceFromUA(s.userAgent || ''),
        userAgent: s.userAgent || '',
        createdAt: s.createdAt,
        isCurrent: idx === 0,
        status: 'Aktiv'
      }));
    }

    return accessSessions.map((s) => ({
      id: s.id,
      ipAddress: 'Aktiv giriş',
      device: formatDeviceFromUA(s.device || ''),
      userAgent: s.device || '',
      createdAt: s.createdAt,
      isCurrent: Boolean(currentToken && s.token === currentToken),
      status: 'Aktiv'
    }));
  }

  // Təhlükəsizlik: Digər Bütün Sessiyaların Ləğv Edilməsi (həm Session, həm RefreshSession)
  async revokeOtherSessions(userId, currentSessionId = null, user = null, currentToken = null) {
    const refreshWhere = {
      userId,
      revokedAt: null
    };
    if (currentSessionId) {
      refreshWhere.id = { not: currentSessionId };
    }

    const sessionWhere = { userId };
    if (currentToken) {
      sessionWhere.token = { not: currentToken };
    } else if (currentSessionId) {
      sessionWhere.id = { not: currentSessionId };
    }

    const [refreshRes, sessionRes] = await prisma.$transaction([
      prisma.refreshSession.updateMany({
        where: refreshWhere,
        data: {
          revokedAt: new Date(),
          revokeReason: 'USER_REVOKED_OTHER_SESSIONS'
        }
      }),
      prisma.session.deleteMany({
        where: sessionWhere
      })
    ]);

    const totalRevoked = refreshRes.count + sessionRes.count;

    await prisma.auditLog.create({
      data: {
        id: await generateUniqueId('AUD', 'auditLog'),
        tenantId: user?.companyId || 'SYSTEM',
        entityName: 'RefreshSession',
        entityId: userId,
        action: 'REVOKE_SESSIONS',
        performedBy: `${user?.name || user?.email || 'İstifadəçi'} (${(user?.agencyRole || user?.role || 'OWNER').toUpperCase()})`,
        newValues: JSON.stringify({
          revokedRefreshSessions: refreshRes.count,
          revokedAccessSessions: sessionRes.count,
          revokedAt: new Date()
        })
      }
    }).catch((err) => console.error('[AuditLog] Revoke sessions error:', err));

    return {
      success: true,
      revokedCount: totalRevoked,
      revokedRefreshSessions: refreshRes.count,
      revokedAccessSessions: sessionRes.count,
      message: 'Digər bütün aktiv sessiyalardan uğurla çıxış edildi.'
    };
  }

  // Şirkətin profil üzrə analitik göstəriciləri
  async getCompanyStats(companyId) {
    const [company, activeTours, totalBookings, totalTurnover, refundRows] = await Promise.all([
      prisma.company.findFirst({
        where: { id: companyId, deletedAt: null },
        include: { plan: true }
      }),
      prisma.tour.count({
        where: { companyId, status: 'Active', deletedAt: null }
      }),
      prisma.booking.count({
        where: { companyId, deletedAt: null }
      }),
      prisma.transaction.aggregate({
        where: { companyId, type: { in: SALES_TYPES }, status: 'Completed' },
        _sum: { amount: true }
      }),
      prisma.transaction.findMany({
        where: { companyId, type: 'REFUND', status: 'Completed' },
        select: { amount: true }
      })
    ]);

    if (!company) {
      throw ApiError.notFound('Şirkət profili tapılmadı');
    }

    const grossSales = Number(totalTurnover?._sum?.amount || 0);
    const totalRefunds = refundRows.reduce((sum, t) => sum + Math.abs(Number(t.amount || 0)), 0);
    const netRevenue = Math.max(0, Number((grossSales - totalRefunds).toFixed(2)));

    return {
      companyId,
      name: company.name || '',
      rating: Number(company.rating || 0),
      status: company.status || 'Active',
      planName: company.plan?.name || 'Standart',
      activeTours,
      totalBookings,
      totalRevenue: netRevenue,
      memberSince: company.createdAt
    };
  }

  // SuperAdmin üçün: Bütün şirkətlərin statistikası ilə siyahısı
  async getAllCompanies(filters = {}) {
    const { search, status } = filters;

    const where = { deletedAt: null };
    if (status && status !== 'ALL') {
      where.status = normalizeCompanyStatus(status) || status;
    }
    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { id: { contains: q, mode: 'insensitive' } },
        { voen: { contains: q, mode: 'insensitive' } }
      ];
    }

    const companies = await prisma.company.findMany({
      where,
      include: {
        plan: true,
        tours: {
          where: { status: 'Active', deletedAt: null },
          select: { id: true }
        },
        transactions: {
          where: { type: { in: [...SALES_TYPES, 'REFUND'] }, status: 'Completed' },
          select: { type: true, amount: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return companies.map((c) => {
      const activeTourCount = c.tours.length;
      const salesSum = c.transactions
        .filter((t) => SALES_TYPES.includes(t.type))
        .reduce((sum, t) => sum + Number(t.amount || 0), 0);
      const refundSum = c.transactions
        .filter((t) => t.type === 'REFUND')
        .reduce((sum, t) => sum + Math.abs(Number(t.amount || 0)), 0);
      const totalTurnover = Math.max(0, Number((salesSum - refundSum).toFixed(2)));

      return {
        id: c.id,
        name: c.name,
        email: c.email,
        phoneNumber: c.phoneNumber,
        voen: c.voen,
        address: c.address,
        iban: c.iban,
        bankName: c.bankName,
        status: c.status,
        rating: Number(c.rating || 0),
        createdAt: c.createdAt,
        activeTourCount,
        totalTurnover,
        planName: c.plan ? c.plan.name : 'Bilinmir'
      };
    });
  }

  // SuperAdmin üçün: Bir şirkətin bütün məlumatları və yaratdığı turlar
  async getCompanyDetails(id) {
    const company = await prisma.company.findFirst({
      where: { id, deletedAt: null },
      include: {
        plan: true,
        tours: {
          where: { deletedAt: null }
        },
        users: {
          where: { deletedAt: null },
          select: { id: true, name: true, email: true, phoneNumber: true, role: true, agencyRole: true, status: true }
        }
      }
    });

    if (!company) return null;

    const [salesAgg, refundRows, bookings, customBids, transactions, payouts] = await Promise.all([
      prisma.transaction.aggregate({
        where: { companyId: id, type: { in: SALES_TYPES }, status: 'Completed' },
        _sum: { amount: true }
      }),
      prisma.transaction.findMany({
        where: { companyId: id, type: 'REFUND', status: 'Completed' },
        select: { amount: true }
      }),
      prisma.booking.findMany({
        where: { companyId: id, deletedAt: null },
        include: { tour: { select: { id: true, title: true } } },
        orderBy: { createdAt: 'desc' },
        take: 25
      }),
      prisma.customTourBid.findMany({
        where: { companyId: id },
        include: { request: { select: { id: true, requestNumber: true, title: true, status: true } } },
        orderBy: { createdAt: 'desc' },
        take: 25
      }),
      prisma.transaction.findMany({
        where: { companyId: id },
        orderBy: { createdAt: 'desc' },
        take: 25
      }),
      prisma.payout.findMany({
        where: { companyId: id },
        orderBy: { payoutDate: 'desc' },
        take: 25
      })
    ]);
    const grossSales = Number(salesAgg._sum.amount || 0);
    const totalRefunds = refundRows.reduce((sum, t) => sum + Math.abs(Number(t.amount || 0)), 0);
    const totalTurnover = Math.max(0, Number((grossSales - totalRefunds).toFixed(2)));

    const formattedTours = (company.tours || []).map((t) => ({
      ...t,
      pricingMode: t.pricingMode || 'SINGLE',
      packages: parseTourPackagesSafe(t.packages)
    }));

    return {
      ...formatCompanyResponse(company),
      availableBalance: Number(company.availableBalance || 0),
      pendingBalance: Number(company.pendingBalance || 0),
      totalTurnover,
      plan: company.plan,
      users: company.users,
      tours: formattedTours,
      bookings,
      customBids,
      transactions,
      payouts
    };
  }

  // SuperAdmin üçün: Manual yeni agentlik əlavə etmək
  async adminCreateCompany(data) {
    const id = await generateUniqueId('C', 'company');
    const normalizedStatus = data.status ? normalizeCompanyStatus(data.status) : 'Active';
    if (!normalizedStatus) {
      throw ApiError.badRequest('Keçərsiz şirkət statusu.');
    }

    return prisma.company.create({
      data: {
        id,
        name: data.name,
        email: data.email,
        phoneNumber: data.phoneNumber,
        address: data.address,
        voen: data.voen,
        iban: data.iban,
        bankName: data.bankName,
        status: normalizedStatus,
        planId: data.planId
      }
    });
  }

  // SuperAdmin üçün: Şirkətin statusunun dəyişdirilməsi (Təsdiqləmə / Ləğv / Blok)
  async adminUpdateCompanyStatus(id, status) {
    const normalizedStatus = normalizeCompanyStatus(status);
    if (!normalizedStatus) {
      throw ApiError.badRequest("Status yalnız 'Active', 'Pending', 'Suspended' və ya 'Rejected' ola bilər.");
    }

    const existing = await prisma.company.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      throw ApiError.notFound('Şirkət tapılmadı');
    }

    return prisma.company.update({
      where: { id },
      data: { status: normalizedStatus }
    });
  }

  // SuperAdmin üçün: Excel hesabat ixracı
  async exportCompaniesToExcel(filters = {}) {
    const companies = await this.getAllCompanies(filters);

    const columns = [
      { header: 'Şirkət ID', key: 'id', width: 15 },
      { header: 'Şirkət Adı', key: 'name', width: 25 },
      { header: 'Qoşulma Tarixi', key: 'createdAt', width: 20 },
      { header: 'Aktiv Tur Sayı', key: 'activeTourCount', width: 15 },
      { header: 'Ümumi Dövriyyə (AZN)', key: 'totalTurnover', width: 20 },
      { header: 'Status', key: 'status', width: 15 },
      { header: 'VÖEN', key: 'voen', width: 15 },
      { header: 'IBAN', key: 'iban', width: 25 },
      { header: 'Bank Adı', key: 'bankName', width: 20 }
    ];

    const formattedData = companies.map((c) => ({
      id: c.id,
      name: c.name,
      createdAt: c.createdAt.toISOString().split('T')[0],
      activeTourCount: c.activeTourCount,
      totalTurnover: Number(c.totalTurnover || 0).toFixed(2),
      status: c.status,
      voen: c.voen || 'Bilinmir',
      iban: c.iban || 'Bilinmir',
      bankName: c.bankName || 'Bilinmir'
    }));

    return generateExcel(formattedData, columns, 'Agentliklər');
  }

  // İctimai müştəri vitrini: Təsdiqlənmiş lisenziyalı şirkətin profili və aktiv turları
  async getPublicCompanyProfile(id) {
    const company = await prisma.company.findFirst({
      where: { id, deletedAt: null, status: 'Active' },
      select: {
        id: true,
        name: true,
        legalName: true,
        logoUrl: true,
        coverUrl: true,
        description: true,
        rating: true,
        city: true,
        address: true,
        phoneNumber: true,
        email: true,
        website: true,
        workingHours: true,
        socialLinks: true,
        voen: true,
        status: true,
        createdAt: true,
        tours: {
          where: { status: 'Active', deletedAt: null },
          select: {
            id: true,
            title: true,
            type: true,
            price: true,
            pricingMode: true,
            packages: true,
            images: true,
            startDate: true,
            destinationCountry: true,
            busCapacity: true,
            maxParticipants: true,
            meetingPointAddress: true,
            meetingPointLat: true,
            meetingPointLng: true,
            regions: { orderBy: { sortOrder: 'asc' } }
          },
          orderBy: { createdAt: 'desc' },
          take: 12
        }
      }
    });

    if (!company) {
      throw ApiError.notFound('Şirkət profili tapılmadı');
    }

    const formattedTours = (company.tours || []).map((t) => {
      let parsedImages = [];
      try {
        parsedImages = typeof t.images === 'string' ? JSON.parse(t.images) : (t.images || []);
      } catch {
        parsedImages = t.images ? [t.images] : [];
      }
      const sortedRegions = [...(t.regions || [])].sort(
        (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
      );
      const routeStops = t.type === 'DOMESTIC' ? resolveRegionStops(sortedRegions) : [];
      const regions = routeStops.length > 0
        ? routeStops.map((s) => s.code)
        : sortedRegions.map((r) => r.name).filter(Boolean);
      const primaryRegion =
        regions[0] ||
        t.destinationCountry ||
        (t.type === 'FOREIGN' ? 'Beynəlxalq' : 'Qarabağ');

      return {
        ...t,
        price: Number(t.price) || 0,
        pricingMode: t.pricingMode || 'SINGLE',
        packages: parseTourPackagesSafe(t.packages),
        images: Array.isArray(parsedImages) ? parsedImages : [],
        region: primaryRegion,
        regions,
        routeStops,
        meetingPoint: t.meetingPointAddress || '',
        meetingPointAddress: t.meetingPointAddress || '',
        meetingLat: t.meetingPointLat ?? null,
        meetingLng: t.meetingPointLng ?? null
      };
    });

    return {
      ...formatCompanyResponse(company),
      tours: formattedTours
    };
  }

  // İctimai tərəfdaş şirkətlərin kataloq siyahısı (Web directory)
  async getPublicCompanies(limit = 20) {
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const companies = await prisma.company.findMany({
      where: { status: 'Active', deletedAt: null },
      select: {
        id: true,
        name: true,
        legalName: true,
        logoUrl: true,
        coverUrl: true,
        description: true,
        rating: true,
        city: true,
        address: true,
        phoneNumber: true,
        email: true,
        website: true,
        workingHours: true,
        _count: {
          select: {
            tours: { where: { status: 'Active', deletedAt: null } }
          }
        }
      },
      orderBy: { rating: 'desc' },
      take: safeLimit
    });

    return companies.map((c) => ({
      ...formatCompanyResponse(c),
      activeTourCount: c._count?.tours || 0
    }));
  }
}

export const companiesService = new CompaniesService();
export default companiesService;
