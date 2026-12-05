import rateLimit from 'express-rate-limit';
import env from '../config/env.js';

const buildRateLimitResponse = (text) => ({
  status: 'fail',
  msg: text,
  message: text,
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 dəqiqə
  max: env.NODE_ENV === 'production' ? 25 : 100,
  message: buildRateLimitResponse('Həddindən artıq giriş cəhdi edildi. Zəhmət olmasa 15 dəqiqə sonra yenidən cəhd edin.'),
  standardHeaders: true,
  legacyHeaders: false,
});

export const publicWriteRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 dəqiqə
  max: env.NODE_ENV === 'production' ? 60 : 200,
  message: buildRateLimitResponse('Həddindən artıq sorğu göndərildi. Zəhmət olmasa bir qədər sonra yenidən cəhd edin.'),
  standardHeaders: true,
  legacyHeaders: false,
});

export const uploadRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 dəqiqə
  max: env.NODE_ENV === 'production' ? 30 : 120,
  message: buildRateLimitResponse('Fayl yükləmə limiti aşılıb. Zəhmət olmasa 15 dəqiqə sonra yenidən cəhd edin.'),
  standardHeaders: true,
  legacyHeaders: false,
});

export default authRateLimiter;
