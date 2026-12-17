import type { CompanyRole, Prisma } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma, prismaRoot } from '../../config/database';
import { ApiError } from '../../utils/api-error';
import { hashPassword } from '../../utils/password';
import { getRoleNameForCompanyRole } from '../auth/auth-service';
import { seedCompanyRoles } from '../auth/role-templates';
import { assertValidCompanyCustomRole } from '../roles/roles-service';
import type {
  CreateUserInput,
  UpdateUserCompanyInput,
  UpsertUserEmployeeInput,
} from './dto/users.dto';

export interface EmployeeSummaryDto {
  id: string;
  branchId: string;
  branchName: string;
  identification: string | null;
  position: string | null;
}

export interface TeamUserDto {
  id: string;
  companyId: string;
  branchId: string | null;
  membershipId: string;
  email: string;
  firstName: string;
  lastName: string;
  role: CompanyRole;
  roleName: string;
  customRoleKey: string | null;
  isOwner: boolean;
  isActive: boolean;
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  employee: EmployeeSummaryDto | null;
}

function deriveCompanyRole(
  userRole: CompanyRole,
  isOwner: boolean,
  roleName: string
): CompanyRole {
  if (userRole === 'SYSTEM') {
    return 'SYSTEM';
  }
  if (isOwner) {
    return 'OWNER';
  }
  if (roleName === 'Admin' || roleName === 'Manager') {
    return 'ADMIN';
  }
  return 'MEMBER';
}

function slugifyUsername(base: string): string {
  return (
    base
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24) || 'user'
  );
}

async function resolveUniqueUsername(
  tx: Prisma.TransactionClient,
  requested: string | undefined,
  email: string
): Promise<string> {
  const seed = requested?.trim() || email.split('@')[0] || 'user';
  const base = slugifyUsername(seed.replace(/\./g, '-'));
  for (let index = 1; ; index += 1) {
    const candidate = index === 1 ? base : `${base}${index}`;
    const existing = await tx.user.findUnique({ where: { username: candidate } });
    if (!existing) {
      return candidate;
    }
  }
}

async function runForCompany<T>(
  actor: AuthUser,
  targetCompanyId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  if (targetCompanyId === actor.companyId) {
    return prisma.$transaction(fn);
  }
  return prismaRoot.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.company_id', ${targetCompanyId}, true)`;
    return fn(tx);
  });
}

async function resolveTargetCompanyId(
  actor: AuthUser,
  requestedCompanyId?: string
): Promise<string> {
  const targetCompanyId = requestedCompanyId?.trim() || actor.companyId;
  if (targetCompanyId !== actor.companyId && actor.role !== 'SYSTEM' && !actor.isSuperAdmin) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      'Solo un superadministrador o SYSTEM puede asignar usuarios a otra empresa.',
      'USER_COMPANY_FORBIDDEN'
    );
  }
  const company = await prisma.company.findFirst({
    where: { id: targetCompanyId, deletedAt: null, isActive: true },
    select: { id: true },
  });
  if (!company) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      'Empresa no encontrada o inactiva.',
      'COMPANY_NOT_FOUND'
    );
  }
  return company.id;
}

async function ensureCompanyMembershipAndRole(
  tx: Prisma.TransactionClient,
  companyId: string,
  userId: string,
  role: CompanyRole
) {
  let rbacRoles = await tx.role.findMany({
    where: { companyId },
    select: { id: true, name: true },
  });
  if (rbacRoles.length === 0) {
    const seeded = await seedCompanyRoles(tx, companyId);
    rbacRoles = seeded.map((item) => ({ id: item.id, name: item.name }));
  }

  const targetName = getRoleNameForCompanyRole(role);
  const rbacRole =
    rbacRoles.find((item) => item.name === targetName) ?? rbacRoles[0];
  if (!rbacRole) {
    throw new ApiError(
      StatusCodes.INTERNAL_SERVER_ERROR,
      'No se pudo resolver un rol para la empresa.',
      'COMPANY_ROLES_MISSING'
    );
  }

  const membership = await tx.membership.upsert({
    where: { userId_companyId: { userId, companyId } },
    update: {
      roleId: rbacRole.id,
      isOwner: role === 'OWNER',
      status: 'ACTIVE',
    },
    create: {
      userId,
      companyId,
      roleId: rbacRole.id,
      isOwner: role === 'OWNER',
      status: 'ACTIVE',
    },
    include: {
      role: { select: { name: true } },
    },
  });

  await tx.userRole.upsert({
    where: { userId_roleId: { userId, roleId: rbacRole.id } },
    update: {},
    create: { userId, roleId: rbacRole.id },
  });

  return membership;
}

async function upsertEmployeeForBranch(
  tx: Prisma.TransactionClient,
  params: {
    companyId: string;
    userId: string;
    branchId: string;
    firstName: string;
    lastName: string;
    identification?: string | null;
    position?: string | null;
    isActive?: boolean;
  }
) {
  const branch = await tx.branch.findFirst({
    where: { id: params.branchId, companyId: params.companyId, deletedAt: null },
    select: { id: true, name: true },
  });
  if (!branch) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'La sucursal seleccionada no pertenece a la empresa del usuario.',
      'EMPLOYEE_BRANCH_MISMATCH'
    );
  }

  const employee = await tx.employee.upsert({
    where: { userId: params.userId },
    update: {
      branchId: branch.id,
      firstName: params.firstName,
      lastName: params.lastName,
      ...(params.identification !== undefined
        ? { identification: params.identification }
        : {}),
      ...(params.position !== undefined ? { position: params.position } : {}),
      ...(params.isActive !== undefined ? { isActive: params.isActive } : {}),
      deletedAt: null,
    },
    create: {
      branchId: branch.id,
      userId: params.userId,
      firstName: params.firstName,
      lastName: params.lastName,
      identification: params.identification ?? null,
      position: params.position ?? null,
      isActive: params.isActive ?? true,
    },
    include: {
      branch: { select: { id: true, name: true } },
    },
  });

  return {
    id: employee.id,
    branchId: employee.branchId,
    branchName: employee.branch.name,
    identification: employee.identification,
    position: employee.position,
  };
}

export async function listCompanyUsers(companyId: string): Promise<TeamUserDto[]> {
  const memberships = await prisma.membership.findMany({
    where: {
      companyId,
      status: 'ACTIVE',
      user: { deletedAt: null, isActive: true },
    },
    include: {
      user: {
        select: {
          id: true,
          companyId: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          customRoleKey: true,
          isActive: true,
          emailVerified: true,
          lastLoginAt: true,
          createdAt: true,
          employee: {
            select: {
              id: true,
              branchId: true,
              identification: true,
              position: true,
              deletedAt: true,
              branch: { select: { name: true, companyId: true } },
            },
          },
        },
      },
      role: { select: { name: true } },
    },
    orderBy: [{ isOwner: 'desc' }, { createdAt: 'asc' }],
  });

  return memberships.map((membership) => {
    const emp =
      membership.user.employee &&
      !membership.user.employee.deletedAt &&
      membership.user.employee.branch.companyId === companyId
        ? {
            id: membership.user.employee.id,
            branchId: membership.user.employee.branchId,
            branchName: membership.user.employee.branch.name,
            identification: membership.user.employee.identification,
            position: membership.user.employee.position,
          }
        : null;

    return {
      id: membership.user.id,
      companyId: membership.user.companyId,
      branchId: emp?.branchId ?? null,
      membershipId: membership.id,
      email: membership.user.email,
      firstName: membership.user.firstName,
      lastName: membership.user.lastName,
      role: deriveCompanyRole(membership.user.role, membership.isOwner, membership.role.name),
      roleName:
        membership.user.role === 'SYSTEM'
          ? 'System'
          : membership.isOwner
            ? 'Owner'
            : membership.role.name,
      customRoleKey:
        membership.user.companyId === companyId
          ? (membership.user.customRoleKey ?? null)
          : null,
      isOwner: membership.isOwner,
      isActive: membership.user.isActive,
      emailVerified: membership.user.emailVerified,
      lastLoginAt: membership.user.lastLoginAt?.toISOString() ?? null,
      createdAt: membership.user.createdAt.toISOString(),
      employee: emp,
    };
  });
}

export async function createCompanyUser(
  actor: AuthUser,
  input: CreateUserInput
): Promise<TeamUserDto> {
  const targetCompanyId = await resolveTargetCompanyId(actor, input.companyId);
  const existingEmail = await prisma.user.findUnique({
    where: { email: input.email.toLowerCase() },
    select: { id: true },
  });
  if (existingEmail) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      'Ya existe un usuario con ese correo electrónico.',
      'USER_EMAIL_EXISTS'
    );
  }

  const role: CompanyRole = input.role ?? 'MEMBER';
  const customRoleKey = input.customRoleKey ?? null;
  if (customRoleKey) {
    await assertValidCompanyCustomRole(targetCompanyId, customRoleKey);
  }
  const passwordHash = await hashPassword(input.password);
  const employeeInput =
    input.employee ?? (input.branchId ? { branchId: input.branchId } : undefined);

  return runForCompany(actor, targetCompanyId, async (tx) => {
    const username = await resolveUniqueUsername(
      tx,
      input.username,
      input.email.toLowerCase()
    );

    const user = await tx.user.create({
      data: {
        companyId: targetCompanyId,
        email: input.email.toLowerCase(),
        username,
        passwordHash,
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        role,
        customRoleKey,
        isActive: true,
        emailVerified: true,
      },
    });

    const membership = await ensureCompanyMembershipAndRole(
      tx,
      targetCompanyId,
      user.id,
      role
    );

    const employee = employeeInput
      ? await upsertEmployeeForBranch(tx, {
          companyId: targetCompanyId,
          userId: user.id,
          branchId: employeeInput.branchId,
          firstName: employeeInput.firstName?.trim() || user.firstName,
          lastName: employeeInput.lastName?.trim() || user.lastName,
          identification: employeeInput.identification,
          position: employeeInput.position,
          isActive: employeeInput.isActive,
        })
      : null;

    return {
      id: user.id,
      companyId: user.companyId,
      branchId: employee?.branchId ?? null,
      membershipId: membership.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: deriveCompanyRole(user.role, membership.isOwner, membership.role.name),
      roleName: membership.isOwner ? 'Owner' : membership.role.name,
      customRoleKey: user.customRoleKey ?? null,
      isOwner: membership.isOwner,
      isActive: user.isActive,
      emailVerified: user.emailVerified,
      lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
      createdAt: user.createdAt.toISOString(),
      employee,
    };
  });
}

export async function assignUserCompany(
  actor: AuthUser,
  userId: string,
  input: UpdateUserCompanyInput
): Promise<{ id: string; companyId: string; membershipId: string }> {
  const targetCompanyId = await resolveTargetCompanyId(actor, input.companyId);
  const targetUser = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: { id: true, companyId: true, role: true },
  });
  if (!targetUser) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Usuario no encontrado.', 'USER_NOT_FOUND');
  }
  if (targetUser.role === 'SYSTEM' && actor.role !== 'SYSTEM') {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      'No tienes permiso para modificar un usuario SYSTEM.',
      'SYSTEM_ROLE_PROTECTED'
    );
  }

  if (targetUser.companyId !== targetCompanyId) {
    await runForCompany(actor, targetUser.companyId, async (tx) => {
      await tx.employee.updateMany({
        where: { userId: targetUser.id },
        data: { userId: null },
      });
    });
  }

  return runForCompany(actor, targetCompanyId, async (tx) => {
    await tx.user.update({
      where: { id: targetUser.id },
      data: {
        companyId: targetCompanyId,
        ...(targetUser.companyId !== targetCompanyId ? { customRoleKey: null } : {}),
      },
    });

    const membership = await ensureCompanyMembershipAndRole(
      tx,
      targetCompanyId,
      targetUser.id,
      targetUser.role
    );

    return {
      id: targetUser.id,
      companyId: targetCompanyId,
      membershipId: membership.id,
    };
  });
}

export async function upsertUserEmployee(
  actor: AuthUser,
  userId: string,
  input: UpsertUserEmployeeInput
): Promise<EmployeeSummaryDto> {
  const targetUser = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: { id: true, companyId: true, role: true, firstName: true, lastName: true },
  });
  if (!targetUser) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Usuario no encontrado.', 'USER_NOT_FOUND');
  }
  if (targetUser.role === 'SYSTEM' && actor.role !== 'SYSTEM') {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      'No tienes permiso para modificar un usuario SYSTEM.',
      'SYSTEM_ROLE_PROTECTED'
    );
  }
  if (targetUser.companyId !== actor.companyId && actor.role !== 'SYSTEM' && !actor.isSuperAdmin) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      'No tienes permiso sobre usuarios de otra empresa.',
      'USER_COMPANY_FORBIDDEN'
    );
  }

  return runForCompany(actor, targetUser.companyId, (tx) =>
    upsertEmployeeForBranch(tx, {
      companyId: targetUser.companyId,
      userId: targetUser.id,
      branchId: input.branchId,
      firstName: input.firstName?.trim() || targetUser.firstName,
      lastName: input.lastName?.trim() || targetUser.lastName,
      identification: input.identification,
      position: input.position,
      isActive: input.isActive,
    })
  );
}
