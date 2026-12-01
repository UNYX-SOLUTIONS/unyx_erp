import crypto from 'node:crypto';
import { StatusCodes } from 'http-status-codes';
import type { Company, CompanyRole, Prisma, User } from '@prisma/client';
import { prisma } from '../../config/database';
import { env } from '../../config/env';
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
import { seedCompanyRoles } from './role-templates';
import type {
  AcceptInvitationInput,
  LoginInput,
  RefreshInput,
  RegisterInput,
} from './auth-schema';
import type {
  AuthServiceResult,
  AuthSessionMeta,
  AuthTokens,
  CompanySummary,
  InvitationPublicInfo,
  MeResponse,
  SafeUser,
  WorkspaceSummary,
} from './auth-types';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const PERMISSION_CACHE_TTL_MS = 30 * 1000;
const INVITATION_TTL_MS = 48 * 60 * 60 * 1000;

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

function deriveCompanyRole(membership: MembershipWithCompanyRole): CompanyRole {
  if (membership.isOwner) {
    return 'OWNER';
  }
  if (membership.role.name === 'Admin' || membership.role.name === 'Manager') {
    return 'ADMIN';
  }
  return 'MEMBER';
}

function toSafeUser(user: User, membership?: MembershipWithCompanyRole): SafeUser {
  return {
    id: user.id,
    companyId: membership?.companyId ?? user.companyId,
    branchId: user.branchId,
    email: user.email,
    username: user.username,
    firstName: user.firstName,
    lastName: user.lastName,
    role: membership ? deriveCompanyRole(membership) : user.role,
    avatarUrl: user.avatarUrl,
    phone: user.phone,
    isActive: user.isActive,
    isSuperAdmin: user.isSuperAdmin,
    emailVerified: user.emailVerified,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

function toCompanySummary(company: Company): CompanySummary {
  return {
    id: company.id,
    name: company.name,
    slug: company.slug,
    currency: company.currency,
    timezone: company.timezone,
  };
}

function toWorkspaceSummary(membership: MembershipWithCompanyRole): WorkspaceSummary {
  return {
    ...toCompanySummary(membership.company),
    membershipId: membership.id,
    roleId: membership.roleId,
    roleName: membership.isOwner ? 'Owner' : membership.role.name,
    isOwner: membership.isOwner,
  };
}

async function getActiveMemberships(userId: string): Promise<MembershipWithCompanyRole[]> {
  return prisma.membership.findMany({
    where: {
      userId,
      status: 'ACTIVE',
      company: { isActive: true, deletedAt: null },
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
      company: { isActive: true, deletedAt: null },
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
  const memberships = await getActiveMemberships(user.id);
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
    select: { isActive: true, deletedAt: true },
  });
  if (!legacyCompany?.isActive || legacyCompany.deletedAt) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Empresa no disponible', 'COMPANY_NOT_FOUND');
  }

  return ensureLegacyMembership(user);
}

async function issueTokens(
  user: User,
  membership: MembershipWithCompanyRole,
  meta: AuthSessionMeta
): Promise<{ tokens: AuthTokens; refreshToken: string }> {
  const accessToken = signAccessToken({
    id: user.id,
    companyId: membership.companyId,
    branchId: membership.companyId === user.companyId ? user.branchId ?? null : null,
    role: deriveCompanyRole(membership),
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

async function buildAuthResult(
  user: User,
  membership: MembershipWithCompanyRole,
  meta: AuthSessionMeta
): Promise<AuthServiceResult> {
  const permissions = Array.from(await getMembershipPermissionCodes(membership.id));
  const memberships = await getActiveMemberships(user.id);
  const { tokens, refreshToken } = await issueTokens(user, membership, meta);
  return {
    response: {
      user: toSafeUser(user, membership),
      company: toCompanySummary(membership.company),
      permissions,
      memberships: memberships.map(toWorkspaceSummary),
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

  const created = await prisma.$transaction(async (tx) => {
    const slug = await resolveUniqueCompanySlug(tx, input.companySlug ?? input.companyName);
    const company = await tx.company.create({
      data: {
        name: input.companyName.trim(),
        slug,
        status: 'TRIAL',
        trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      },
    });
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
    const roles = await seedCompanyRoles(tx, company.id);
    const ownerRole = roles.find((role) => role.name === 'Admin') ?? roles[0];
    if (!ownerRole) {
      throw new ApiError(
        StatusCodes.INTERNAL_SERVER_ERROR,
        'No se pudieron crear los roles del espacio de trabajo',
        'COMPANY_ROLES_MISSING'
      );
    }
    const membership = await tx.membership.create({
      data: {
        userId: user.id,
        companyId: company.id,
        roleId: ownerRole.id,
        isOwner: true,
        status: 'ACTIVE',
      },
      include: MEMBERSHIP_INCLUDE,
    });
    await assignRbacRole(tx, company.id, user.id, 'OWNER');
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

  const membership = await prisma.membership.findFirst({
    where: {
      userId: user.id,
      companyId,
      status: 'ACTIVE',
      company: { isActive: true, deletedAt: null },
    },
    include: MEMBERSHIP_INCLUDE,
  });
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

  const permissions = Array.from(await getMembershipPermissionCodes(membership.id));
  const memberships = await getActiveMemberships(user.id);
  return {
    user: toSafeUser(user, membership),
    company: toCompanySummary(membership.company),
    permissions,
    role: deriveCompanyRole(membership),
    memberships: memberships.map(toWorkspaceSummary),
    activeMembershipId: membership.id,
  };
}

export async function getInvitationByToken(token: string): Promise<InvitationPublicInfo> {
  const invitation = await prisma.invitation.findUnique({
    where: { token },
    include: { company: { select: { name: true, isActive: true, deletedAt: true } } },
  });
  if (!invitation || !invitation.company.isActive || invitation.company.deletedAt) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      'La invitación no existe o fue revocada',
      'AUTH_INVITATION_INVALID'
    );
  }
  if (invitation.expiresAt < new Date()) {
    await prisma.invitation.delete({ where: { id: invitation.id } }).catch(() => undefined);
    throw new ApiError(
      StatusCodes.GONE,
      'La invitación expiró. Solicita una nueva invitación.',
      'AUTH_INVITATION_EXPIRED'
    );
  }
  return {
    companyName: invitation.company.name,
    email: invitation.email,
    role: invitation.role,
    expiresAt: invitation.expiresAt,
  };
}

export async function acceptInvitation(
  input: AcceptInvitationInput,
  meta: AuthSessionMeta
): Promise<AuthServiceResult> {
  const invitation = await prisma.invitation.findUnique({
    where: { token: input.token },
    include: { company: { select: { isActive: true, deletedAt: true } } },
  });
  if (!invitation || !invitation.company.isActive || invitation.company.deletedAt) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      'La invitación no existe o fue revocada',
      'AUTH_INVITATION_INVALID'
    );
  }
  if (invitation.expiresAt < new Date()) {
    await prisma.invitation.delete({ where: { id: invitation.id } }).catch(() => undefined);
    throw new ApiError(
      StatusCodes.GONE,
      'La invitación expiró. Solicita una nueva invitación.',
      'AUTH_INVITATION_EXPIRED'
    );
  }

  const existing = await prisma.user.findUnique({ where: { email: invitation.email } });
  if (existing) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      'Ya existe una cuenta con este email. Inicia sesión para unirte al espacio.',
      'AUTH_USER_EXISTS'
    );
  }

  const created = await prisma.$transaction(async (tx) => {
    const username = await resolveUniqueUsername(tx, invitation.email);
    const user = await tx.user.create({
      data: {
        companyId: invitation.companyId,
        email: invitation.email,
        username,
        passwordHash: await hashPassword(input.password),
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        role: invitation.role,
        emailVerified: true,
      },
    });

    let role = invitation.roleId
      ? await tx.role.findFirst({
          where: { id: invitation.roleId, companyId: invitation.companyId },
        })
      : null;
    if (!role) {
      const roleName = RBAC_ROLE_BY_COMPANY_ROLE[invitation.role];
      role = await tx.role.findUnique({
        where: { companyId_name: { companyId: invitation.companyId, name: roleName } },
      });
    }
    if (!role) {
      const roles = await seedCompanyRoles(tx, invitation.companyId);
      role = roles.find((item) => item.name === RBAC_ROLE_BY_COMPANY_ROLE[invitation.role]) ?? null;
    }
    if (!role) {
      throw new ApiError(
        StatusCodes.INTERNAL_SERVER_ERROR,
        'No se pudo asignar un rol al usuario',
        'MEMBERSHIP_ROLE_MISSING'
      );
    }

    const membership = await tx.membership.create({
      data: {
        userId: user.id,
        companyId: invitation.companyId,
        roleId: role.id,
        isOwner: invitation.role === 'OWNER',
        status: 'ACTIVE',
      },
      include: MEMBERSHIP_INCLUDE,
    });
    await assignRbacRole(tx, invitation.companyId, user.id, invitation.role);
    await tx.invitation.delete({ where: { id: invitation.id } });
    return { user, membership };
  });

  const result = await buildAuthResult(created.user, created.membership, meta);
  await writeAudit({
    companyId: created.membership.companyId,
    userId: created.user.id,
    action: 'auth.invitation.accept',
    entity: 'User',
    entityId: created.user.id,
    newValues: { role: invitation.role, membershipId: created.membership.id },
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });
  return result;
}

export function createInvitationToken(): { token: string; expiresAt: Date } {
  return {
    token: crypto.randomUUID(),
    expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
  };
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

export async function getUserPermissionCodes(userId: string): Promise<Set<string>> {
  const cached = permissionCache.get(`user:${userId}`);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.codes;
  }
  const links = await prisma.userRole.findMany({
    where: { userId },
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
  permissionCache.set(`user:${userId}`, {
    codes,
    expiresAt: Date.now() + PERMISSION_CACHE_TTL_MS,
  });
  return codes;
}

export function clearPermissionCache(userId: string): void {
  permissionCache.delete(`user:${userId}`);
  for (const key of permissionCache.keys()) {
    if (key.startsWith(`legacy:${userId}:`)) {
      permissionCache.delete(key);
    }
  }
}

export function clearMembershipPermissionCache(membershipId: string): void {
  permissionCache.delete(`membership:${membershipId}`);
}
