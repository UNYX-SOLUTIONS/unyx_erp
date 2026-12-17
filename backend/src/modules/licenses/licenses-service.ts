import crypto from 'node:crypto';
import type { CompanyRole, LicenseStatus, Prisma } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma, prismaRoot } from '../../config/database';
import { ApiError } from '../../utils/api-error';
import { writeAudit } from '../../utils/audit';
import type {
  CreateLicenseInput,
  ListLicensesQuery,
  UpdateLicenseInput,
} from './dto/licenses.dto';

export interface LicenseDto {
  id: string;
  companyId: string;
  company: { id: string; name: string; slug: string };
  ownerId: string;
  owner: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: CompanyRole;
  };
  licenseKey: string;
  status: LicenseStatus;
  effectiveStatus: LicenseStatus;
  isExpired: boolean;
  startsAt: string;
  expiresAt: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

const LICENSE_INCLUDE = {
  company: { select: { id: true, name: true, slug: true } },
  owner: {
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
    },
  },
} as const;

type LicenseWithRelations = Prisma.LicenseGetPayload<{
  include: typeof LICENSE_INCLUDE;
}>;

function generateLicenseKey(): string {
  const hex = crypto.randomBytes(6).toString('hex').toUpperCase();
  return `UNYX-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}

function toLicenseDto(license: LicenseWithRelations): LicenseDto {
  const isExpired = Boolean(license.expiresAt && license.expiresAt.getTime() < Date.now());
  const effectiveStatus: LicenseStatus =
    (license.status === 'ACTIVE' || license.status === 'TRIAL') && isExpired
      ? 'EXPIRED'
      : license.status;

  return {
    id: license.id,
    companyId: license.companyId,
    company: license.company,
    ownerId: license.ownerId,
    owner: license.owner,
    licenseKey: license.licenseKey,
    status: license.status,
    effectiveStatus,
    isExpired,
    startsAt: license.startsAt.toISOString(),
    expiresAt: license.expiresAt?.toISOString() ?? null,
    notes: license.notes,
    createdAt: license.createdAt.toISOString(),
    updatedAt: license.updatedAt.toISOString(),
  };
}

function assertManagePermission(actor: AuthUser, targetCompanyId: string): void {
  if (actor.role === 'SYSTEM' || actor.isSuperAdmin) {
    return;
  }
  if (actor.companyId === targetCompanyId && actor.role === 'OWNER') {
    return;
  }
  throw new ApiError(
    StatusCodes.FORBIDDEN,
    'Solo el propietario de la empresa o un superadministrador puede gestionar licencias.',
    'LICENSE_FORBIDDEN'
  );
}

async function resolveCompanyOwner(
  companyId: string,
  requestedOwnerId?: string
): Promise<string> {
  const company = await prismaRoot.company.findFirst({
    where: { id: companyId, deletedAt: null },
    select: { id: true },
  });
  if (!company) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Empresa no encontrada.', 'COMPANY_NOT_FOUND');
  }

  if (requestedOwnerId) {
    const user = await prismaRoot.user.findFirst({
      where: { id: requestedOwnerId, deletedAt: null },
      include: {
        memberships: {
          where: { companyId, status: 'ACTIVE', isOwner: true },
          select: { id: true },
        },
      },
    });
    if (!user) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Usuario no encontrado.', 'USER_NOT_FOUND');
    }
    const isOwnerOfCompany =
      user.memberships.length > 0 || (user.companyId === companyId && user.role === 'OWNER');
    if (!isOwnerOfCompany) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'La licencia debe asignarse a un propietario (OWNER) activo de la empresa.',
        'LICENSE_OWNER_REQUIRED'
      );
    }
    return user.id;
  }

  const ownerMembership = await prismaRoot.membership.findFirst({
    where: {
      companyId,
      status: 'ACTIVE',
      isOwner: true,
      user: { deletedAt: null },
    },
    orderBy: [{ joinedAt: 'asc' }],
    select: { userId: true },
  });
  if (ownerMembership) {
    return ownerMembership.userId;
  }

  const fallbackOwner = await prismaRoot.user.findFirst({
    where: { companyId, role: 'OWNER', deletedAt: null },
    orderBy: [{ createdAt: 'asc' }],
    select: { id: true },
  });
  if (!fallbackOwner) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'La licencia debe asignarse a un propietario (OWNER) activo de la empresa.',
      'LICENSE_OWNER_REQUIRED'
    );
  }
  return fallbackOwner.id;
}

async function ensureUniqueLicenseKey(
  licenseKey: string,
  excludeLicenseId?: string
): Promise<void> {
  const existing = await prismaRoot.license.findUnique({
    where: { licenseKey },
    select: { id: true },
  });
  if (existing && existing.id !== excludeLicenseId) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      'Ya existe una licencia registrada con esa clave.',
      'LICENSE_KEY_EXISTS'
    );
  }
}

export async function getCurrentLicense(companyId: string): Promise<LicenseDto | null> {
  const license = await prisma.license.findUnique({
    where: { companyId },
    include: LICENSE_INCLUDE,
  });
  return license ? toLicenseDto(license) : null;
}

export async function listLicenses(
  actor: AuthUser,
  query: ListLicensesQuery
): Promise<LicenseDto[]> {
  if (actor.role !== 'SYSTEM' && !actor.isSuperAdmin && actor.role !== 'OWNER' && actor.role !== 'ADMIN') {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      'No tienes permisos para listar las licencias.',
      'LICENSE_FORBIDDEN'
    );
  }

  const searchFilter: Prisma.LicenseWhereInput = query.search
    ? {
        OR: [
          { licenseKey: { contains: query.search, mode: 'insensitive' } },
          { company: { name: { contains: query.search, mode: 'insensitive' } } },
          { owner: { email: { contains: query.search, mode: 'insensitive' } } },
        ],
      }
    : {};

  if (actor.role === 'SYSTEM' || actor.isSuperAdmin) {
    const rows = await prismaRoot.license.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.companyId ? { companyId: query.companyId } : {}),
        ...(query.ownerId ? { ownerId: query.ownerId } : {}),
        ...searchFilter,
      },
      include: LICENSE_INCLUDE,
      orderBy: [{ createdAt: 'desc' }],
    });
    return rows.map(toLicenseDto);
  }

  const rows = await prisma.license.findMany({
    where: {
      companyId: actor.companyId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.ownerId ? { ownerId: query.ownerId } : {}),
      ...searchFilter,
    },
    include: LICENSE_INCLUDE,
    orderBy: [{ createdAt: 'desc' }],
  });
  return rows.map(toLicenseDto);
}

export async function getLicenseById(actor: AuthUser, id: string): Promise<LicenseDto> {
  const license =
    actor.role === 'SYSTEM' || actor.isSuperAdmin
      ? await prismaRoot.license.findUnique({ where: { id }, include: LICENSE_INCLUDE })
      : await prisma.license.findFirst({
          where: { id, companyId: actor.companyId },
          include: LICENSE_INCLUDE,
        });

  if (!license) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Licencia no encontrada.', 'LICENSE_NOT_FOUND');
  }
  return toLicenseDto(license);
}

export async function createLicense(
  actor: AuthUser,
  input: CreateLicenseInput
): Promise<LicenseDto> {
  const targetCompanyId = input.companyId ?? actor.companyId;
  assertManagePermission(actor, targetCompanyId);

  const existingForCompany = await prismaRoot.license.findUnique({
    where: { companyId: targetCompanyId },
    select: { id: true },
  });
  if (existingForCompany) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      'Esta empresa ya tiene una licencia asignada.',
      'COMPANY_LICENSE_EXISTS'
    );
  }

  const ownerId = await resolveCompanyOwner(targetCompanyId, input.ownerId);
  const licenseKey = input.licenseKey?.trim().toUpperCase() || generateLicenseKey();
  await ensureUniqueLicenseKey(licenseKey);

  const startsAt = input.startsAt ?? new Date();
  if (input.expiresAt && input.expiresAt <= startsAt) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'La fecha de vencimiento debe ser posterior a la fecha de inicio.',
      'LICENSE_INVALID_DATES'
    );
  }

  const created = await prismaRoot.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.company_id', ${targetCompanyId}, true)`;
    return tx.license.create({
      data: {
        companyId: targetCompanyId,
        ownerId,
        licenseKey,
        status: input.status ?? 'ACTIVE',
        startsAt,
        expiresAt: input.expiresAt ?? null,
        notes: input.notes ?? null,
      },
      include: LICENSE_INCLUDE,
    });
  });

  await writeAudit({
    companyId: targetCompanyId,
    userId: actor.id,
    action: 'license.create',
    entity: 'License',
    entityId: created.id,
    newValues: {
      ownerId: created.ownerId,
      licenseKey: created.licenseKey,
      status: created.status,
      expiresAt: created.expiresAt?.toISOString() ?? null,
    },
  });

  return toLicenseDto(created);
}

export async function updateLicense(
  actor: AuthUser,
  id: string,
  input: UpdateLicenseInput
): Promise<LicenseDto> {
  const current = await prismaRoot.license.findUnique({ where: { id } });
  if (!current) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Licencia no encontrada.', 'LICENSE_NOT_FOUND');
  }

  assertManagePermission(actor, current.companyId);

  const nextOwnerId = input.ownerId
    ? await resolveCompanyOwner(current.companyId, input.ownerId)
    : undefined;

  const nextLicenseKey = input.licenseKey?.trim().toUpperCase();
  if (nextLicenseKey && nextLicenseKey !== current.licenseKey) {
    await ensureUniqueLicenseKey(nextLicenseKey, current.id);
  }

  const effectiveStartsAt = input.startsAt ?? current.startsAt;
  const effectiveExpiresAt =
    input.expiresAt !== undefined ? input.expiresAt : current.expiresAt;
  if (effectiveExpiresAt && effectiveExpiresAt <= effectiveStartsAt) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'La fecha de vencimiento debe ser posterior a la fecha de inicio.',
      'LICENSE_INVALID_DATES'
    );
  }

  const updated = await prismaRoot.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.company_id', ${current.companyId}, true)`;
    return tx.license.update({
      where: { id: current.id },
      data: {
        ...(nextOwnerId !== undefined ? { ownerId: nextOwnerId } : {}),
        ...(nextLicenseKey !== undefined ? { licenseKey: nextLicenseKey } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.startsAt !== undefined ? { startsAt: input.startsAt } : {}),
        ...(input.expiresAt !== undefined ? { expiresAt: input.expiresAt } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
      include: LICENSE_INCLUDE,
    });
  });

  await writeAudit({
    companyId: current.companyId,
    userId: actor.id,
    action: 'license.update',
    entity: 'License',
    entityId: updated.id,
    newValues: input,
  });

  return toLicenseDto(updated);
}

export async function deleteLicense(actor: AuthUser, id: string): Promise<{ id: string }> {
  const current = await prismaRoot.license.findUnique({ where: { id } });
  if (!current) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Licencia no encontrada.', 'LICENSE_NOT_FOUND');
  }

  assertManagePermission(actor, current.companyId);

  await prismaRoot.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.company_id', ${current.companyId}, true)`;
    await tx.license.delete({ where: { id: current.id } });
  });

  await writeAudit({
    companyId: current.companyId,
    userId: actor.id,
    action: 'license.delete',
    entity: 'License',
    entityId: current.id,
  });

  return { id: current.id };
}
