import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { generateSecret, generateURI, verify } from 'otplib';
import QRCode from 'qrcode';
import prisma from '../../config/db.js';
import env from '../../config/env.js';
import ApiError from '../../core/api.error.js';
import { ROLES, SYSTEM_CONSTANTS } from '../../config/constants.js';
import { generateUniqueId } from '../../utils/id-generator.js';

const REGISTRATION_ROLE_MAP = {
  user: ROLES.USER,
  customer: ROLES.USER,
  vendor: ROLES.VENDOR,
};

const safeHashEqual = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
};

class AuthService {
  normalizeRegistrationRole(rawRole) {
    if (rawRole === undefined || rawRole === null || String(rawRole).trim() === '') {
      return ROLES.USER;
    }
    const normalized = REGISTRATION_ROLE_MAP[String(rawRole).trim().toLowerCase()];
    if (!normalized) {
      throw ApiError.badRequest('Etibarsız istifadəçi rolu seçilib. Yalnız User və ya Vendor qeydiyyatı mümkündür.');
    }
    return normalized;
  }

  sanitizeUser(user) {
    if (!user) return null;
    const { password: _password, twoFactorSecret: _twoFactorSecret, ...safeUser } = user;
    return safeUser;
  }

  async hashPassword(password) {
    return bcrypt.hash(password, 10);
  }

  async verifyPassword(user, plainPassword) {
    if (user.hashAlgorithm === 'SHA256') {
      const legacySha256 = crypto.createHash('sha256').update(plainPassword).digest('hex');
      const isMatch = safeHashEqual(user.password, legacySha256);

      if (isMatch) {
        // Transparent Dual-Hash Migration: Upgrade user password to Bcrypt immediately
        const newBcryptHash = await bcrypt.hash(plainPassword, 10);
        await prisma.user.update({
          where: { id: user.id },
          data: {
            password: newBcryptHash,
            hashAlgorithm: 'BCRYPT'
          }
        });
      }
      return isMatch;
    }

    return bcrypt.compare(plainPassword, user.password);
  }

  generateAccessToken(user, isTemp = false) {
    return jwt.sign(
      { id: user.id, email: user.email, role: user.role, companyId: user.companyId, twoFactorTemp: isTemp },
      env.JWT_SECRET,
      { expiresIn: isTemp ? '5m' : (SYSTEM_CONSTANTS.JWT_EXPIRES_IN || '1d') }
    );
  }

  async createRefreshSession(userId, ipAddress, userAgent, parentTokenId = null, familyId = null) {
    const rsId = await generateUniqueId('RS', 'refreshSession');
    const activeFamilyId = familyId || crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    const refreshToken = jwt.sign(
      { id: userId, sessionId: rsId, familyId: activeFamilyId },
      env.JWT_REFRESH_SECRET,
      { expiresIn: '7d' }
    );

    const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');

    await prisma.refreshSession.create({
      data: {
        id: rsId,
        userId,
        tokenHash,
        familyId: activeFamilyId,
        parentTokenId,
        expiresAt,
        ipAddress: ipAddress || 'Unknown',
        userAgent: userAgent || 'Unknown'
      }
    });

    return { refreshToken, expiresAt, familyId: activeFamilyId };
  }

  async refreshTokens(refreshToken, ipAddress, userAgent) {
    let decoded;
    try {
      decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET);
    } catch (_err) {
      throw ApiError.unauthorized('Müvəqqəti və ya etibarsız refresh token.');
    }

    if (!decoded?.sessionId) {
      throw ApiError.unauthorized('Etibarsız refresh token.');
    }

    const session = await prisma.refreshSession.findUnique({
      where: { id: decoded.sessionId }
    });

    if (!session) {
      throw ApiError.unauthorized('Sessiya tapılmadı.');
    }

    // Validate tokenHash against stored SHA-256 hash
    const incomingTokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
    if (!safeHashEqual(incomingTokenHash, session.tokenHash)) {
      throw ApiError.unauthorized('Etibarsız refresh token.');
    }

    // Validate expiry against DB
    if (!session.expiresAt || new Date(session.expiresAt) <= new Date()) {
      if (!session.revokedAt) {
        await prisma.refreshSession.update({
          where: { id: session.id },
          data: { revokedAt: new Date(), revokeReason: 'EXPIRED' }
        });
      }
      throw ApiError.unauthorized('Refresh tokenin müddəti bitib. Yenidən daxil olun.');
    }

    // Theft Detection: Token re-use check
    if (session.revokedAt) {
      // Security Alert: Token re-used after revocation! Revoke all tokens in family AND delete all active sessions
      await prisma.$transaction([
        prisma.refreshSession.updateMany({
          where: { familyId: session.familyId, revokedAt: null },
          data: { revokedAt: new Date(), revokeReason: 'THEFT_REUSE_DETECTED' }
        }),
        prisma.session.deleteMany({
          where: { userId: session.userId }
        })
      ]);
      throw ApiError.unauthorized('Təhlükəsizlik xəbərdarlığı: Token təkrar istifadəsi aşkarlandı. Bütün sessiyalar ləğv edildi.');
    }

    const user = await prisma.user.findUnique({ where: { id: session.userId } });
    if (!user || user.deletedAt) {
      throw ApiError.unauthorized('İstifadəçi tapılmadı və ya silinib.');
    }

    if (user.status === 'Suspended') {
      await prisma.$transaction([
        prisma.refreshSession.updateMany({
          where: { userId: user.id, revokedAt: null },
          data: { revokedAt: new Date(), revokeReason: 'USER_SUSPENDED' }
        }),
        prisma.session.deleteMany({
          where: { userId: user.id }
        })
      ]);
      throw ApiError.forbidden('Hesabınız dayandırılıb. Dəstək xidməti ilə əlaqə saxlayın.');
    }

    // Revoke current session (Rotate)
    await prisma.refreshSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date(), revokeReason: 'ROTATED' }
    });

    const newAccessToken = this.generateAccessToken(user);
    const newRefreshSession = await this.createRefreshSession(user.id, ipAddress, userAgent, session.id, session.familyId);
    await this.createSession(user.id, newAccessToken, userAgent || 'Browser');

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshSession.refreshToken
    };
  }

  async createSession(userId, token, device) {
    const id = await generateUniqueId('S', 'session');
    return prisma.session.create({
      data: {
        id,
        userId,
        token,
        device: device || 'Bilinməyən Cihaz'
      }
    });
  }

  async register(data, device, ipAddress, userAgent) {
    const normalizedEmail = String(data.email || '').trim().toLowerCase();
    const normalizedRole = this.normalizeRegistrationRole(data.role);

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail }
    });

    if (existingUser) {
      throw ApiError.badRequest('Bu email ünvanı artıq qeydiyyatdan keçib.');
    }

    const hashedPassword = await this.hashPassword(data.password);
    const userId = await generateUniqueId('U', 'user');

    let companyId = null;
    if (normalizedRole === ROLES.VENDOR) {
      const newCompanyId = await generateUniqueId('C', 'company');
      const companyVoen = data.companyVoen || data.voen || null;
      const company = await prisma.company.create({
        data: {
          id: newCompanyId,
          name: data.companyName || `${data.name || 'Vendor'} Şirkəti`,
          voen: companyVoen ? String(companyVoen).trim() : null,
          phoneNumber: data.phoneNumber || data.phone || null,
          email: normalizedEmail,
          status: 'Pending'
        }
      });
      companyId = company.id;
    }

    const initialLoyaltyPoints = normalizedRole === ROLES.USER ? 100 : 0;

    const user = await prisma.user.create({
      data: {
        id: userId,
        email: normalizedEmail,
        password: hashedPassword,
        hashAlgorithm: 'BCRYPT',
        name: String(data.name || '').trim(),
        phoneNumber: data.phoneNumber || data.phone || null,
        role: normalizedRole,
        agencyRole: normalizedRole === ROLES.VENDOR ? 'OWNER' : null,
        companyId,
        loyaltyPoints: initialLoyaltyPoints,
        lastLoginAt: new Date()
      }
    });

    if (initialLoyaltyPoints > 0) {
      const historyId = await generateUniqueId('LYH', 'loyaltyHistory');
      await prisma.loyaltyHistory.create({
        data: {
          id: historyId,
          userId: user.id,
          actionType: 'EARNED',
          points: initialLoyaltyPoints,
          description: 'Qeydiyyat üçün 100 Xoş Gəldin xalı'
        }
      });
    }

    const accessToken = this.generateAccessToken(user);
    const refreshSession = await this.createRefreshSession(user.id, ipAddress, userAgent);
    await this.createSession(user.id, accessToken, device);

    return {
      user: this.sanitizeUser(user),
      accessToken,
      refreshToken: refreshSession.refreshToken
    };
  }

  async login(email, password, device, ipAddress, userAgent) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail }
    });

    if (!user || user.deletedAt) {
      throw ApiError.unauthorized('Email və ya şifrə yanlışdır.');
    }

    const isPasswordValid = await this.verifyPassword(user, password);
    if (!isPasswordValid) {
      throw ApiError.unauthorized('Email və ya şifrə yanlışdır.');
    }

    if (user.status === 'Suspended') {
      throw ApiError.forbidden('Hesabınız dayandırılıb. Dəstək xidməti ilə əlaqə saxlayın.');
    }

    if (user.twoFactorEnabled) {
      const tempToken = this.generateAccessToken(user, true);
      return { twoFactorRequired: true, tempToken };
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() }
    });

    const accessToken = this.generateAccessToken(user);
    const refreshSession = await this.createRefreshSession(user.id, ipAddress, userAgent);
    await this.createSession(user.id, accessToken, device);

    return {
      user: this.sanitizeUser(user),
      accessToken,
      refreshToken: refreshSession.refreshToken
    };
  }

  async verify2FAAndLogin(tempToken, code, device, ipAddress, userAgent) {
    let decoded;
    try {
      decoded = jwt.verify(tempToken, env.JWT_SECRET);
    } catch (_err) {
      throw ApiError.unauthorized('Müvəqqəti token etibarsızdır və ya vaxtı keçib.');
    }

    if (!decoded.twoFactorTemp) {
      throw ApiError.badRequest('Bu token 2FA doğrulaması üçün deyil.');
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.id }
    });

    if (!user || !user.twoFactorSecret || user.deletedAt) {
      throw ApiError.badRequest('2FA konfiqurasiyası tapılmadı.');
    }

    if (user.status === 'Suspended') {
      throw ApiError.forbidden('Hesabınız dayandırılıb. Dəstək xidməti ilə əlaqə saxlayın.');
    }

    const result = await verify({ token: String(code).trim(), secret: user.twoFactorSecret });
    const isValid = typeof result === 'boolean' ? result : Boolean(result?.valid);
    if (!isValid) {
      throw ApiError.unauthorized('2FA kodu yanlışdır.');
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() }
    });

    const accessToken = this.generateAccessToken(user);
    const refreshSession = await this.createRefreshSession(user.id, ipAddress, userAgent);
    await this.createSession(user.id, accessToken, device);

    return {
      user: this.sanitizeUser(user),
      accessToken,
      refreshToken: refreshSession.refreshToken
    };
  }

  async setup2FA(userId) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt) throw ApiError.notFound('İstifadəçi tapılmadı.');

    if (user.twoFactorEnabled === true) {
      throw ApiError.badRequest('2FA artıq aktivdir. Yenidən quraşdırmaq üçün əvvəlcə deaktiv edin.');
    }

    const secret = generateSecret();
    const otpauth = generateURI({
      secret,
      account: user.email,
      issuer: 'TOURSALES'
    });
    const qrCode = await QRCode.toDataURL(otpauth);

    await prisma.user.update({
      where: { id: userId },
      data: { twoFactorSecret: secret }
    });

    return { secret, otpauth, qrCode };
  }

  async enable2FA(userId, code) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.twoFactorSecret || user.deletedAt) {
      throw ApiError.badRequest('İlk öncə 2FA-nı quraşdırmalısınız.');
    }

    const result = await verify({ token: String(code).trim(), secret: user.twoFactorSecret });
    const isValid = typeof result === 'boolean' ? result : Boolean(result?.valid);
    if (!isValid) {
      throw ApiError.badRequest('2FA kodu yanlışdır.');
    }

    await prisma.user.update({
      where: { id: userId },
      data: { twoFactorEnabled: true }
    });

    return { success: true };
  }

  async disable2FA(userId, password) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt) throw ApiError.notFound('İstifadəçi tapılmadı.');

    const isPasswordValid = await this.verifyPassword(user, password);
    if (!isPasswordValid) {
      throw ApiError.badRequest('Şifrə yanlışdır.');
    }

    await prisma.user.update({
      where: { id: userId },
      data: { twoFactorEnabled: false, twoFactorSecret: null }
    });

    return { success: true };
  }

  async getSessions(userId, currentToken = null) {
    const sessions = await prisma.session.findMany({
      where: { userId },
      select: {
        id: true,
        userId: true,
        device: true,
        createdAt: true,
        token: true
      },
      orderBy: { createdAt: 'desc' }
    });

    return sessions.map(({ token, ...rest }) => ({
      ...rest,
      isCurrent: Boolean(currentToken && token === currentToken)
    }));
  }

  async killSession(userId, sessionId) {
    const session = await prisma.session.findFirst({
      where: { id: sessionId, userId }
    });

    if (!session) throw ApiError.notFound('Sessiya tapılmadı.');

    await prisma.session.delete({ where: { id: sessionId } });

    const remainingCount = await prisma.session.count({ where: { userId } });
    if (remainingCount === 0) {
      await prisma.refreshSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date(), revokeReason: 'USER_SESSION_KILLED' }
      });
    }

    return { success: true };
  }

  async killOtherSessions(userId, currentToken, currentRefreshToken = null) {
    await prisma.session.deleteMany({
      where: {
        userId,
        ...(currentToken ? { token: { not: currentToken } } : {})
      }
    });

    const refreshWhere = {
      userId,
      revokedAt: null
    };

    if (currentRefreshToken && typeof currentRefreshToken === 'string') {
      const currentTokenHash = crypto.createHash('sha256').update(currentRefreshToken).digest('hex');
      refreshWhere.tokenHash = { not: currentTokenHash };
    } else {
      const latestRefresh = await prisma.refreshSession.findFirst({
        where: { userId, revokedAt: null },
        orderBy: { createdAt: 'desc' },
        select: { id: true }
      });
      if (latestRefresh) {
        refreshWhere.id = { not: latestRefresh.id };
      }
    }

    await prisma.refreshSession.updateMany({
      where: refreshWhere,
      data: {
        revokedAt: new Date(),
        revokeReason: 'USER_LOGOUT_OTHER_DEVICES'
      }
    });

    return { success: true };
  }

  async logoutCurrentSession(userId, token, refreshToken = null) {
    if (token) {
      await prisma.session.deleteMany({
        where: { userId, token }
      });
    }

    if (refreshToken && typeof refreshToken === 'string') {
      const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
      await prisma.refreshSession.updateMany({
        where: { userId, tokenHash, revokedAt: null },
        data: { revokedAt: new Date(), revokeReason: 'USER_LOGOUT' }
      });
    } else {
      await prisma.refreshSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date(), revokeReason: 'USER_LOGOUT' }
      });
    }

    return { success: true };
  }
}

export const authService = new AuthService();
export default authService;
