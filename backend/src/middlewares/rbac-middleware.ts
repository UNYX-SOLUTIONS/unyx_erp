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

async function evaluatePermission(user: AuthUser, code: string): Promise<boolean> {
  // 1. Rol interno SYSTEM: acceso total absoluto sin restricciones
  if (user.role === 'SYSTEM' || user.isSuperAdmin) {
    return true;
  }

  // 2. OWNER y ADMIN: aplicar reglas RBAC actuales intactas
  if (user.role === 'OWNER' || user.role === 'ADMIN') {
    if (user.role === 'OWNER') {
      return true;
    }
    const [moduleName] = code.split('.');
    if (moduleName === 'logistics') {
      return true;
    }
    const codes = user.membershipId
      ? await getMembershipPermissionCodes(user.membershipId)
      : await getLegacyCompanyPermissionCodes(user.id, user.companyId);
    return hasLegacyPermission(codes, code);
  }

  // 3. MEMBER (o rol personalizado): evaluar customRoleKey del usuario ligado a company_custom_roles
  const liveCustomRoleKey = await resolveLiveCustomRoleKey(user.id, user.companyId);
  const activeCustomRoleKey =
    liveCustomRoleKey !== undefined ? liveCustomRoleKey : user.customRoleKey;

  if (activeCustomRoleKey) {
    const roleDef = await getCompanyCustomRoleByKey(user.companyId, activeCustomRoleKey);
    return Boolean(roleDef && matchesCustomRolePermission(roleDef, code));
  }

  // Fallback retrocompatible para MEMBER sin rol personalizado asignado
  const codes = user.membershipId
    ? await getMembershipPermissionCodes(user.membershipId)
    : await getLegacyCompanyPermissionCodes(user.id, user.companyId);
  return hasLegacyPermission(codes, code);
}

export function requirePermission(code: string) {
  return asyncHandler(async (req, _res, next) => {
    if (!req.user) {
      throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
    }

    const allowed = await evaluatePermission(req.user, code);
    if (!allowed) {
      throw new ApiError(StatusCodes.FORBIDDEN, `Permiso requerido: ${code}`, 'RBAC_FORBIDDEN');
    }
    next();
  });
}

export function requireAnyPermission(...codes: string[]) {
  return asyncHandler(async (req, _res, next) => {
    if (!req.user) {
      throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
    }

    for (const code of codes) {
      if (await evaluatePermission(req.user, code)) {
        next();
        return;
      }
    }

    throw new ApiError(
      StatusCodes.FORBIDDEN,
      `Permiso requerido: ${codes.join(' o ')}`,
      'RBAC_FORBIDDEN'
    );
  });
}
