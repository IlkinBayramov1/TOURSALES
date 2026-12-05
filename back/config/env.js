import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from root of back folder
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const WEAK_JWT_SECRETS = new Set([
  'your-default-jwt-secret-key',
  'your-super-secret-jwt-key',
  'secret',
  'changeme',
  'jwt_secret',
  'toursales_secret',
]);

const envSchema = z.object({
  PORT: z.coerce.number().default(5000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL təyin olunmalıdır'),
  JWT_SECRET: z.string().default('your-default-jwt-secret-key'),
  JWT_REFRESH_SECRET: z.string().optional(),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  API_BASE_URL: z.string().default('http://localhost:5000'),
  FRONTEND_WEB_URL: z.string().default('http://localhost:5173'),
  FRONTEND_VENDOR_URL: z.string().default('http://localhost:5174'),
  FRONTEND_ADMIN_URL: z.string().default('http://localhost:5175'),
  REDIS_HOST: z.string().default('127.0.0.1'),
  REDIS_PORT: z.coerce.number().default(6379),
  SWAGGER_USER: z.string().optional(),
  SWAGGER_PASS: z.string().optional(),
  PAYMENT_WEBHOOK_SECRET: z.string().optional(),
  WHATSAPP_API_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  SMS_API_KEY: z.string().optional(),
  SMS_SENDER_NAME: z.string().default('TOURSALES'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error('[CRITICAL] Mühit dəyişənləri validasiya xətası:', parsedEnv.error.format());
  process.exit(1);
}

const data = { ...parsedEnv.data };
data.API_BASE_URL = data.API_BASE_URL.replace(/\/+$/, '');

const trimmedJwtSecret = (data.JWT_SECRET || '').trim();
const trimmedRefreshSecret = (data.JWT_REFRESH_SECRET || '').trim();

if (data.NODE_ENV === 'production') {
  if (trimmedJwtSecret.length < 32 || WEAK_JWT_SECRETS.has(trimmedJwtSecret.toLowerCase())) {
    console.error('[CRITICAL] Production mühitində JWT_SECRET minimum 32 simvoldan ibarət güclü və unikal açar olmalıdır.');
    process.exit(1);
  }
  if (!trimmedRefreshSecret) {
    console.error('[CRITICAL] Production mühitində JWT_REFRESH_SECRET təyin olunmalıdır.');
    process.exit(1);
  }
  if (trimmedRefreshSecret.length < 32 || WEAK_JWT_SECRETS.has(trimmedRefreshSecret.toLowerCase())) {
    console.error('[CRITICAL] Production mühitində JWT_REFRESH_SECRET minimum 32 simvoldan ibarət güclü və unikal açar olmalıdır.');
    process.exit(1);
  }
  data.JWT_SECRET = trimmedJwtSecret;
  data.JWT_REFRESH_SECRET = trimmedRefreshSecret;
} else {
  data.JWT_SECRET = trimmedJwtSecret || 'your-default-jwt-secret-key';
  data.JWT_REFRESH_SECRET = trimmedRefreshSecret || data.JWT_SECRET;
}

export const env = data;
export default env;

