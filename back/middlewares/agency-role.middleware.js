import ApiError from '../core/api.error.js';
import { ROLES } from '../config/constants.js';

/**
 * Agency / Vendor daxili RBAC yoxlayıcı middleware (Fail-Closed).
 * Yoxlayır: req.user.role === 'Vendor' və req.user.agencyRole ('OWNER', 'MANAGER', 'ACCOUNTANT', 'GUIDE')
 * SuperAdmin platforma istifadəçilərinə həmişə icazə verilir.
 */
export const requireAgencyRole = (...allowedRoles) => {
  return (req, res, next) => {
    try {
      if (!req.user) {
        return next(ApiError.unauthorized('İstifadəçi autentifikasiya olunmayıb.'));
      }

      // Platforma SuperAdmin-i hər şeyə icazəlidir
      if (req.user.role === ROLES.SUPERADMIN) {
        return next();
      }

      // Fail-closed: Yalnız Vendor rolu olan istifadəçilər buraxılır (B2C 'User' rədd edilir)
      if (req.user.role !== ROLES.VENDOR) {
        return next(
          ApiError.forbidden('Bu əməliyyat yalnız tərəfdaş şirkət (Vendor) hesabları üçün icazəlidir.')
        );
      }

      // Fail-closed: agencyRole boşdursa və ya təyin olunmayıbsa icazə verilmir
      if (!req.user.agencyRole || typeof req.user.agencyRole !== 'string') {
        return next(
          ApiError.forbidden('Agentlik daxili rolunuz təyin edilməyib. Bu əməliyyat üçün icazəniz yoxdur.')
        );
      }

      const userAgencyRole = req.user.agencyRole.trim().toUpperCase();
      const normalizedAllowed = allowedRoles.map((r) => String(r).toUpperCase());

      if (!normalizedAllowed.includes(userAgencyRole)) {
        return next(
          ApiError.forbidden(
            `Bu əməliyyatı icra etmək üçün səlahiyyətiniz çatmır. Tələb olunan rol: ${allowedRoles.join(', ')}. Sizin rolunuz: ${userAgencyRole}`
          )
        );
      }

      next();
    } catch (err) {
      next(err);
    }
  };
};

export default requireAgencyRole;
