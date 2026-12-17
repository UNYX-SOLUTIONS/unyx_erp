import crypto from 'node:crypto';
import { StatusCodes } from 'http-status-codes';
import { Prisma, type Company, type CompanyRole, type User } from '@prisma/client';
import { prisma, prismaRoot } from '../../config/database';
import { getTenantStore } from '../../tenant/tenant-context';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { ApiError } from '../../utils/api-error';
import { hashPassword, comparePassword } from '../../utils/password';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  getRefreshTokenExpiry,
} from '../../utils/jwt';
import { writeAudit } from '../../utils/audit';
import { getCompanyCustomRoleByKey } from '../roles/roles-service';
import { expandRolePermissionsToCodes } from '../roles/types/roles.types';
import { seedCompanyRoles } from './role-templates';
import type {
  LoginInput,
  RefreshInput,
  RegisterInput,
} from './dto/auth.dto';
import type {
  AuthServiceResult,
  AuthSessionMeta,
  AuthTokens,
  CompanySummary,
  MeResponse,
  SafeUser,
  WorkspaceSummary,
} from './types/auth.types';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const PERMISSION_CACHE_TTL_MS = 30 * 1000;

const MEMBERSHIP_INCLUDE = {
  company: true,
  role: { select: { id: true, name: true } },
} as const;

type MembershipWithCompanyRole = Prisma.MembershipGetPayload<{
  include: {
    company: true;
    role: { select: { id: true; name: true } };
  };
}>;

const INVALID_CREDENTIALS_ERROR = new ApiError(
  StatusCodes.UNAUTHORIZED,
  'Credenciales inválidas',
  'AUTH_INVALID_CREDENTIALS'
);

const permissionCache = new Map<string, { codes: Set<string>; expiresAt: number }>();

let dummyPasswordHash: Promise<string> | null = null;

const RBAC_ROLE_BY_COMPANY_ROLE: Record<CompanyRole, string> = {
  SYSTEM: 'Admin',
  OWNER: 'Admin',
  ADMIN: 'Manager',
  MEMBER: 'Seller',
};

export function getRoleNameForCompanyRole(role: CompanyRole): string {
  return RBAC_ROLE_BY_COMPANY_ROLE[role];
}

function getDummyPasswordHash(): Promise<string> {
  if (!dummyPasswordHash) {
    dummyPasswordHash = hashPassword(crypto.randomBytes(16).toString('hex'));
  }
  return dummyPasswordHash;
}

function slugify(value: string, fallback: string): string {
  const slug = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
  return slug || fallback;
}

async function resolveUniqueCompanySlug(
  client: Prisma.TransactionClient | typeof prisma,
  base: string
): Promise<string> {
  const root = slugify(base, 'company');
  for (let index = 1; ; index += 1) {
    const candidate = index === 1 ? root : `${root}-${index}`;
    const existing = await client.company.findUnique({ where: { slug: candidate } });
    if (!existing) {
      return candidate;
    }
  }
}

async function resolveUniqueUsername(
  client: Prisma.TransactionClient,
  email: string
): Promise<string> {
  const local = email.split('@')[0] ?? 'user';
  const base = slugify(local.replace(/\./g, '-'), 'user').slice(0, 24) || 'user';
  for (let index = 1; ; index += 1) {
    const candidate = index === 1 ? base : `${base}${index}`;
    const existing = await client.user.findUnique({ where: { username: candidate } });
    if (!existing) {
      return candidate;
    }
  }
}

async function assignRbacRole(
  tx: Prisma.TransactionClient,
  companyId: string,
  userId: string,
  role: CompanyRole
): Promise<void> {
  const roleName = RBAC_ROLE_BY_COMPANY_ROLE[role];
  const rbacRole = await tx.role.findUnique({
    where: { companyId_name: { companyId, name: roleName } },
  });
  if (!rbacRole) {
    return;
  }
  await tx.userRole.upsert({
    where: { userId_roleId: { userId, roleId: rbacRole.id } },
    update: {},
    create: { userId, roleId: rbacRole.id },
  });
}

async function createWorkspaceCompany(
  tx: Prisma.TransactionClient,
  input: { name: string; slugBase?: string }
): Promise<Company> {
  const slug = await resolveUniqueCompanySlug(tx, input.slugBase ?? input.name);
  return tx.company.create({
    data: {
      name: input.name.trim(),
      slug,
      status: 'TRIAL',
      trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
    },
  });
}

async function createOwnerMembership(
  tx: Prisma.TransactionClient,
  companyId: string,
  userId: string
): Promise<MembershipWithCompanyRole> {
  const roles = await seedCompanyRoles(tx, companyId);
  const roleName = RBAC_ROLE_BY_COMPANY_ROLE.OWNER;
  const ownerRole = roles.find((role) => role.name === roleName);
  if (!ownerRole) {
    throw new ApiError(
      StatusCodes.INTERNAL_SERVER_ERROR,
      'No se pudieron crear los roles del espacio de trabajo',
      'COMPANY_ROLES_MISSING'
    );
  }
  const membership = await tx.membership.create({
    data: {
      userId,
      companyId,
      roleId: ownerRole.id,
      isOwner: true,
      status: 'ACTIVE',
    },
    include: MEMBERSHIP_INCLUDE,
  });
  await assignRbacRole(tx, companyId, userId, 'OWNER');
  return membership;
}

function deriveCompanyRole(
  user: Pick<User, 'role'>,
  membership: MembershipWithCompanyRole
): CompanyRole {
  if (user.role === 'SYSTEM') {
    return 'SYSTEM';
  }
  if (membership.isOwner) {
    return 'OWNER';
  }
  if (membership.role.name === 'Admin' || membership.role.name === 'Manager') {
    return 'ADMIN';
  }
  return 'MEMBER';
}

async function resolveUserBranchId(userId: string, companyId: string): Promise<string | null> {
  const queryBranch = async (client: Prisma.TransactionClient | typeof prisma) => {
    const employee = await client.employee.findFirst({
      where: {
        userId,
        deletedAt: null,
        branch: { companyId, deletedAt: null },
      },
      select: { branchId: true },
    });
    return employee?.branchId ?? null;
  };

  try {
    if (getTenantStore()?.companyId === companyId) {
      return await queryBranch(prisma);
    }

    return await prismaRoot.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.company_id', ${companyId}, true)`;
      return queryBranch(tx);
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === 'P2021' || error.code === 'P2022')
    ) {
      logger.warn(
        { code: error.code },
        'Tabla o columna employees aún no aplicada en BD; ejecuta pnpm --filter backend prisma:migrate:deploy'
      );
      return null;
    }
    throw error;
  }
}

function toSafeUser(
  user: User,
  membership?: MembershipWithCompanyRole,
  branchId: string | null = null
): SafeUser {
  return {
    id: user.id,
    companyId: membership?.companyId ?? user.companyId,
    branchId,
    email: user.email,
    username: user.username,
    firstName: user.firstName,
    lastName: user.lastName,
    role: membership ? deriveCompanyRole(user, membership) : user.role,
    customRoleKey:
      !membership || membership.companyId === user.companyId
        ? (user.customRoleKey ?? null)
        : null,
    avatarUrl: user.avatarUrl,
    phone: user.phone,
    isActive: user.isActive,
    isSuperAdmin: user.isSuperAdmin,
    emailVerified: user.emailVerified,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

function toCompanySummary(company: MembershipWithCompanyRole['company']): CompanySummary {
  return {
    id: company.id,
    name: company.name,
    slug: company.slug,
    currency: company.currency,
    timezone: company.timezone,
    status: company.status,
    trialEndsAt: company.trialEndsAt,
  };
}

function toWorkspaceSummary(
  membership: MembershipWithCompanyRole,
  userRole?: CompanyRole
): WorkspaceSummary {
  return {
    ...toCompanySummary(membership.company),
    membershipId: membership.id,
    roleId: membership.roleId,
    roleName:
      userRole === 'SYSTEM'
        ? 'System'
        : membership.isOwner
          ? 'Owner'
          : membership.role.name,
    isOwner: membership.isOwner,
  };
}

export async function attachSystemUsersToCompany(
  tx: Prisma.TransactionClient,
  companyId: string,
  adminRoleId: string
): Promise<void> {
  const systemUsers = await tx.user.findMany({
    where: { role: 'SYSTEM', isActive: true, deletedAt: null },
    select: { id: true },
  });

  for (const sysUser of systemUsers) {
    await tx.membership.upsert({
      where: { userId_companyId: { userId: sysUser.id, companyId } },
      update: { roleId: adminRoleId, status: 'ACTIVE' },
      create: {
        userId: sysUser.id,
        companyId,
        roleId: adminRoleId,
        isOwner: false,
        status: 'ACTIVE',
      },
    });

    await tx.userRole.upsert({
      where: { userId_roleId: { userId: sysUser.id, roleId: adminRoleId } },
      update: {},
      create: { userId: sysUser.id, roleId: adminRoleId },
    });
  }
}

async function syncSystemUserMemberships(user: Pick<User, 'id' | 'role'>): Promise<void> {
  if (user.role !== 'SYSTEM') {
    return;
  }

  const missingCompanies = await prismaRoot.company.findMany({
    where: {
      isActive: true,
      deletedAt: null,
      status: { in: ['TRIAL', 'ACTIVE'] },
      memberships: { none: { userId: user.id, status: 'ACTIVE' } },
    },
    select: { id: true },
  });

  for (const company of missingCompanies) {
    await prismaRoot.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.company_id', ${company.id}, true)`;
      let adminRole = await tx.role.findFirst({
        where: { companyId: company.id, name: 'Admin' },
        select: { id: true },
      });
      if (!adminRole) {
        const seededRoles = await seedCompanyRoles(tx, company.id);
        adminRole =
          seededRoles.find((role) => role.name === 'Admin') ?? seededRoles[0] ?? null;
      }
      if (!adminRole) {
        return;
      }

      await tx.membership.upsert({
        where: { userId_companyId: { userId: user.id, companyId: company.id } },
        update: { roleId: adminRole.id, status: 'ACTIVE' },
        create: {
          userId: user.id,
          companyId: company.id,
          roleId: adminRole.id,
          isOwner: false,
          status: 'ACTIVE',
        },
      });

      await tx.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId: adminRole.id } },
        update: {},
        create: { userId: user.id, roleId: adminRole.id },
      });
    });
  }
}

async function getActiveMemberships(userId: string): Promise<MembershipWithCompanyRole[]> {
  return prisma.membership.findMany({
    where: {
      userId,
      status: 'ACTIVE',
      company: {
        isActive: true,
        deletedAt: null,
        status: { in: ['TRIAL', 'ACTIVE'] },
      },
    },
    include: MEMBERSHIP_INCLUDE,
    orderBy: [{ isOwner: 'desc' }, { createdAt: 'asc' }],
  });
}

async function getActiveMembershipsForUser(
  user: Pick<User, 'id' | 'role'>
): Promise<MembershipWithCompanyRole[]> {
  if (user.role !== 'SYSTEM') {
    return getActiveMemberships(user.id);
  }

  await syncSystemUserMemberships(user);
  return prismaRoot.membership.findMany({
    where: {
      userId: user.id,
      status: 'ACTIVE',
      company: {
        isActive: true,
        deletedAt: null,
        status: { in: ['TRIAL', 'ACTIVE'] },
      },
    },
    include: MEMBERSHIP_INCLUDE,
    orderBy: [{ isOwner: 'desc' }, { createdAt: 'asc' }],
  });
}

async function findMembershipForUser(
  userId: string,
  membershipId: string
): Promise<MembershipWithCompanyRole> {
  const membership = await prisma.membership.findFirst({
    where: {
      id: membershipId,
      userId,
      status: 'ACTIVE',
      company: {
        isActive: true,
        deletedAt: null,
        status: { in: ['TRIAL', 'ACTIVE'] },
      },
    },
    include: MEMBERSHIP_INCLUDE,
  });
  if (!membership) {
    throw new ApiError(
      StatusCodes.UNAUTHORIZED,
      'El acceso a este espacio de trabajo no está disponible',
      'MEMBERSHIP_UNAVAILABLE'
    );
  }
  return membership;
}

async function ensureLegacyMembership(user: User): Promise<MembershipWithCompanyRole> {
  const existing = await prisma.membership.findUnique({
    where: { userId_companyId: { userId: user.id, companyId: user.companyId } },
    include: MEMBERSHIP_INCLUDE,
  });
  if (existing) {
    if (existing.status !== 'ACTIVE') {
      return prisma.membership.update({
        where: { id: existing.id },
        data: { status: 'ACTIVE', joinedAt: existing.joinedAt ?? new Date() },
        include: MEMBERSHIP_INCLUDE,
      });
    }
    return existing;
  }

  return prisma.$transaction(async (tx) => {
    await seedCompanyRoles(tx, user.companyId);
    const roleName = RBAC_ROLE_BY_COMPANY_ROLE[user.role];
    let role = await tx.role.findUnique({
      where: { companyId_name: { companyId: user.companyId, name: roleName } },
    });
    if (!role) {
      role = await tx.role.findFirst({
        where: { companyId: user.companyId },
        orderBy: { createdAt: 'asc' },
      });
    }
    if (!role) {
      throw new ApiError(
        StatusCodes.INTERNAL_SERVER_ERROR,
        'No se pudo preparar el acceso al espacio de trabajo',
        'MEMBERSHIP_ROLE_MISSING'
      );
    }

    return tx.membership.upsert({
      where: { userId_companyId: { userId: user.id, companyId: user.companyId } },
      update: { roleId: role.id, status: 'ACTIVE' },
      create: {
        userId: user.id,
        companyId: user.companyId,
        roleId: role.id,
        isOwner: user.role === 'OWNER',
        status: 'ACTIVE',
      },
      include: MEMBERSHIP_INCLUDE,
    });
  });
}

async function resolveActiveMembership(
  user: User,
  preferredCompanyId?: string | null
): Promise<MembershipWithCompanyRole> {
  const memberships = await getActiveMembershipsForUser(user);
  if (memberships.length > 0) {
    if (preferredCompanyId) {
      const preferred = memberships.find(
        (membership) => membership.companyId === preferredCompanyId
      );
      if (preferred) {
        return preferred;
      }
    }
    const fallback = memberships[0];
    if (fallback) {
      return fallback;
    }
  }

  const legacyCompany = await prisma.company.findUnique({
    where: { id: user.companyId },
    select: { isActive: true, deletedAt: true, status: true },
  });
  if (
    !legacyCompany?.isActive ||
    legacyCompany.deletedAt ||
    (legacyCompany.status !== 'TRIAL' && legacyCompany.status !== 'ACTIVE')
  ) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Empresa no disponible', 'COMPANY_NOT_FOUND');
  }

  return ensureLegacyMembership(user);
}

interface BuildAuthResultOptions {
  memberships?: MembershipWithCompanyRole[];
}

async function issueTokens(
  user: User,
  membership: MembershipWithCompanyRole,
  meta: AuthSessionMeta,
  branchId: string | null
): Promise<{ tokens: AuthTokens; refreshToken: string }> {
  const accessToken = signAccessToken({
    id: user.id,
    companyId: membership.companyId,
    branchId,
    role: deriveCompanyRole(user, membership),
    customRoleKey:
      membership.companyId === user.companyId ? (user.customRoleKey ?? null) : null,
    isSuperAdmin: user.isSuperAdmin,
    membershipId: membership.id,
    isOwner: membership.isOwner,
  });
  const refreshToken = signRefreshToken(user.id);
  await prisma.session.create({
    data: {
      userId: user.id,
      companyId: membership.companyId,
      membershipId: membership.id,
      refreshToken: hashToken(refreshToken),
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
      expiresAt: getRefreshTokenExpiry(refreshToken),
    },
  });
  return { tokens: { accessToken, expiresIn: env.JWT_ACCESS_EXPIRES }, refreshToken };
}

async function resolveEffectivePermissionCodes(
  user: Pick<User, 'role' | 'companyId' | 'customRoleKey'>,
  membership: MembershipWithCompanyRole
): Promise<string[]> {
  if (user.role === 'SYSTEM') {
    return ['*'];
  }

  const effectiveRole = deriveCompanyRole(user, membership);
  if (
    effectiveRole === 'MEMBER' &&
    membership.companyId === user.companyId &&
    user.customRoleKey
  ) {
    const customRole = await getCompanyCustomRoleByKey(
      membership.companyId,
      user.customRoleKey
    );
    if (customRole && customRole.isActive) {
      return expandRolePermissionsToCodes(customRole.permissions);
    }
    return [];
  }

  return Array.from(await getMembershipPermissionCodes(membership.id));
}

async function buildAuthResult(
  user: User,
  membership: MembershipWithCompanyRole,
  meta: AuthSessionMeta,
  options?: BuildAuthResultOptions
): Promise<AuthServiceResult> {
  const [permissions, memberships, branchId] = await Promise.all([
    resolveEffectivePermissionCodes(user, membership),
    options?.memberships ? Promise.resolve(options.memberships) : getActiveMembershipsForUser(user),
    resolveUserBranchId(user.id, membership.companyId),
  ]);
  const { tokens, refreshToken } = await issueTokens(
    user,
    membership,
    meta,
    branchId
  );
  return {
    response: {
      user: toSafeUser(user, membership, branchId),
      company: toCompanySummary(membership.company),
      permissions,
      memberships: memberships.map((item) => toWorkspaceSummary(item, user.role)),
      activeMembershipId: membership.id,
      tokens,
    },
    refreshToken,
  };
}

export async function register(
  input: RegisterInput,
  meta: AuthSessionMeta
): Promise<AuthServiceResult> {
  const email = input.email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      'El email ya está registrado',
      'AUTH_USER_EXISTS'
    );
  }

  const created = await prismaRoot.$transaction(async (tx) => {
    const company = await createWorkspaceCompany(tx, {
      name: input.companyName,
      slugBase: input.companySlug,
    });
    await tx.$executeRaw`SELECT set_config('app.company_id', ${company.id}, true)`;
    const username = await resolveUniqueUsername(tx, email);
    const user = await tx.user.create({
      data: {
        companyId: company.id,
        email,
        username,
        passwordHash: await hashPassword(input.password),
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        role: 'OWNER',
        isSuperAdmin: false,
      },
    });
    const membership = await createOwnerMembership(tx, company.id, user.id);
    await attachSystemUsersToCompany(tx, company.id, membership.roleId);
    return { user, membership };
  });

  const result = await buildAuthResult(created.user, created.membership, meta);
  await writeAudit({
    companyId: created.membership.companyId,
    userId: created.user.id,
    action: 'auth.register',
    entity: 'Company',
    entityId: created.membership.companyId,
    newValues: {
      companyName: input.companyName,
      role: 'OWNER',
      membershipId: created.membership.id,
    },
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });
  return result;
}

export async function login(input: LoginInput, meta: AuthSessionMeta): Promise<AuthServiceResult> {
  const identifier = input.identifier.trim();
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ email: identifier.toLowerCase() }, { username: identifier }],
      deletedAt: null,
    },
  });
  if (!user || !user.isActive) {
    await comparePassword(input.password, await getDummyPasswordHash());
    throw INVALID_CREDENTIALS_ERROR;
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    await comparePassword(input.password, await getDummyPasswordHash());
    throw INVALID_CREDENTIALS_ERROR;
  }

  const isValid = await comparePassword(input.password, user.passwordHash);
  if (!isValid) {
    const baseAttempts =
      user.lockedUntil && user.lockedUntil <= new Date() ? 0 : user.failedAttempts;
    const failedAttempts = baseAttempts + 1;
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedAttempts,
        lockedUntil:
          failedAttempts >= MAX_FAILED_ATTEMPTS ? new Date(Date.now() + LOCK_DURATION_MS) : null,
      },
    });
    throw INVALID_CREDENTIALS_ERROR;
  }

  const refreshedUser = await prisma.user.update({
    where: { id: user.id },
    data: { failedAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
  });
  const membership = await resolveActiveMembership(refreshedUser, refreshedUser.companyId);
  return buildAuthResult(refreshedUser, membership, meta);
}

export async function refresh(
  input: RefreshInput | undefined,
  meta: AuthSessionMeta,
  rawToken?: string | null
): Promise<AuthServiceResult> {
  const token = rawToken ?? input?.refreshToken;
  if (!token) {
    throw new ApiError(
      StatusCodes.UNAUTHORIZED,
      'Refresh token requerido',
      'AUTH_REFRESH_MISSING'
    );
  }

  let userId: string;
  try {
    userId = verifyRefreshToken(token);
  } catch {
    throw new ApiError(
      StatusCodes.UNAUTHORIZED,
      'Refresh token inválido o expirado',
      'AUTH_REFRESH_INVALID'
    );
  }

  const session = await prisma.session.findUnique({
    where: { refreshToken: hashToken(token) },
  });
  if (!session || session.revokedAt || session.expiresAt < new Date()) {
    throw new ApiError(
      StatusCodes.UNAUTHORIZED,
      'Sesión expirada o revocada',
      'AUTH_SESSION_INVALID'
    );
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.isActive || user.deletedAt) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no disponible', 'AUTH_USER_UNAVAILABLE');
  }

  const membership = session.membershipId
    ? await findMembershipForUser(user.id, session.membershipId)
    : await resolveActiveMembership(user, session.companyId ?? user.companyId);

  const { count } = await prisma.session.updateMany({
    where: { id: session.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (count !== 1) {
    throw new ApiError(
      StatusCodes.UNAUTHORIZED,
      'Sesión expirada o revocada',
      'AUTH_SESSION_INVALID'
    );
  }
  return buildAuthResult(user, membership, meta);
}

export async function switchCompany(
  authUser: AuthUser,
  companyId: string,
  rawRefreshToken: string | null,
  meta: AuthSessionMeta
): Promise<AuthServiceResult> {
  const user = await prisma.user.findUnique({ where: { id: authUser.id } });
  if (!user || !user.isActive || user.deletedAt) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no disponible', 'AUTH_USER_UNAVAILABLE');
  }

  let membership = await prisma.membership.findFirst({
    where: {
      userId: user.id,
      companyId,
      status: 'ACTIVE',
      company: {
        isActive: true,
        deletedAt: null,
        status: { in: ['TRIAL', 'ACTIVE'] },
      },
    },
    include: MEMBERSHIP_INCLUDE,
  });
  if (!membership && user.role === 'SYSTEM') {
    const targetCompany = await prismaRoot.company.findFirst({
      where: {
        id: companyId,
        isActive: true,
        deletedAt: null,
        status: { in: ['TRIAL', 'ACTIVE'] },
      },
      select: { id: true },
    });
    if (targetCompany) {
      membership = await prismaRoot.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.company_id', ${targetCompany.id}, true)`;
        const roles = await seedCompanyRoles(tx, targetCompany.id);
        const adminRole = roles.find((item) => item.name === 'Admin') ?? roles[0];
        if (!adminRole) {
          throw new ApiError(
            StatusCodes.INTERNAL_SERVER_ERROR,
            'No se pudieron inicializar los roles de la empresa',
            'COMPANY_ROLES_MISSING'
          );
        }
        return tx.membership.upsert({
          where: { userId_companyId: { userId: user.id, companyId: targetCompany.id } },
          update: { roleId: adminRole.id, status: 'ACTIVE' },
          create: {
            userId: user.id,
            companyId: targetCompany.id,
            roleId: adminRole.id,
            isOwner: false,
            status: 'ACTIVE',
          },
          include: MEMBERSHIP_INCLUDE,
        });
      });
    }
  }
  if (!membership) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      'No tienes acceso a este espacio de trabajo',
      'WORKSPACE_FORBIDDEN'
    );
  }

  if (rawRefreshToken) {
    await prisma.session.updateMany({
      where: { refreshToken: hashToken(rawRefreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  return buildAuthResult(user, membership, meta);
}

export async function logout(rawRefreshToken: string | null): Promise<void> {
  if (!rawRefreshToken) {
    return;
  }
  await prisma.session.updateMany({
    where: { refreshToken: hashToken(rawRefreshToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function getMe(authUser: AuthUser): Promise<MeResponse> {
  const user = await prisma.user.findUnique({ where: { id: authUser.id } });
  if (!user || user.deletedAt || !user.isActive) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Usuario no encontrado', 'USER_NOT_FOUND');
  }

  const membership = authUser.membershipId
    ? await findMembershipForUser(user.id, authUser.membershipId)
    : await resolveActiveMembership(user, authUser.companyId);

  const [permissions, memberships, branchId] = await Promise.all([
    resolveEffectivePermissionCodes(user, membership),
    getActiveMembershipsForUser(user),
    resolveUserBranchId(user.id, membership.companyId),
  ]);
  return {
    user: toSafeUser(user, membership, branchId),
    company: toCompanySummary(membership.company),
    permissions,
    role: deriveCompanyRole(user, membership),
    memberships: memberships.map((item) => toWorkspaceSummary(item, user.role)),
    activeMembershipId: membership.id,
  };
}

export function invalidateMembershipPermissionCache(membershipId: string): void {
  permissionCache.delete(`membership:${membershipId}`);
}

export async function resolveLiveCustomRoleKey(
  userId: string,
  companyId: string
): Promise<string | null | undefined> {
  try {
    const user = await prisma.user.findFirst({
      where: { id: userId, companyId, deletedAt: null },
      select: { customRoleKey: true },
    });
    return user?.customRoleKey ?? null;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === 'P2021' || error.code === 'P2022')
    ) {
      return undefined;
    }
    throw error;
  }
}

export async function getMembershipPermissionCodes(membershipId: string): Promise<Set<string>> {
  const cacheKey = `membership:${membershipId}`;
  const cached = permissionCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.codes;
  }

  const membership = await prisma.membership.findUnique({
    where: { id: membershipId },
    select: {
      status: true,
      role: {
        select: {
          permissions: {
            select: { permission: { select: { code: true } } },
          },
        },
      },
    },
  });

  const codes = new Set(
    membership?.status === 'ACTIVE'
      ? membership.role.permissions.map((rp) => rp.permission.code)
      : []
  );
  permissionCache.set(cacheKey, {
    codes,
    expiresAt: Date.now() + PERMISSION_CACHE_TTL_MS,
  });
  return codes;
}

export async function getLegacyCompanyPermissionCodes(
  userId: string,
  companyId: string
): Promise<Set<string>> {
  const cacheKey = `legacy:${userId}:${companyId}`;
  const cached = permissionCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.codes;
  }

  const links = await prisma.userRole.findMany({
    where: { userId, role: { companyId } },
    select: {
      role: {
        select: {
          permissions: {
            select: { permission: { select: { code: true } } },
          },
        },
      },
    },
  });
  const codes = new Set(
    links.flatMap((link) => link.role.permissions.map((rp) => rp.permission.code))
  );
  permissionCache.set(cacheKey, {
    codes,
    expiresAt: Date.now() + PERMISSION_CACHE_TTL_MS,
  });
  return codes;
}