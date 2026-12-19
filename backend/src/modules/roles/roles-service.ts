import { Prisma, type CompanyCustomRole } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma, prismaRoot } from '../../config/database';
import { logger } from '../../config/logger';
import { getTenantStore } from '../../tenant/tenant-context';
import { ApiError } from '../../utils/api-error';
import { writeAudit } from '../../utils/audit';
import {
  RESERVED_ROLE_KEYS,
  type AssignCustomRoleInput,
  type CreateCustomRoleInput,
  type SetRolePermissionsInput,
  type UpdateCustomRoleInput,
} from './dto/roles.dto';
import {
  ERP_MODULES,
  PERMISSION_ACTIONS,
  normalizeModulePermissions,
  parseModulesList,
  syncModulesWithPermissions,
  type CompanyRolesConfigDto,
  type CustomRoleDefinition,
  type CustomRoleDetailDto,
} from './types/roles.types';

const CUSTOM_ROLES_CACHE_TTL_MS = 30 * 1000;

interface CachedCompanyRoles {
  roles: CustomRoleDetailDto[];
  expiresAt: number;
}

const companyRolesCache = new Map<string, CachedCompanyRoles>();

export function invalidateCompanyCustomRolesCache(companyId: string): void {
  companyRolesCache.delete(companyId);
}

async function runWithCompanyContext<T>(
  companyId: string,
  fn: (client: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  if (getTenantStore()?.companyId === companyId) {
    return prisma.$transaction(fn);
  }
  return prismaRoot.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.company_id', ${companyId}, true)`;
    return fn(tx);
  });
}

type CompanyCustomRoleWithCount = CompanyCustomRole & {
  _count?: { users: number };
};

function toCustomRoleDto(row: CompanyCustomRoleWithCount): CustomRoleDetailDto {
  const { modules, permissions } = syncModulesWithPermissions(
    parseModulesList(row.modules),
    normalizeModulePermissions(row.permissions)
  );

  return {
    id: row.id,
    companyId: row.companyId,
    key: row.key,
    name: row.name,
    description: row.description,
    modules,
    permissions,
    isActive: row.isActive,
    assignedUsersCount: row._count?.users ?? 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getCompanyCustomRoles(companyId: string): Promise<CustomRoleDetailDto[]> {
  const cached = companyRolesCache.get(companyId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.roles;
  }

  try {
    const rows = await runWithCompanyContext(companyId, (tx) =>
      tx.companyCustomRole.findMany({
        where: { companyId },
        include: {
          _count: {
            select: {
              users: { where: { deletedAt: null } },
            },
          },
        },
        orderBy: [{ createdAt: 'asc' }],
      })
    );

    const roles = rows.map(toCustomRoleDto);
    companyRolesCache.set(companyId, {
      roles,
      expiresAt: Date.now() + CUSTOM_ROLES_CACHE_TTL_MS,
    });
    return roles;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === 'P2021' || error.code === 'P2022')
    ) {
      logger.warn(
        { code: error.code },
        'Tabla company_custom_roles aún no aplicada en BD; ejecuta pnpm --filter backend prisma:migrate:deploy'
      );
      return [];
    }
    throw error;
  }
}

export async function getCompanyCustomRoleByKey(
  companyId: string,
  customRoleKey: string
): Promise<CustomRoleDefinition | null> {
  const normalizedKey = customRoleKey.trim().toLowerCase();
  const roles = await getCompanyCustomRoles(companyId);
  return roles.find((role) => role.key === normalizedKey) ?? null;
}

export async function assertValidCompanyCustomRole(
  companyId: string,
  customRoleKey: string
): Promise<CustomRoleDefinition> {
  const normalizedKey = customRoleKey.trim().toLowerCase();
  if (RESERVED_ROLE_KEYS.has(normalizedKey)) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'La clave indicada corresponde a un rol interno reservado.',
      'CUSTOM_ROLE_RESERVED'
    );
  }

  const found = await getCompanyCustomRoleByKey(companyId, normalizedKey);
  if (!found || !found.isActive) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      `El rol personalizado "${normalizedKey}" no existe o está inactivo en esta compañía.`,
      'CUSTOM_ROLE_NOT_FOUND'
    );
  }
  return found;
}

function slugifyRoleKey(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 50) || 'custom_role'
  );
}

function isSystemActor(actor: AuthUser): boolean {
  return actor.role === 'SYSTEM';
}

function isOwnerActor(actor: AuthUser, targetCompanyId: string): boolean {
  return actor.companyId === targetCompanyId && (actor.role === 'OWNER' || actor.isOwner);
}

async function resolveTargetCompanyId(
  actor: AuthUser,
  requestedCompanyId?: string
): Promise<string> {
  const targetCompanyId = requestedCompanyId?.trim() || actor.companyId;
  if (targetCompanyId !== actor.companyId && !isSystemActor(actor) && !actor.isSuperAdmin) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      'No tienes permiso para acceder a los roles de otra compañía.',
      'COMPANY_FORBIDDEN'
    );
  }

  const company = await prismaRoot.company.findFirst({
    where: { id: targetCompanyId, deletedAt: null },
    select: { id: true },
  });
  if (!company) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Compañía no encontrada.', 'COMPANY_NOT_FOUND');
  }
  return company.id;
}

function assertCanReadRoles(actor: AuthUser, targetCompanyId: string): void {
  if (isSystemActor(actor) || actor.isSuperAdmin) {
    return;
  }
  if (
    actor.companyId === targetCompanyId &&
    (actor.role === 'OWNER' || actor.role === 'ADMIN' || actor.isOwner)
  ) {
    return;
  }
  throw new ApiError(
    StatusCodes.FORBIDDEN,
    'No tienes permisos para consultar los roles de la compañía.',
    'ROLE_FORBIDDEN'
  );
}

function assertCanManageRoles(actor: AuthUser, targetCompanyId: string): void {
  if (isSystemActor(actor)) {
    return;
  }
  if (isOwnerActor(actor, targetCompanyId)) {
    return;
  }
  throw new ApiError(
    StatusCodes.FORBIDDEN,
    'Solo el OWNER de la compañía o SYSTEM puede gestionar roles y permisos personalizados.',
    'ROLE_MANAGEMENT_FORBIDDEN'
  );
}

function assertCanAssignCustomRole(actor: AuthUser, targetCompanyId: string): void {
  if (isSystemActor(actor) || actor.isSuperAdmin) {
    return;
  }
  if (
    actor.companyId === targetCompanyId &&
    (actor.role === 'OWNER' || actor.role === 'ADMIN' || actor.isOwner)
  ) {
    return;
  }
  throw new ApiError(
    StatusCodes.FORBIDDEN,
    'No tienes permiso para asignar roles personalizados en esta compañía.',
    'ROLE_ASSIGN_FORBIDDEN'
  );
}

function assertMutableRoleKey(key: string): string {
  const normalized = key.trim().toLowerCase();
  if (RESERVED_ROLE_KEYS.has(normalized)) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      'Los roles internos del sistema (SYSTEM, OWNER, ADMIN, MEMBER) no se pueden editar ni eliminar.',
      'RESERVED_ROLE_PROTECTED'
    );
  }
  return normalized;
}

export function getAvailableModules() {
  return {
    modules: [...ERP_MODULES],
    actions: [...PERMISSION_ACTIONS],
  };
}

export async function listCompanyCustomRoles(
  actor: AuthUser,
  requestedCompanyId?: string
): Promise<CompanyRolesConfigDto> {
  const companyId = await resolveTargetCompanyId(actor, requestedCompanyId);
  assertCanReadRoles(actor, companyId);

  const customRoles = await getCompanyCustomRoles(companyId);
  return {
    companyId,
    customRoles,
  };
}

export async function getCustomRoleByKey(
  actor: AuthUser,
  key: string,
  requestedCompanyId?: string
): Promise<CustomRoleDetailDto> {
  const companyId = await resolveTargetCompanyId(actor, requestedCompanyId);
  assertCanReadRoles(actor, companyId);

  const normalizedKey = key.trim().toLowerCase();
  const row = await runWithCompanyContext(companyId, (tx) =>
    tx.companyCustomRole.findUnique({
      where: { companyId_key: { companyId, key: normalizedKey } },
      include: {
        _count: {
          select: {
            users: { where: { deletedAt: null } },
          },
        },
      },
    })
  );

  if (!row) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Rol personalizado no encontrado.', 'CUSTOM_ROLE_NOT_FOUND');
  }

  return toCustomRoleDto(row);
}

export async function createCustomRole(
  actor: AuthUser,
  input: CreateCustomRoleInput
): Promise<CustomRoleDetailDto> {
  const companyId = await resolveTargetCompanyId(actor, input.companyId);
  assertCanManageRoles(actor, companyId);

  const resolvedKey = assertMutableRoleKey(input.key ?? slugifyRoleKey(input.name));
  const { modules, permissions } = syncModulesWithPermissions(input.modules, input.permissions);

  const created = await runWithCompanyContext(companyId, async (tx) => {
    const existing = await tx.companyCustomRole.findUnique({
      where: { companyId_key: { companyId, key: resolvedKey } },
      select: { id: true },
    });
    if (existing) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        `Ya existe un rol personalizado con la clave "${resolvedKey}" en esta compañía.`,
        'CUSTOM_ROLE_EXISTS'
      );
    }

    return tx.companyCustomRole.create({
      data: {
        companyId,
        key: resolvedKey,
        name: input.name.trim(),
        description: input.description ?? null,
        modules: modules as unknown as Prisma.InputJsonValue,
        permissions: permissions as unknown as Prisma.InputJsonValue,
        isActive: input.isActive ?? true,
      },
      include: {
        _count: {
          select: {
            users: { where: { deletedAt: null } },
          },
        },
      },
    });
  });

  invalidateCompanyCustomRolesCache(companyId);

  await writeAudit({
    companyId,
    userId: actor.id,
    action: 'company.custom_role.create',
    entity: 'CompanyCustomRole',
    entityId: created.id,
    newValues: { key: resolvedKey, name: created.name, modules, permissions },
  });

  return toCustomRoleDto(created);
}

export async function updateCustomRole(
  actor: AuthUser,
  key: string,
  input: UpdateCustomRoleInput
): Promise<CustomRoleDetailDto> {
  const companyId = await resolveTargetCompanyId(actor, input.companyId);
  assertCanManageRoles(actor, companyId);

  const normalizedKey = assertMutableRoleKey(key);
  const { updated, modules, permissions } = await runWithCompanyContext(companyId, async (tx) => {
    const existing = await tx.companyCustomRole.findUnique({
      where: { companyId_key: { companyId, key: normalizedKey } },
    });
    if (!existing) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Rol personalizado no encontrado.', 'CUSTOM_ROLE_NOT_FOUND');
    }

    const nextPermsInput =
      input.permissions !== undefined
        ? input.permissions
        : normalizeModulePermissions(existing.permissions);
    const nextModulesInput =
      input.modules !== undefined ? input.modules : parseModulesList(existing.modules);

    const synced = syncModulesWithPermissions(nextModulesInput, nextPermsInput);

    const row = await tx.companyCustomRole.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        modules: synced.modules as unknown as Prisma.InputJsonValue,
        permissions: synced.permissions as unknown as Prisma.InputJsonValue,
      },
      include: {
        _count: {
          select: {
            users: { where: { deletedAt: null } },
          },
        },
      },
    });
    return { updated: row, modules: synced.modules, permissions: synced.permissions };
  });

  invalidateCompanyCustomRolesCache(companyId);

  await writeAudit({
    companyId,
    userId: actor.id,
    action: 'company.custom_role.update',
    entity: 'CompanyCustomRole',
    entityId: updated.id,
    newValues: { key: normalizedKey, name: updated.name, modules, permissions, isActive: updated.isActive },
  });

  return toCustomRoleDto(updated);
}

export async function setCustomRolePermissions(
  actor: AuthUser,
  key: string,
  input: SetRolePermissionsInput
): Promise<CustomRoleDetailDto> {
  return updateCustomRole(actor, key, {
    companyId: input.companyId,
    modules: input.modules,
    permissions: input.permissions,
  });
}

export async function deleteCustomRole(
  actor: AuthUser,
  key: string,
  requestedCompanyId?: string
): Promise<{ companyId: string; key: string }> {
  const companyId = await resolveTargetCompanyId(actor, requestedCompanyId);
  assertCanManageRoles(actor, companyId);

  const normalizedKey = assertMutableRoleKey(key);
  const existingId = await runWithCompanyContext(companyId, async (tx) => {
    const existing = await tx.companyCustomRole.findUnique({
      where: { companyId_key: { companyId, key: normalizedKey } },
      select: { id: true },
    });
    if (!existing) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Rol personalizado no encontrado.', 'CUSTOM_ROLE_NOT_FOUND');
    }

    await tx.user.updateMany({
      where: { companyId, customRoleKey: normalizedKey },
      data: { customRoleKey: null },
    });
    await tx.companyCustomRole.delete({
      where: { id: existing.id },
    });
    return existing.id;
  });

  invalidateCompanyCustomRolesCache(companyId);

  await writeAudit({
    companyId,
    userId: actor.id,
    action: 'company.custom_role.delete',
    entity: 'CompanyCustomRole',
    entityId: existingId,
    newValues: { deletedKey: normalizedKey },
  });

  return { companyId, key: normalizedKey };
}

export async function assignCustomRoleToUser(
  actor: AuthUser,
  userId: string,
  input: AssignCustomRoleInput
): Promise<{ userId: string; companyId: string; customRoleKey: string | null }> {
  const companyId = await resolveTargetCompanyId(actor, input.companyId);
  assertCanAssignCustomRole(actor, companyId);

  const targetUser = await prismaRoot.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: { id: true, companyId: true, role: true },
  });
  if (!targetUser) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Usuario no encontrado.', 'USER_NOT_FOUND');
  }

  if (targetUser.role === 'SYSTEM') {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      'No se puede modificar el rol de un usuario SYSTEM.',
      'SYSTEM_ROLE_PROTECTED'
    );
  }

  if (targetUser.role !== 'MEMBER') {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Los roles personalizados solo aplican a usuarios con rol interno MEMBER.',
      'CUSTOM_ROLE_MEMBER_ONLY'
    );
  }

  if (targetUser.companyId !== companyId) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'El customRoleKey solo puede asignarse a usuarios cuya compañía principal coincide con esta compañía.',
      'USER_COMPANY_MISMATCH'
    );
  }

  if (input.customRoleKey !== null) {
    await assertValidCompanyCustomRole(companyId, input.customRoleKey);
  }

  await runWithCompanyContext(companyId, async (tx) => {
    await tx.user.update({
      where: { id: targetUser.id },
      data: { customRoleKey: input.customRoleKey },
    });
  });

  invalidateCompanyCustomRolesCache(companyId);

  await writeAudit({
    companyId,
    userId: actor.id,
    action: 'company.custom_role.assign',
    entity: 'User',
    entityId: targetUser.id,
    newValues: { targetUserId: targetUser.id, customRoleKey: input.customRoleKey },
  });

  return {
    userId: targetUser.id,
    companyId,
    customRoleKey: input.customRoleKey,
  };
}
