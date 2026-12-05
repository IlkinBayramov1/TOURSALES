import express from 'express';
import cors from 'cors';
import compression from 'compression';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import env from './config/env.js';
import ApiError from './core/api.error.js';
import routes from './routes/index.js';
import errorHandler from './middlewares/error.middleware.js';
import setupSwagger from './config/swagger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');

// Native Security Headers Middleware
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(), microphone=()');
  if (env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// X-Correlation-ID & Ultra-lightweight Latency Profiler Middleware
app.use((req, res, next) => {
  const correlationId = req.headers['x-correlation-id'] || crypto.randomUUID();
  req.correlationId = correlationId;
  res.setHeader('X-Correlation-ID', correlationId);

  const start = process.hrtime.bigint();
  const originalEnd = res.end;

  res.end = function (...args) {
    const durationMs = (Number(process.hrtime.bigint() - start) / 1e6).toFixed(1);
    if (!res.headersSent) {
      res.setHeader('X-Response-Time', `${durationMs}ms`);
    }
    if (env.NODE_ENV === 'development' && !req.url.startsWith('/public') && !req.url.startsWith('/uploads')) {
      const statusColor = res.statusCode >= 400 ? '\x1b[31m' : '\x1b[32m';
      const reset = '\x1b[0m';
      console.log(`[API ${statusColor}${res.statusCode}${reset}] ${req.method} ${req.originalUrl || req.url} - ${durationMs}ms`);
    }
    return originalEnd.apply(this, args);
  };

  next();
});

// Gzip / Deflate response compression for ultra-fast JSON transfer
app.use(compression());

// CORS Whitelist for Frontends (web: 5173, vendor: 5174, admin: 5175)
const devOrigins = env.NODE_ENV !== 'production'
  ? [
      'http://localhost:5173',
      'http://localhost:5174',
      'http://localhost:5175',
      'http://127.0.0.1:5173',
      'http://127.0.0.1:5174',
      'http://127.0.0.1:5175',
    ]
  : [];

const allowedOrigins = [
  env.FRONTEND_WEB_URL,
  env.FRONTEND_VENDOR_URL,
  env.FRONTEND_ADMIN_URL,
  ...devOrigins,
].filter(Boolean);

// In non-production environments, dynamically allow any localhost / 127.0.0.1 port (e.g. 5173-5178)
const isAllowedDevOrigin = (origin) => {
  if (env.NODE_ENV !== 'production') {
    try {
      const { hostname } = new URL(origin);
      return hostname === 'localhost' || hostname === '127.0.0.1';
    } catch {
      return false;
    }
  }
  return false;
};

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile apps, server-to-server, curl) or allowed origins
      if (!origin || allowedOrigins.includes(origin) || isAllowedDevOrigin(origin)) {
        return callback(null, true);
      }
      return callback(ApiError.forbidden(`CORS siyasəti bu mənşədən sorğuya icazə vermir: ${origin}`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Correlation-ID',
      'x-guest-id',
      'X-Guest-ID',
      'idempotency-key',
      'x-idempotency-key',
      'Accept',
      'X-Requested-With',
    ],
    exposedHeaders: ['X-Correlation-ID'],
    maxAge: 86400,
  })
);

app.use(
  express.json({
    limit: '2mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Swagger UI OpenAPI 3.0 Setup (/api-docs)
setupSwagger(app);

// İctimai şəkillərin paylaşılması üçün statik marşrut (məs. /public/uploads/... və ya /uploads/...)
const SAFE_INLINE_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif']);
const publicDirPath = path.resolve(__dirname, 'public');
const uploadsDirPath = path.resolve(__dirname, 'public/uploads');

const staticFileOptions = {
  setHeaders: (res, filePath) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const ext = path.extname(filePath).toLowerCase();
    if (!SAFE_INLINE_IMAGE_EXTS.has(ext)) {
      res.setHeader('Content-Disposition', 'attachment');
    }
  },
};

app.use('/public', express.static(publicDirPath, staticFileOptions));
app.use('/uploads', express.static(uploadsDirPath, staticFileOptions));

// Bütün API marşrutları '/api' prefiksi altında birləşir
app.use('/api', routes);

// JSON 404 Catch-All Middleware
app.use((req, _res, next) => {
  next(ApiError.notFound('Marşrut tapılmadı'));
});

// Qlobal xətaların idarə olunması middleware-i
app.use(errorHandler);

export default app;


