import { StatusCodes } from 'http-status-codes';
import type { CompanyRole } from '@prisma/client';
import { ApiError } from '../utils/api-error';
import { asyncHandler } from '../utils/async-handler';
import {
  getLegacyCompanyPermissionCodes,
  getMembershipPermissionCodes,
  resolveLiveCustomRoleKey,
} from '../modules/auth/auth-service';
import { getCompanyCustomRoleByKey } from '../modules/roles/roles-service';
import { matchesCustomRolePermission } from '../modules/roles/types/roles.types';

function hasLegacyPermission(codes: Set<string>, code: string): boolean {
  const [moduleName] = code.split('.');
  return codes.has(code) || codes.has(`${moduleName}.*`) || codes.has('*');
}

export function requireRole(...roles: CompanyRole[]) {
  return asyncHandler(async (req, _res, next) => {
    if (!req.user) {
      throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
    }
    if (req.user.role === 'SYSTEM') {
      next();
      return;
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

    // 1. Rol interno SYSTEM: acceso total absoluto sin restricciones
    if (req.user.role === 'SYSTEM') {
      next();
      return;
    }

    // 2. OWNER y ADMIN: aplicar reglas RBAC actuales intactas
    if (req.user.role === 'OWNER' || req.user.role === 'ADMIN') {
      const codes = req.user.membershipId
        ? await getMembershipPermissionCodes(req.user.membershipId)
        : await getLegacyCompanyPermissionCodes(req.user.id, req.user.companyId);
      if (!hasLegacyPermission(codes, code)) {
        throw new ApiError(StatusCodes.FORBIDDEN, `Permiso requerido: ${code}`, 'RBAC_FORBIDDEN');
      }
      next();
      return;
    }

    // 3. MEMBER (o rol personalizado): evaluar customRoleKey del usuario ligado a company_custom_roles
    const liveCustomRoleKey = await resolveLiveCustomRoleKey(req.user.id, req.user.companyId);
    const activeCustomRoleKey =
      liveCustomRoleKey !== undefined ? liveCustomRoleKey : req.user.customRoleKey;

    if (activeCustomRoleKey) {
      const roleDef = await getCompanyCustomRoleByKey(req.user.companyId, activeCustomRoleKey);
      if (roleDef && matchesCustomRolePermission(roleDef, code)) {
        next();
        return;
      }
      throw new ApiError(StatusCodes.FORBIDDEN, `Permiso requerido: ${code}`, 'RBAC_FORBIDDEN');
    }

    // Fallback retrocompatible para MEMBER sin rol personalizado asignado
    const codes = req.user.membershipId
      ? await getMembershipPermissionCodes(req.user.membershipId)
      : await getLegacyCompanyPermissionCodes(req.user.id, req.user.companyId);
    if (!hasLegacyPermission(codes, code)) {
      throw new ApiError(StatusCodes.FORBIDDEN, `Permiso requerido: ${code}`, 'RBAC_FORBIDDEN');
    }
    next();
  });
}
