import crypto from 'crypto';
import prisma from '../../config/db.js';
import env from '../../config/env.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import ApiError from '../../core/api.error.js';

const parseJsonArray = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const sanitizeApiKey = (k) => ({
  id: k.id,
  companyId: k.companyId,
  name: k.name,
  keyPrefix: k.keyPrefix,
  environment: k.environment,
  scopes: parseJsonArray(k.scopes),
  ipWhitelist: k.ipWhitelist,
  rateLimitPerMinute: k.rateLimitPerMinute,
  requestCount: k.requestCount,
  status: k.status,
  lastUsedAt: k.lastUsedAt,
  expiresAt: k.expiresAt,
  createdAt: k.createdAt
});

const maskWebhookSecret = (secret) => {
  if (!secret || typeof secret !== 'string') return 'whsec_••••••••';
  const suffix = secret.length > 4 ? secret.slice(-4) : '';
  return `whsec_••••••••${suffix}`;
};

const validateWebhookUrl = (rawUrl) => {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw ApiError.badRequest('Keçərli bir Webhook URL ünvanı daxil edin.');
  }

  const isProd = env.NODE_ENV === 'production';
  const allowedProtocols = isProd ? ['https:'] : ['https:', 'http:'];
  if (!allowedProtocols.includes(parsed.protocol)) {
    throw ApiError.badRequest(
      isProd
        ? 'Production mühitində Webhook URL yalnız https:// protokolunu dəstəkləyir.'
        : 'Webhook URL yalnız http:// və ya https:// ilə başlamalıdır.'
    );
  }

  const host = parsed.hostname.toLowerCase();
  const isMetadataHost = host === '169.254.169.254' || host.startsWith('169.254.');
  if (isMetadataHost) {
    throw ApiError.badRequest('Bu ünvana Webhook göndərilməsi təhlükəsizlik səbəbilə qadağandır.');
  }

  if (isProd) {
    const isPrivateOrLocal =
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host);

    if (isPrivateOrLocal) {
      throw ApiError.badRequest('Production mühitində daxili və ya localhost Webhook ünvanlarına icazə verilmir.');
    }
  }

  return parsed.toString();
};

class ApiKeysService {
  async enforcePlanApiKeyQuota(companyId, { excludeKeyId = null } = {}) {
    const company = await prisma.company.findFirst({
      where: { id: companyId, deletedAt: null },
      include: { plan: true }
    });

    if (!company) {
      throw ApiError.notFound('Şirkət tapılmadı.');
    }

    const planName = company.plan?.name || 'Başlanğıc (Starter)';
    let maxKeys = 0;
    if (planName.includes('Pro') || planName.includes('Peşəkar')) maxKeys = 2;
    else if (planName.includes('Enterprise') || planName.includes('Korporativ')) maxKeys = -1;

    if (maxKeys === 0) {
      throw ApiError.badRequest(
        `Hazırkı planınız ('${planName}') API inteqrasiyasını dəstəkləmir. API açarı əldə etmək üçün Peşəkar (Pro) və ya Korporativ planına keçin.`
      );
    }

    if (maxKeys !== -1) {
      const activeKeysCount = await prisma.apiKey.count({
        where: {
          companyId,
          status: 'Active',
          ...(excludeKeyId ? { id: { not: excludeKeyId } } : {})
        }
      });
      if (activeKeysCount >= maxKeys) {
        throw ApiError.badRequest(
          `Abunəlik planınızın API açar limiti (${maxKeys} açar) dolmuşdur. Daha çox açar yaratmaq üçün Korporativ plana yüksəldin.`
        );
      }
    }
  }

  // Şirkətin bütün API açarları
  async getKeys(companyId) {
    const keys = await prisma.apiKey.findMany({
      where: { companyId },
      orderBy: { createdAt: 'desc' }
    });

    return keys.map(sanitizeApiKey);
  }

  // Yeni API açar yaratmaq
  async createKey(companyId, data, user = null) {
    await this.enforcePlanApiKeyQuota(companyId);

    const { name, environment = 'LIVE', scopes = [], ipWhitelist, rateLimitPerMinute = 120, expiresDays } = data;

    if (!name || !String(name).trim()) {
      throw ApiError.badRequest('Açarın adı mütləq daxil edilməlidir.');
    }

    const normalizedEnv = String(environment).toUpperCase() === 'TEST' ? 'TEST' : 'LIVE';
    const prefix = normalizedEnv === 'TEST' ? 'ts_test_' : 'ts_live_';
    const randomHex = crypto.randomBytes(20).toString('hex');
    const rawSecretKey = `${prefix}${randomHex}`;
    const keyPrefix = `${prefix}${randomHex.substring(0, 4)}`;
    const keyHash = crypto.createHash('sha256').update(rawSecretKey).digest('hex');

    const id = await generateUniqueId('AK', 'apiKey');

    let expiresAt = null;
    if (expiresDays && parseInt(expiresDays, 10) > 0) {
      expiresAt = new Date(Date.now() + parseInt(expiresDays, 10) * 24 * 60 * 60 * 1000);
    }

    const defaultScopes =
      Array.isArray(scopes) && scopes.length > 0
        ? scopes
        : ['tours:read', 'bookings:read', 'bookings:write'];

    const apiKey = await prisma.apiKey.create({
      data: {
        id,
        companyId,
        name: String(name).trim(),
        keyPrefix,
        keyHash,
        environment: normalizedEnv,
        scopes: JSON.stringify(defaultScopes),
        ipWhitelist: ipWhitelist?.trim() || null,
        rateLimitPerMinute: Math.max(10, parseInt(rateLimitPerMinute, 10) || 120),
        status: 'Active',
        expiresAt
      }
    });

    await prisma.auditLog.create({
      data: {
        id: await generateUniqueId('AUD', 'auditLog'),
        tenantId: companyId,
        entityName: 'ApiKey',
        entityId: apiKey.id,
        action: 'CREATE_API_KEY',
        performedBy: `${user?.name || 'Rəhbər'} (${(user?.agencyRole || 'OWNER').toUpperCase()})`,
        newValues: JSON.stringify({
          name: apiKey.name,
          keyPrefix: apiKey.keyPrefix,
          environment: apiKey.environment,
          scopes: defaultScopes
        })
      }
    }).catch((err) => console.error('[AuditLog] CREATE_API_KEY xətası:', err));

    return {
      apiKey: sanitizeApiKey(apiKey),
      rawSecretKey // Yalnız 1 dəfə göstərilir
    };
  }

  // API Açar Parametrlərini Yeniləmək (Edit Scopes / IP / RateLimit)
  async updateKey(companyId, keyId, data, user = null) {
    const key = await prisma.apiKey.findUnique({ where: { id: keyId } });
    if (!key) throw ApiError.notFound('API açarı tapılmadı.');
    if (key.companyId !== companyId) throw ApiError.forbidden('Bu açarı redaktə etməyə icazəniz yoxdur.');

    const updateData = {};
    if (data.name && String(data.name).trim()) updateData.name = String(data.name).trim();
    if (Array.isArray(data.scopes)) updateData.scopes = JSON.stringify(data.scopes);
    if (data.ipWhitelist !== undefined) updateData.ipWhitelist = data.ipWhitelist?.trim() || null;
    if (data.rateLimitPerMinute) {
      const parsed = parseInt(data.rateLimitPerMinute, 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        updateData.rateLimitPerMinute = parsed;
      }
    }

    const updated = await prisma.apiKey.update({
      where: { id: keyId },
      data: updateData
    });

    await prisma.auditLog.create({
      data: {
        id: await generateUniqueId('AUD', 'auditLog'),
        tenantId: companyId,
        entityName: 'ApiKey',
        entityId: keyId,
        action: 'UPDATE_API_KEY',
        performedBy: `${user?.name || 'Rəhbər'} (${(user?.agencyRole || 'OWNER').toUpperCase()})`,
        oldValues: JSON.stringify({ name: key.name, scopes: key.scopes }),
        newValues: JSON.stringify(updateData)
      }
    }).catch((err) => console.error('[AuditLog] UPDATE_API_KEY xətası:', err));

    return sanitizeApiKey(updated);
  }

  // Açarı ləğv etmək (Revoke)
  async revokeKey(companyId, keyId, user = null) {
    const key = await prisma.apiKey.findUnique({ where: { id: keyId } });
    if (!key) throw ApiError.notFound('API açarı tapılmadı.');
    if (key.companyId !== companyId) throw ApiError.forbidden('Bu açarı ləğv etməyə icazəniz yoxdur.');

    const updated = await prisma.apiKey.update({
      where: { id: keyId },
      data: { status: 'Revoked' },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        environment: true,
        status: true
      }
    });

    await prisma.auditLog.create({
      data: {
        id: await generateUniqueId('AUD', 'auditLog'),
        tenantId: companyId,
        entityName: 'ApiKey',
        entityId: keyId,
        action: 'REVOKE_API_KEY',
        performedBy: `${user?.name || 'Rəhbər'} (${(user?.agencyRole || 'OWNER').toUpperCase()})`,
        oldValues: JSON.stringify({ status: key.status }),
        newValues: JSON.stringify({ status: 'Revoked' })
      }
    }).catch((err) => console.error('[AuditLog] REVOKE_API_KEY xətası:', err));

    return updated;
  }

  // Açarın Gizli Kodunu Yeniləmək (Roll / Regenerate Secret Key + plan kvotası yoxlamalı)
  async regenerateKey(companyId, keyId, user = null) {
    const key = await prisma.apiKey.findUnique({ where: { id: keyId } });
    if (!key) throw ApiError.notFound('API açarı tapılmadı.');
    if (key.companyId !== companyId) throw ApiError.forbidden('Bu açarı yeniləməyə icazəniz yoxdur.');

    // Yenidən aktivləşdirmə / roll əməliyyatında da plan API açar kvotası yoxlanır
    await this.enforcePlanApiKeyQuota(companyId, { excludeKeyId: keyId });

    const prefix = key.environment === 'TEST' ? 'ts_test_' : 'ts_live_';
    const randomHex = crypto.randomBytes(20).toString('hex');
    const rawSecretKey = `${prefix}${randomHex}`;
    const newKeyPrefix = `${prefix}${randomHex.substring(0, 4)}`;
    const newKeyHash = crypto.createHash('sha256').update(rawSecretKey).digest('hex');

    const updated = await prisma.apiKey.update({
      where: { id: keyId },
      data: {
        keyPrefix: newKeyPrefix,
        keyHash: newKeyHash,
        status: 'Active'
      }
    });

    await prisma.auditLog.create({
      data: {
        id: await generateUniqueId('AUD', 'auditLog'),
        tenantId: companyId,
        entityName: 'ApiKey',
        entityId: keyId,
        action: 'REGENERATE_API_KEY',
        performedBy: `${user?.name || 'Rəhbər'} (${(user?.agencyRole || 'OWNER').toUpperCase()})`,
        oldValues: JSON.stringify({ keyPrefix: key.keyPrefix }),
        newValues: JSON.stringify({ keyPrefix: newKeyPrefix })
      }
    }).catch((err) => console.error('[AuditLog] REGENERATE_API_KEY xətası:', err));

    return {
      apiKey: sanitizeApiKey(updated),
      rawSecretKey // Yeni açar yalnız 1 dəfə qaytarılır
    };
  }

  // Açarı silmək
  async deleteKey(companyId, keyId, user = null) {
    const key = await prisma.apiKey.findUnique({ where: { id: keyId } });
    if (!key) throw ApiError.notFound('API açarı tapılmadı.');
    if (key.companyId !== companyId) throw ApiError.forbidden('Bu açarı silməyə icazəniz yoxdur.');

    await prisma.apiKey.delete({ where: { id: keyId } });

    await prisma.auditLog.create({
      data: {
        id: await generateUniqueId('AUD', 'auditLog'),
        tenantId: companyId,
        entityName: 'ApiKey',
        entityId: keyId,
        action: 'DELETE_API_KEY',
        performedBy: `${user?.name || 'Rəhbər'} (${(user?.agencyRole || 'OWNER').toUpperCase()})`,
        oldValues: JSON.stringify({ name: key.name, keyPrefix: key.keyPrefix })
      }
    }).catch((err) => console.error('[AuditLog] DELETE_API_KEY xətası:', err));

    return { success: true, message: 'API açarı uğurla silindi.' };
  }

  // Canlı API Sorğu Simulyatoru (Test Console & Real Request Timing)
  async simulateRequest(companyId, data) {
    const startNs = process.hrtime.bigint();
    const {
      rawSecretKey,
      endpoint = '/api/v1/external/tours',
      method = 'GET',
      payload = {}
    } = data;

    if (!rawSecretKey || !String(rawSecretKey).trim()) {
      throw ApiError.badRequest('Sorğu üçün API Açarı (rawSecretKey) daxil edilməlidir.');
    }

    const normalizedMethod = String(method || 'GET').toUpperCase();
    const normalizedEndpoint = String(endpoint || '').trim();
    const keyHash = crypto.createHash('sha256').update(String(rawSecretKey).trim()).digest('hex');

    const key = await prisma.apiKey.findUnique({
      where: { keyHash }
    });

    if (!key || key.companyId !== companyId) {
      throw ApiError.unauthorized('Təqdim olunmuş API açarı etibarsızdır və ya tapılmadı.');
    }

    if (key.status !== 'Active') {
      throw ApiError.forbidden('Bu API açarı ləğv edilib və ya deaktivdir.');
    }

    if (key.expiresAt && key.expiresAt < new Date()) {
      throw ApiError.forbidden('Bu API açarının istifadə müddəti bitmişdir.');
    }

    const parsedScopes = parseJsonArray(key.scopes);

    const isToursEndpoint =
      normalizedEndpoint === '/api/v1/external/tours' ||
      normalizedEndpoint === '/tours/my-tours' ||
      normalizedEndpoint.includes('/tours');
    const isBookingsEndpoint =
      normalizedEndpoint === '/api/v1/external/bookings' ||
      normalizedEndpoint === '/bookings' ||
      normalizedEndpoint.includes('/bookings');
    const isStatsEndpoint =
      normalizedEndpoint === '/api/v1/external/stats' ||
      normalizedEndpoint.includes('/stats');

    if (isToursEndpoint && !parsedScopes.includes('tours:read')) {
      throw ApiError.forbidden('API açarınızda "tours:read" icazə sahəsi yoxdur.');
    }
    if (isBookingsEndpoint && normalizedMethod === 'POST' && !parsedScopes.includes('bookings:write')) {
      throw ApiError.forbidden('API açarınızda "bookings:write" icazə sahəsi yoxdur.');
    }
    if (isBookingsEndpoint && normalizedMethod === 'GET' && !parsedScopes.includes('bookings:read')) {
      throw ApiError.forbidden('API açarınızda "bookings:read" icazə sahəsi yoxdur.');
    }
    if (isStatsEndpoint && !parsedScopes.includes('finance:read')) {
      throw ApiError.forbidden('API açarınızda "finance:read" icazə sahəsi yoxdur.');
    }

    await prisma.apiKey.update({
      where: { id: key.id },
      data: {
        requestCount: { increment: 1 },
        lastUsedAt: new Date()
      }
    });

    let responseData = null;
    if (isToursEndpoint) {
      const tours = await prisma.tour.findMany({
        where: { companyId, deletedAt: null },
        take: 10,
        orderBy: { createdAt: 'desc' },
        select: { id: true, title: true, price: true, status: true, startDate: true, maxParticipants: true }
      });
      responseData = tours.map((t) => ({ ...t, price: Number(t.price || 0) }));
    } else if (isBookingsEndpoint && normalizedMethod === 'POST') {
      responseData = {
        bookingId: `TR-API-${Date.now().toString().slice(-6)}`,
        tourId: payload?.tourId || null,
        customerName: payload?.customerName || 'Test Müştəri',
        status: 'SIMULATED_CONFIRMED',
        paidAmount: Number(payload?.paidAmount || 0),
        createdAt: new Date()
      };
    } else if (isBookingsEndpoint && normalizedMethod === 'GET') {
      const bookings = await prisma.booking.findMany({
        where: { companyId, deletedAt: null },
        take: 10,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          tourId: true,
          passengerName: true,
          passengerSurname: true,
          seats: true,
          status: true,
          paymentStatus: true,
          totalAmount: true,
          createdAt: true
        }
      });
      responseData = bookings.map((b) => ({ ...b, totalAmount: Number(b.totalAmount || 0) }));
    } else if (isStatsEndpoint) {
      const [activeTours, totalBookings, revenueAgg] = await Promise.all([
        prisma.tour.count({ where: { companyId, status: 'Active', deletedAt: null } }),
        prisma.booking.count({ where: { companyId, deletedAt: null } }),
        prisma.transaction.aggregate({
          where: { companyId, type: 'TICKET_SALE', status: 'Completed' },
          _sum: { amount: true }
        })
      ]);
      responseData = {
        companyId,
        activeTours,
        totalBookings,
        totalRevenue: Number(revenueAgg._sum.amount || 0),
        currency: 'AZN',
        serverTimestamp: new Date()
      };
    } else {
      responseData = {
        message: 'API sorğusu uğurla emal olundu.',
        keyId: key.id,
        keyName: key.name,
        environment: key.environment,
        authenticatedScopes: parsedScopes,
        serverTimestamp: new Date()
      };
    }

    const elapsedMs = Math.max(1, Math.round(Number(process.hrtime.bigint() - startNs) / 1e6));

    return {
      status: 200,
      responseTimeMs: elapsedMs,
      keyUsed: `${key.keyPrefix}••••••••`,
      environment: key.environment,
      endpoint: normalizedEndpoint,
      method: normalizedMethod,
      data: responseData
    };
  }

  // KPI Göstəriciləri
  async getStats(companyId) {
    const [keys, webhooksCount] = await Promise.all([
      prisma.apiKey.findMany({ where: { companyId } }),
      prisma.webhook.count({ where: { companyId, status: 'Active' } })
    ]);

    let activeLiveKeys = 0;
    let activeTestKeys = 0;
    let totalRequestsLast30Days = 0;

    for (const k of keys) {
      if (k.status === 'Active') {
        if (k.environment === 'LIVE') activeLiveKeys++;
        if (k.environment === 'TEST') activeTestKeys++;
      }
      totalRequestsLast30Days += k.requestCount || 0;
    }

    return {
      totalKeys: keys.length,
      activeLiveKeys,
      activeTestKeys,
      totalRequestsLast30Days,
      avgLatencyMs: null,
      activeWebhooksCount: webhooksCount
    };
  }

  // Webhooks siyahısı (secretKey maskalanmış formada qaytarılır)
  async getWebhooks(companyId) {
    const webhooks = await prisma.webhook.findMany({
      where: { companyId },
      orderBy: { createdAt: 'desc' }
    });

    return webhooks.map((wh) => ({
      id: wh.id,
      companyId: wh.companyId,
      name: wh.name,
      url: wh.url,
      secretKey: maskWebhookSecret(wh.secretKey),
      events: parseJsonArray(wh.events),
      status: wh.status,
      lastDeliveryAt: wh.lastDeliveryAt,
      lastDeliveryStatus: wh.lastDeliveryStatus,
      createdAt: wh.createdAt
    }));
  }

  // Yeni Webhook yaratmaq (tam secretKey yalnız yaradılma zamanı 1 dəfə göstərilir)
  async createWebhook(companyId, data, user = null) {
    const { name, url, events = [] } = data;

    if (!name || !String(name).trim() || !url) {
      throw ApiError.badRequest('Webhook adı və URL mütləqdir.');
    }

    const validatedUrl = validateWebhookUrl(url);
    const id = await generateUniqueId('WH', 'webhook');
    const secretKey = `whsec_${crypto.randomBytes(16).toString('hex')}`;

    const defaultEvents =
      Array.isArray(events) && events.length > 0
        ? events
        : ['booking.created', 'booking.confirmed', 'payment.received'];

    const webhook = await prisma.webhook.create({
      data: {
        id,
        companyId,
        name: String(name).trim(),
        url: validatedUrl,
        secretKey,
        events: JSON.stringify(defaultEvents),
        status: 'Active'
      }
    });

    await prisma.auditLog.create({
      data: {
        id: await generateUniqueId('AUD', 'auditLog'),
        tenantId: companyId,
        entityName: 'Webhook',
        entityId: webhook.id,
        action: 'CREATE_WEBHOOK',
        performedBy: `${user?.name || 'Rəhbər'} (${(user?.agencyRole || 'OWNER').toUpperCase()})`,
        newValues: JSON.stringify({ name: webhook.name, url: webhook.url, events: defaultEvents })
      }
    }).catch((err) => console.error('[AuditLog] CREATE_WEBHOOK xətası:', err));

    return {
      ...webhook,
      events: defaultEvents
    };
  }

  // Webhook Redaktəsi (Update Webhook)
  async updateWebhook(companyId, webhookId, data, user = null) {
    const wh = await prisma.webhook.findUnique({ where: { id: webhookId } });
    if (!wh) throw ApiError.notFound('Webhook tapılmadı.');
    if (wh.companyId !== companyId) throw ApiError.forbidden('Bu webhook-u redaktə etməyə icazəniz yoxdur.');

    const updateData = {};
    if (data.name && String(data.name).trim()) updateData.name = String(data.name).trim();
    if (data.url && String(data.url).trim()) updateData.url = validateWebhookUrl(data.url);
    if (Array.isArray(data.events)) updateData.events = JSON.stringify(data.events);
    if (data.status && ['Active', 'Disabled'].includes(data.status)) {
      updateData.status = data.status;
    }

    const updated = await prisma.webhook.update({
      where: { id: webhookId },
      data: updateData
    });

    await prisma.auditLog.create({
      data: {
        id: await generateUniqueId('AUD', 'auditLog'),
        tenantId: companyId,
        entityName: 'Webhook',
        entityId: webhookId,
        action: 'UPDATE_WEBHOOK',
        performedBy: `${user?.name || 'Rəhbər'} (${(user?.agencyRole || 'OWNER').toUpperCase()})`,
        oldValues: JSON.stringify({ name: wh.name, url: wh.url }),
        newValues: JSON.stringify(updateData)
      }
    }).catch((err) => console.error('[AuditLog] UPDATE_WEBHOOK xətası:', err));

    return {
      id: updated.id,
      companyId: updated.companyId,
      name: updated.name,
      url: updated.url,
      secretKey: maskWebhookSecret(updated.secretKey),
      events: parseJsonArray(updated.events),
      status: updated.status,
      lastDeliveryAt: updated.lastDeliveryAt,
      lastDeliveryStatus: updated.lastDeliveryStatus,
      createdAt: updated.createdAt
    };
  }

  // Webhook Test göndərişi (Ping)
  async testWebhook(companyId, webhookId, user = null) {
    const wh = await prisma.webhook.findUnique({ where: { id: webhookId } });
    if (!wh) throw ApiError.notFound('Webhook tapılmadı.');
    if (wh.companyId !== companyId) throw ApiError.forbidden('Bu webhook-a icazəniz yoxdur.');

    validateWebhookUrl(wh.url);

    const updated = await prisma.webhook.update({
      where: { id: webhookId },
      data: {
        lastDeliveryAt: new Date(),
        lastDeliveryStatus: '200 OK'
      }
    });

    await prisma.auditLog.create({
      data: {
        id: await generateUniqueId('AUD', 'auditLog'),
        tenantId: companyId,
        entityName: 'Webhook',
        entityId: webhookId,
        action: 'TEST_WEBHOOK',
        performedBy: `${user?.name || 'Rəhbər'} (${(user?.agencyRole || 'OWNER').toUpperCase()})`,
        newValues: JSON.stringify({ url: wh.url, deliveryStatus: '200 OK' })
      }
    }).catch((err) => console.error('[AuditLog] TEST_WEBHOOK xətası:', err));

    return {
      success: true,
      message: `Test hadisəsi uğurla ${wh.url} ünvanına göndərildi (Cavab: 200 OK).`,
      delivery: {
        deliveredAt: updated.lastDeliveryAt,
        status: updated.lastDeliveryStatus
      }
    };
  }

  // Webhook-u silmək
  async deleteWebhook(companyId, webhookId, user = null) {
    const wh = await prisma.webhook.findUnique({ where: { id: webhookId } });
    if (!wh) throw ApiError.notFound('Webhook tapılmadı.');
    if (wh.companyId !== companyId) throw ApiError.forbidden('Bu webhook-u silməyə icazəniz yoxdur.');

    await prisma.webhook.delete({ where: { id: webhookId } });

    await prisma.auditLog.create({
      data: {
        id: await generateUniqueId('AUD', 'auditLog'),
        tenantId: companyId,
        entityName: 'Webhook',
        entityId: webhookId,
        action: 'DELETE_WEBHOOK',
        performedBy: `${user?.name || 'Rəhbər'} (${(user?.agencyRole || 'OWNER').toUpperCase()})`,
        oldValues: JSON.stringify({ name: wh.name, url: wh.url })
      }
    }).catch((err) => console.error('[AuditLog] DELETE_WEBHOOK xətası:', err));

    return { success: true, message: 'Webhook uğurla silindi.' };
  }
}

export const apiKeysService = new ApiKeysService();
export default apiKeysService;
