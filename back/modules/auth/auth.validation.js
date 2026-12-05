import ApiError from '../../core/api.error.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_REGISTER_ROLES = new Set(['user', 'customer', 'vendor']);

export const validateRegister = (req, _res, next) => {
  const { email, password, name, role } = req.body || {};

  if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    return next(ApiError.badRequest('Etibarlı email ünvanı daxil edilməlidir.'));
  }

  if (!password || typeof password !== 'string' || password.length < 6) {
    return next(ApiError.badRequest('Şifrə minimum 6 simvoldan ibarət olmalıdır.'));
  }

  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    return next(ApiError.badRequest('Ad minimum 2 simvoldan ibarət olmalıdır.'));
  }

  if (role !== undefined && role !== null && String(role).trim() !== '') {
    const normalized = String(role).trim().toLowerCase();
    if (normalized === 'superadmin' || !ALLOWED_REGISTER_ROLES.has(normalized)) {
      return next(ApiError.badRequest('Etibarsız istifadəçi rolu seçilib.'));
    }
  }

  next();
};

export const validateLogin = (req, _res, next) => {
  const { email, password } = req.body || {};

  if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    return next(ApiError.badRequest('Etibarlı email ünvanı daxil edilməlidir.'));
  }

  if (!password || typeof password !== 'string') {
    return next(ApiError.badRequest('Şifrə daxil edilməlidir.'));
  }

  next();
};
