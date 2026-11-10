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
} from './auth-types';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const PERMISSION_CACHE_TTL_MS = 30 * 1000;
const INVITATION_TTL_MS = 48 * 60 * 60 * 1000;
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

function toSafeUser(user: User): SafeUser {
  return {
    id: user.id,
    companyId: user.companyId,
    branchId: user.branchId,
    email: user.email,
    username: user.username,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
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

async function issueTokens(
  user: User,
  meta: AuthSessionMeta
): Promise<{ tokens: AuthTokens; refreshToken: string }> {
  const accessToken = signAccessToken({
    id: user.id,
    companyId: user.companyId,
    branchId: user.branchId ?? null,
    role: user.role,
    isSuperAdmin: user.isSuperAdmin,
  });
  const refreshToken = signRefreshToken(user.id);
  await prisma.session.create({
    data: {
      userId: user.id,
      refreshToken: hashToken(refreshToken),
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
      expiresAt: getRefreshTokenExpiry(refreshToken),
    },
  });
  return { tokens: { accessToken, expiresIn: env.JWT_ACCESS_EXPIRES }, refreshToken };
}

async function buildAuthResult(user: User, meta: AuthSessionMeta): Promise<AuthServiceResult> {
  const company = await prisma.company.findUnique({ where: { id: user.companyId } });
  if (!company) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Empresa no disponible', 'COMPANY_NOT_FOUND');
  }
  const permissions = Array.from(await getUserPermissionCodes(user.id));
  const { tokens, refreshToken } = await issueTokens(user, meta);
  return {
    response: {
      user: toSafeUser(user),
      company: toCompanySummary(company),
      permissions,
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

  const user = await prisma.$transaction(async (tx) => {
    const slug = await resolveUniqueCompanySlug(tx, input.companySlug ?? input.companyName);
    const company = await tx.company.create({
      data: { name: input.companyName.trim(), slug },
    });
    const username = await resolveUniqueUsername(tx, email);
    const created = await tx.user.create({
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
    await seedCompanyRoles(tx, company.id);
    await assignRbacRole(tx, company.id, created.id, 'OWNER');
    return created;
  });

  const result = await buildAuthResult(user, meta);
  await writeAudit({
    companyId: user.companyId,
    userId: user.id,
    action: 'auth.register',
    entity: 'Company',
    entityId: user.companyId,
    newValues: { companyName: input.companyName, role: user.role },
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
    include: { company: { select: { isActive: true, deletedAt: true } } },
  });
  if (!user || !user.isActive || !user.company.isActive || user.company.deletedAt) {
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
  return buildAuthResult(refreshedUser, meta);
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

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { company: { select: { isActive: true, deletedAt: true } } },
  });
  if (!user || !user.isActive || !user.company.isActive || user.company.deletedAt) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no disponible', 'AUTH_USER_UNAVAILABLE');
  }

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
  return buildAuthResult(user, meta);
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

export async function getMe(userId: string): Promise<MeResponse> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      company: true,
    },
  });
  if (!user || user.deletedAt || !user.company.isActive || user.company.deletedAt) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Usuario no encontrado', 'USER_NOT_FOUND');
  }
  const permissions = Array.from(await getUserPermissionCodes(user.id));
  return {
    user: toSafeUser(user),
    company: toCompanySummary(user.company),
    permissions,
    role: user.role,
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
      'Ya existe una cuenta con este email. Inicia sesión.',
      'AUTH_USER_EXISTS'
    );
  }

  const user = await prisma.$transaction(async (tx) => {
    const username = await resolveUniqueUsername(tx, invitation.email);
    const created = await tx.user.create({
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
    await tx.invitation.delete({ where: { id: invitation.id } });
    await assignRbacRole(tx, invitation.companyId, created.id, invitation.role);
    return created;
  });

  const result = await buildAuthResult(user, meta);
  await writeAudit({
    companyId: user.companyId,
    userId: user.id,
    action: 'auth.invitation.accept',
    entity: 'User',
    entityId: user.id,
    newValues: { role: user.role },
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

export async function getUserPermissionCodes(userId: string): Promise<Set<string>> {
  const cached = permissionCache.get(userId);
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
  permissionCache.set(userId, { codes, expiresAt: Date.now() + PERMISSION_CACHE_TTL_MS });
  return codes;
}

export function clearPermissionCache(userId: string): void {
  permissionCache.delete(userId);
}
