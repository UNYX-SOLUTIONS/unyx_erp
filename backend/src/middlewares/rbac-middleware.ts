import { StatusCodes } from 'http-status-codes';
import type { CompanyRole } from '@prisma/client';
import { ApiError } from '../utils/api-error';
import { asyncHandler } from '../utils/async-handler';
import {
  getLegacyCompanyPermissionCodes,
  getMembershipPermissionCodes,
} from '../modules/auth/auth-service';

export function requireRole(...roles: CompanyRole[]) {
  return asyncHandler(async (req, _res, next) => {
    if (!req.user) {
      throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
    }
    if (!roles.includes(req.user.role)) {
      throw new ApiError(
        StatusCodes.FORBIDDEN,
        'No tiene permiso para realizar esta acción',
        'ROLE_FORBIDDEN'
      );
    }
    next();
  });
}

export function requirePermission(code: string) {
  return asyncHandler(async (req, _res, next) => {
    if (!req.user) {
      throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
    }
    const codes = req.user.membershipId
      ? await getMembershipPermissionCodes(req.user.membershipId)
      : await getLegacyCompanyPermissionCodes(req.user.id, req.user.companyId);
    const [moduleName] = code.split('.');
    const hasPermission = codes.has(code) || codes.has(`${moduleName}.*`) || codes.has('*');
    if (!hasPermission) {
      throw new ApiError(StatusCodes.FORBIDDEN, `Permiso requerido: ${code}`, 'RBAC_FORBIDDEN');
    }
    next();
  });
}
