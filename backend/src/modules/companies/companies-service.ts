import type {
  Branch,
  Company,
  CompanyRole,
  CompanyStatus,
  MembershipStatus,
  Prisma,
} from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma, prismaRoot } from '../../config/database';
import { ApiError } from '../../utils/api-error';
import { writeAudit } from '../../utils/audit';
import { buildPaginationMeta, getPagination, type PaginationMeta } from '../../utils/pagination';
import {
  attachSystemUsersToCompany,
  getRoleNameForCompanyRole,
} from '../auth/auth-service';
import { seedCompanyRoles } from '../auth/role-templates';
import type {
  AddCompanyMemberInput,
  CreateBranchInput,
  CreateCompanyInput,
  ListCompaniesQuery,
  UpdateCompanyInput,
} from './dto/companies.dto';

export interface BranchSummaryDto {
  id: string;
  companyId: string;
  code: string;
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface CompanyDto {
  id: string;
  name: string;
  slug: string;
  legalName: string | null;
  taxId: string | null;
  email: string | null;
  currency: string;
  timezone: string;
  locale: string;
  isActive: boolean;
  status: CompanyStatus;
  createdAt: string;
  updatedAt: string;
  branchesCount?: number;
  usersCount?: number;
}

export interface CompanyMemberDto {
  membershipId: string;
  companyId: string;
  userId: string;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  primaryCompanyId: string;
  role: CompanyRole;
  roleId: string;
  roleName: string;
  customRoleKey: string | null;
  isOwner: boolean;
  status: MembershipStatus;
  joinedAt: string;
}

function slugify(value: string): string {
  return (
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50) || 'company'
  );
}

async function resolveUniqueSlug(
  tx: Prisma.TransactionClient,
  base: string
): Promise<string> {
  const root = slugify(base);
  for (let index = 1; ; index += 1) {
    const candidate = index === 1 ? root : `${root}-${index}`;
    const existing = await tx.company.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing) {
      return candidate;
    }
  }
}

function toBranchDto(branch: Branch): BranchSummaryDto {
  return {
    id: branch.id,
    companyId: branch.companyId,
    code: branch.code,
    name: branch.name,
    address: branch.address,
    phone: branch.phone,
    email: branch.email,
    isActive: branch.isActive,
    createdAt: branch.createdAt.toISOString(),
  };
}

function toCompanyDto(
  company: Company & { _count?: { branches: number; users: number } }
): CompanyDto {
  return {
    id: company.id,
    name: company.name,
    slug: company.slug,
    legalName: company.legalName,
    taxId: company.taxId,
    email: company.email,
    currency: company.currency,
    timezone: company.timezone,
    locale: company.locale,
    isActive: company.isActive,
    status: company.status,
    createdAt: company.createdAt.toISOString(),
    updatedAt: company.updatedAt.toISOString(),
    ...(company._count
      ? { branchesCount: company._count.branches, usersCount: company._count.users }
      : {}),
  };
}

async function assertCompanyAccess(actor: AuthUser, companyId: string): Promise<Company> {
  const company = await prisma.company.findFirst({
    where: { id: companyId, deletedAt: null },
  });
  if (!company) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Empresa no encontrada.', 'COMPANY_NOT_FOUND');
  }
  if (actor.role === 'SYSTEM' || actor.isSuperAdmin || actor.companyId === company.id) {
    return company;
  }
  const membership = await prisma.membership.findFirst({
    where: { userId: actor.id, companyId: company.id, status: 'ACTIVE' },
    select: { id: true },
  });
  if (!membership) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      'No tienes acceso a esta empresa.',
      'COMPANY_FORBIDDEN'
    );
  }
  return company;
}

async function assertCompanyAdminAccess(actor: AuthUser, companyId: string): Promise<Company> {
  const company = await prisma.company.findFirst({
    where: { id: companyId, deletedAt: null },
  });
  if (!company) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Empresa no encontrada.', 'COMPANY_NOT_FOUND');
  }
  if (actor.role === 'SYSTEM' || actor.isSuperAdmin || actor.companyId === company.id) {
    return company;
  }
  const membership = await prisma.membership.findFirst({
    where: { userId: actor.id, companyId: company.id, status: 'ACTIVE' },
    include: { role: { select: { name: true } } },
  });
  const canManage =
    Boolean(membership) &&
    (membership!.isOwner ||
      membership!.role.name === 'Admin' ||
      membership!.role.name === 'Manager');
  if (!canManage) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      'Solo un propietario o administrador de esta empresa puede gestionar sus miembros.',
      'COMPANY_FORBIDDEN'
    );
  }
  return company;
}

function deriveMemberCompanyRole(
  userRole: CompanyRole,
  isOwner: boolean,
  roleName: string
): CompanyRole {
  if (userRole === 'SYSTEM') {
    return 'SYSTEM';
  }
  if (isOwner || roleName === 'Admin') {
    return 'OWNER';
  }
  if (roleName === 'Manager') {
    return 'ADMIN';
  }
  return 'MEMBER';
}

const MEMBERSHIP_WITH_USER_ROLE = {
  user: {
    select: {
      id: true,
      email: true,
      username: true,
      firstName: true,
      lastName: true,
      companyId: true,
      role: true,
      customRoleKey: true,
    },
  },
  role: { select: { id: true, name: true } },
} as const;

type MembershipWithUserRole = Prisma.MembershipGetPayload<{
  include: typeof MEMBERSHIP_WITH_USER_ROLE;
}>;

function toCompanyMemberDto(membership: MembershipWithUserRole): CompanyMemberDto {
  return {
    membershipId: membership.id,
    companyId: membership.companyId,
    userId: membership.user.id,
    email: membership.user.email,
    username: membership.user.username,
    firstName: membership.user.firstName,
    lastName: membership.user.lastName,
    primaryCompanyId: membership.user.companyId,
    role: deriveMemberCompanyRole(membership.user.role, membership.isOwner, membership.role.name),
    roleId: membership.role.id,
    roleName: membership.user.role === 'SYSTEM' ? 'System' : membership.role.name,
    customRoleKey:
      membership.user.companyId === membership.companyId
        ? (membership.user.customRoleKey ?? null)
        : null,
    isOwner: membership.isOwner,
    status: membership.status,
    joinedAt: membership.joinedAt.toISOString(),
  };
}

async function runInCompanyTenant<T>(
  actor: AuthUser,
  companyId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  if (companyId === actor.companyId) {
    return prisma.$transaction(fn);
  }
  return prismaRoot.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.company_id', ${companyId}, true)`;
    return fn(tx);
  });
}

async function ensureUniqueTaxId(
  taxId: string | null | undefined,
  excludeCompanyId?: string
): Promise<void> {
  if (!taxId) {
    return;
  }
  const existing = await prisma.company.findFirst({
    where: {
      taxId,
      ...(excludeCompanyId ? { id: { not: excludeCompanyId } } : {}),
    },
    select: { id: true },
  });
  if (existing) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      `Ya existe una empresa registrada con el RUC/identificación ${taxId}.`,
      'COMPANY_TAX_ID_EXISTS'
    );
  }
}

export async function listCompanies(
  actor: AuthUser,
  query: ListCompaniesQuery
): Promise<{ items: CompanyDto[]; meta: PaginationMeta }> {
  const pagination = getPagination({ page: query.page, limit: query.limit });
  const where: Prisma.CompanyWhereInput = {
    deletedAt: null,
    ...(query.status ? { status: query.status } : {}),
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    ...(query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: 'insensitive' } },
            { legalName: { contains: query.search, mode: 'insensitive' } },
            { taxId: { contains: query.search, mode: 'insensitive' } },
            { slug: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {}),
    ...(actor.role === 'SYSTEM' || actor.isSuperAdmin
      ? {}
      : {
          OR: [
            { id: actor.companyId },
            { memberships: { some: { userId: actor.id, status: 'ACTIVE' } } },
          ],
        }),
  };

  const [total, rows] = await Promise.all([
    prisma.company.count({ where }),
    prisma.company.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: [{ createdAt: 'desc' }],
      include: {
        _count: {
          select: {
            branches: { where: { deletedAt: null } },
            users: { where: { deletedAt: null } },
          },
        },
      },
    }),
  ]);

  return {
    items: rows.map(toCompanyDto),
    meta: buildPaginationMeta(total, pagination),
  };
}

export async function getCompanyById(
  actor: AuthUser,
  id: string
): Promise<CompanyDto & { branches: BranchSummaryDto[] }> {
  const company = await assertCompanyAccess(actor, id);
  const branches = await runInCompanyTenant(actor, company.id, (tx) =>
    tx.branch.findMany({
      where: { companyId: company.id, deletedAt: null },
      orderBy: [{ createdAt: 'asc' }],
    })
  );

  return {
    ...toCompanyDto(company),
    branches: branches.map(toBranchDto),
  };
}

export async function createCompany(
  actor: AuthUser,
  input: CreateCompanyInput
): Promise<CompanyDto & { defaultBranch: BranchSummaryDto }> {
  await ensureUniqueTaxId(input.taxId);

  const created = await prismaRoot.$transaction(async (tx) => {
    const slug = await resolveUniqueSlug(tx, input.slug ?? input.name);
    const company = await tx.company.create({
      data: {
        name: input.name.trim(),
        slug,
        legalName: input.legalName ?? null,
        taxId: input.taxId ?? null,
        email: input.email ?? null,
        currency: input.currency ?? 'USD',
        timezone: input.timezone ?? 'America/Guayaquil',
        locale: input.locale ?? 'es-EC',
        status: input.status ?? 'ACTIVE',
        isActive: true,
      },
    });

    await tx.$executeRaw`SELECT set_config('app.company_id', ${company.id}, true)`;

    const roles = await seedCompanyRoles(tx, company.id);
    const adminRole = roles.find((role) => role.name === 'Admin') ?? roles[0];
    if (!adminRole) {
      throw new ApiError(
        StatusCodes.INTERNAL_SERVER_ERROR,
        'No se pudieron inicializar los roles de la empresa.',
        'COMPANY_ROLES_MISSING'
      );
    }

    await tx.membership.upsert({
      where: { userId_companyId: { userId: actor.id, companyId: company.id } },
      update: {
        roleId: adminRole.id,
        isOwner: true,
        status: 'ACTIVE',
      },
      create: {
        userId: actor.id,
        companyId: company.id,
        roleId: adminRole.id,
        isOwner: true,
        status: 'ACTIVE',
      },
    });

    await tx.userRole.upsert({
      where: { userId_roleId: { userId: actor.id, roleId: adminRole.id } },
      update: {},
      create: { userId: actor.id, roleId: adminRole.id },
    });

    await attachSystemUsersToCompany(tx, company.id, adminRole.id);

    const branchCode = (input.defaultBranch?.code?.trim() || 'SUC-01').toUpperCase();
    const defaultBranch = await tx.branch.create({
      data: {
        companyId: company.id,
        code: branchCode,
        name: input.defaultBranch?.name?.trim() || 'Sede Central',
        address: input.defaultBranch?.address ?? null,
        phone: input.defaultBranch?.phone ?? null,
        email: input.defaultBranch?.email ?? null,
        isActive: input.defaultBranch?.isActive ?? true,
      },
    });

    return { company, defaultBranch };
  });

  await writeAudit({
    companyId: created.company.id,
    userId: actor.id,
    action: 'company.create',
    entity: 'Company',
    entityId: created.company.id,
    newValues: {
      name: created.company.name,
      slug: created.company.slug,
      defaultBranchId: created.defaultBranch.id,
    },
  });

  return {
    ...toCompanyDto(created.company),
    defaultBranch: toBranchDto(created.defaultBranch),
  };
}

export async function updateCompany(
  actor: AuthUser,
  id: string,
  input: UpdateCompanyInput
): Promise<CompanyDto> {
  const current = await assertCompanyAccess(actor, id);
  if (input.taxId !== undefined && input.taxId !== current.taxId) {
    await ensureUniqueTaxId(input.taxId, current.id);
  }

  const updated = await prisma.company.update({
    where: { id: current.id },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.legalName !== undefined ? { legalName: input.legalName } : {}),
      ...(input.taxId !== undefined ? { taxId: input.taxId } : {}),
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(input.currency !== undefined ? { currency: input.currency } : {}),
      ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      ...(input.locale !== undefined ? { locale: input.locale } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
    },
  });

  await writeAudit({
    companyId: updated.id,
    userId: actor.id,
    action: 'company.update',
    entity: 'Company',
    entityId: updated.id,
    newValues: input,
  });

  return toCompanyDto(updated);
}

export async function deleteCompany(actor: AuthUser, id: string): Promise<{ id: string }> {
  const current = await assertCompanyAccess(actor, id);
  if (current.id === actor.companyId && actor.role !== 'SYSTEM' && !actor.isSuperAdmin) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      'No puedes eliminar la empresa con la que tienes sesión activa.',
      'COMPANY_ACTIVE_SESSION'
    );
  }

  await prisma.company.update({
    where: { id: current.id },
    data: {
      deletedAt: new Date(),
      isActive: false,
      status: 'CANCELLED',
    },
  });

  return { id: current.id };
}

export async function listCompanyBranches(
  actor: AuthUser,
  companyId: string
): Promise<BranchSummaryDto[]> {
  const company = await assertCompanyAccess(actor, companyId);
  const branches = await runInCompanyTenant(actor, company.id, (tx) =>
    tx.branch.findMany({
      where: { companyId: company.id, deletedAt: null },
      orderBy: [{ createdAt: 'asc' }],
    })
  );
  return branches.map(toBranchDto);
}

export async function createCompanyBranch(
  actor: AuthUser,
  companyId: string,
  input: CreateBranchInput
): Promise<BranchSummaryDto> {
  const company = await assertCompanyAccess(actor, companyId);
  const normalizedCode = input.code.trim().toUpperCase();

  const branch = await runInCompanyTenant(actor, company.id, async (tx) => {
    const duplicate = await tx.branch.findUnique({
      where: { companyId_code: { companyId: company.id, code: normalizedCode } },
      select: { id: true },
    });
    if (duplicate) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        `Ya existe una sucursal con el código ${normalizedCode} en esta empresa.`,
        'BRANCH_CODE_EXISTS'
      );
    }

    return tx.branch.create({
      data: {
        companyId: company.id,
        code: normalizedCode,
        name: input.name.trim(),
        address: input.address ?? null,
        phone: input.phone ?? null,
        email: input.email ?? null,
        isActive: input.isActive ?? true,
      },
    });
  });

  return toBranchDto(branch);
}

export async function listCompanyMembers(
  actor: AuthUser,
  companyId: string
): Promise<CompanyMemberDto[]> {
  const company = await assertCompanyAccess(actor, companyId);
  const memberships = await runInCompanyTenant(actor, company.id, (tx) =>
    tx.membership.findMany({
      where: {
        companyId: company.id,
        status: { not: 'REMOVED' },
        user: { deletedAt: null },
      },
      include: MEMBERSHIP_WITH_USER_ROLE,
      orderBy: [{ isOwner: 'desc' }, { joinedAt: 'asc' }],
    })
  );

  return memberships.map(toCompanyMemberDto);
}

export async function addCompanyMember(
  actor: AuthUser,
  companyId: string,
  input: AddCompanyMemberInput
): Promise<CompanyMemberDto> {
  const company = await assertCompanyAdminAccess(actor, companyId);

  const targetUser = await prismaRoot.user.findFirst({
    where: {
      deletedAt: null,
      ...(input.userId ? { id: input.userId } : { email: input.email }),
    },
  });
  if (!targetUser) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Usuario no encontrado.', 'USER_NOT_FOUND');
  }
  if (!targetUser.isActive) {
    throw new ApiError(StatusCodes.CONFLICT, 'El usuario está inactivo.', 'USER_INACTIVE');
  }
  if (targetUser.role === 'SYSTEM' && actor.role !== 'SYSTEM') {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      'No tienes permiso para modificar un usuario SYSTEM.',
      'SYSTEM_ROLE_PROTECTED'
    );
  }

  const membership = await runInCompanyTenant(actor, company.id, async (tx) => {
    const rbacRoleName = getRoleNameForCompanyRole(input.role);
    let targetRole = await tx.role.findFirst({
      where: { companyId: company.id, name: rbacRoleName },
    });
    if (!targetRole) {
      const seededRoles = await seedCompanyRoles(tx, company.id);
      targetRole =
        seededRoles.find((role) => role.name === rbacRoleName) ?? seededRoles[0] ?? null;
    }
    if (!targetRole) {
      throw new ApiError(
        StatusCodes.INTERNAL_SERVER_ERROR,
        'No se pudieron inicializar los roles de la empresa.',
        'COMPANY_ROLES_MISSING'
      );
    }

    const upserted = await tx.membership.upsert({
      where: { userId_companyId: { userId: targetUser.id, companyId: company.id } },
      update: {
        roleId: targetRole.id,
        isOwner: input.role === 'OWNER',
        status: 'ACTIVE',
        invitedById: actor.id,
      },
      create: {
        userId: targetUser.id,
        companyId: company.id,
        roleId: targetRole.id,
        isOwner: input.role === 'OWNER',
        status: 'ACTIVE',
        invitedById: actor.id,
      },
      include: MEMBERSHIP_WITH_USER_ROLE,
    });

    await tx.userRole.deleteMany({
      where: { userId: targetUser.id, role: { companyId: company.id } },
    });
    await tx.userRole.create({
      data: { userId: targetUser.id, roleId: targetRole.id },
    });

    return upserted;
  });

  await writeAudit({
    companyId: company.id,
    userId: actor.id,
    action: 'company.member.add',
    entity: 'Membership',
    entityId: membership.id,
    newValues: {
      targetUserId: targetUser.id,
      role: input.role,
    },
  });

  return toCompanyMemberDto(membership);
}

export async function removeCompanyMember(
  actor: AuthUser,
  companyId: string,
  userId: string
): Promise<{ companyId: string; userId: string }> {
  const company = await assertCompanyAdminAccess(actor, companyId);

  const removedMembershipId = await runInCompanyTenant(actor, company.id, async (tx) => {
    const membership = await tx.membership.findUnique({
      where: { userId_companyId: { userId, companyId: company.id } },
      include: { user: { select: { role: true } } },
    });
    if (!membership || membership.status === 'REMOVED') {
      throw new ApiError(
        StatusCodes.NOT_FOUND,
        'El usuario no pertenece a este espacio de trabajo.',
        'MEMBERSHIP_NOT_FOUND'
      );
    }
    if (membership.user.role === 'SYSTEM' && actor.role !== 'SYSTEM') {
      throw new ApiError(
        StatusCodes.FORBIDDEN,
        'No tienes permiso para remover a un usuario SYSTEM.',
        'SYSTEM_ROLE_PROTECTED'
      );
    }

    if (membership.isOwner) {
      const otherOwners = await tx.membership.count({
        where: {
          companyId: company.id,
          status: 'ACTIVE',
          isOwner: true,
          userId: { not: userId },
        },
      });
      if (otherOwners === 0) {
        throw new ApiError(
          StatusCodes.CONFLICT,
          'No puedes quitar al último propietario activo de la empresa.',
          'LAST_OWNER_CANNOT_BE_REMOVED'
        );
      }
    }

    const otherActiveMemberships = await tx.membership.count({
      where: {
        userId,
        status: 'ACTIVE',
        companyId: { not: company.id },
      },
    });
    if (otherActiveMemberships === 0) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        'No puedes quitar al usuario de su único espacio de trabajo activo.',
        'LAST_WORKSPACE_CANNOT_BE_REMOVED'
      );
    }

    await tx.membership.update({
      where: { id: membership.id },
      data: { status: 'REMOVED' },
    });

    await tx.userRole.deleteMany({
      where: { userId, role: { companyId: company.id } },
    });

    await tx.session.updateMany({
      where: { membershipId: membership.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    return membership.id;
  });

  await writeAudit({
    companyId: company.id,
    userId: actor.id,
    action: 'company.member.remove',
    entity: 'Membership',
    entityId: removedMembershipId,
    newValues: { targetUserId: userId },
  });

  return { companyId: company.id, userId };
}
