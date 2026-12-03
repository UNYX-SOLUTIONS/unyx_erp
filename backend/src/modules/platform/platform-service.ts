import { Prisma } from '@prisma/client';
import type { CompanyStatus, PlatformAdmin, PlatformAdminLevel } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/api-error';
import { buildPaginationMeta, getPagination } from '../../utils/pagination';
import type { AuthServiceResult, AuthSessionMeta } from '../auth/auth-types';
import { createImpersonationSession } from '../auth/auth-service';
import { ensureCompanySubscription } from '../billing/billing-subscription-service';
import { writePlatformAudit } from './platform-audit';
import type {
  CreatePlanInput,
  ListAuditQuery,
  ListCompaniesQuery,
  UpdateCompanyInput,
  UpdatePlanInput,
} from './platform-schema';

const STATUS_CHANGERS: PlatformAdminLevel[] = ['OWNER', 'ADMIN'];
const PLAN_CHANGERS: PlatformAdminLevel[] = ['OWNER', 'ADMIN', 'BILLING'];
const USABLE_STATUSES: CompanyStatus[] = ['TRIAL', 'ACTIVE'];

function mapPlan(plan: {
  id: string;
  code: string;
  name: string;
  description: string | null;
  priceMonthly: Prisma.Decimal;
  currency: string;
  limits: Prisma.JsonValue | null;
  isActive: boolean;
  _count?: { companies: number };
}) {
  return {
    id: plan.id,
    code: plan.code,
    name: plan.name,
    description: plan.description,
    priceMonthly: Number(plan.priceMonthly),
    currency: plan.currency,
    limits: plan.limits,
    isActive: plan.isActive,
    companiesCount: plan._count?.companies ?? 0,
  };
}

function mapCompany(company: {
  id: string;
  name: string;
  slug: string;
  email: string | null;
  status: CompanyStatus;
  trialEndsAt: Date | null;
  createdAt: Date;
  plan: {
    id: string;
    code: string;
    name: string;
    priceMonthly: Prisma.Decimal;
    currency: string;
  } | null;
  _count: { memberships: number };
}) {
  return {
    id: company.id,
    name: company.name,
    slug: company.slug,
    email: company.email,
    status: company.status,
    trialEndsAt: company.trialEndsAt,
    createdAt: company.createdAt,
    plan: company.plan
      ? {
          id: company.plan.id,
          code: company.plan.code,
          name: company.plan.name,
          priceMonthly: Number(company.plan.priceMonthly),
          currency: company.plan.currency,
        }
      : null,
    activeMembers: company._count.memberships,
  };
}

async function withAuditActors<
  T extends { platformAdminId: string },
>(logs: T[]): Promise<Array<T & { actor: PlatformActorSummary | null }>> {
  const adminIds = Array.from(new Set(logs.map((log) => log.platformAdminId)));
  const admins = adminIds.length
    ? await prisma.platformAdmin.findMany({
        where: { id: { in: adminIds } },
        select: {
          id: true,
          level: true,
          user: { select: { firstName: true, lastName: true, email: true } },
        },
      })
    : [];
  const adminsById = new Map(admins.map((admin) => [admin.id, admin]));
  return logs.map((log) => {
    const admin = adminsById.get(log.platformAdminId);
    return {
      ...log,
      actor: admin
        ? {
            id: admin.id,
            level: admin.level,
            firstName: admin.user.firstName,
            lastName: admin.user.lastName,
            email: admin.user.email,
          }
        : null,
    };
  });
}

interface PlatformActorSummary {
  id: string;
  level: PlatformAdminLevel;
  firstName: string;
  lastName: string;
  email: string;
}

export async function listCompanies(query: ListCompaniesQuery) {
  const pagination = getPagination(query);
  const where: Prisma.CompanyWhereInput = { deletedAt: null };
  if (query.status) {
    where.status = query.status;
  }
  if (query.planId) {
    where.planId = query.planId;
  }
  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { slug: { contains: query.search, mode: 'insensitive' } },
      { email: { contains: query.search, mode: 'insensitive' } },
      { taxId: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const [total, companies] = await prisma.$transaction([
    prisma.company.count({ where }),
    prisma.company.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: pagination.skip,
      take: pagination.take,
      select: {
        id: true,
        name: true,
        slug: true,
        email: true,
        status: true,
        trialEndsAt: true,
        createdAt: true,
        plan: {
          select: {
            id: true,
            code: true,
            name: true,
            priceMonthly: true,
            currency: true,
          },
        },
        _count: {
          select: {
            memberships: { where: { status: 'ACTIVE' } },
          },
        },
      },
    }),
  ]);

  return {
    items: companies.map(mapCompany),
    meta: buildPaginationMeta(total, pagination),
  };
}

export async function getCompany(companyId: string) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    include: {
      plan: true,
      memberships: {
        where: { status: { in: ['ACTIVE', 'INVITED', 'SUSPENDED'] } },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              isActive: true,
              lastLoginAt: true,
            },
          },
          role: { select: { id: true, name: true } },
        },
        orderBy: [{ isOwner: 'desc' }, { createdAt: 'asc' }],
      },
      _count: {
        select: { invitations: true },
      },
    },
  });
  if (!company || company.deletedAt) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Empresa no encontrada', 'COMPANY_NOT_FOUND');
  }

  const auditLogs = await prisma.platformAuditLog.findMany({
    where: { targetCompanyId: companyId },
    orderBy: { createdAt: 'desc' },
    take: 15,
  });

  return {
    ...mapCompany({
      ...company,
      _count: { memberships: company.memberships.filter((m) => m.status === 'ACTIVE').length },
    }),
    plan: company.plan ? mapPlan(company.plan) : null,
    memberships: company.memberships.map((membership) => ({
      id: membership.id,
      userId: membership.userId,
      status: membership.status,
      isOwner: membership.isOwner,
      roleId: membership.roleId,
      roleName: membership.role.name,
      joinedAt: membership.joinedAt,
      user: membership.user,
    })),
    invitationCount: company._count.invitations,
    auditLogs: await withAuditActors(auditLogs),
  };
}

export async function updateCompany(
  platformAdmin: PlatformAdmin,
  companyId: string,
  input: UpdateCompanyInput,
  meta: AuthSessionMeta
) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, name: true, status: true, planId: true, trialEndsAt: true },
  });
  if (!company) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Empresa no encontrada', 'COMPANY_NOT_FOUND');
  }
  if (input.status !== undefined && !STATUS_CHANGERS.includes(platformAdmin.level)) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      'Tu rol de plataforma no permite cambiar el estado de una empresa',
      'PLATFORM_LEVEL_FORBIDDEN'
    );
  }
  if (
    (input.planId !== undefined || input.trialEndsAt !== undefined) &&
    !PLAN_CHANGERS.includes(platformAdmin.level)
  ) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      'Tu rol de plataforma no permite cambiar el plan de una empresa',
      'PLATFORM_LEVEL_FORBIDDEN'
    );
  }

  const data: Prisma.CompanyUpdateInput = {};
  if (input.status !== undefined) {
    data.status = input.status;
  }
  if (input.trialEndsAt !== undefined) {
    data.trialEndsAt = input.trialEndsAt;
  }
  if (input.planId !== undefined) {
    if (input.planId === null) {
      data.plan = { disconnect: true };
    } else {
      const plan = await prisma.plan.findUnique({ where: { id: input.planId } });
      if (!plan) {
        throw new ApiError(StatusCodes.BAD_REQUEST, 'Plan no encontrado', 'PLAN_NOT_FOUND');
      }
      data.plan = { connect: { id: plan.id } };
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.company.update({
      where: { id: companyId },
      data,
      include: { plan: true },
    });
    if (input.status === 'SUSPENDED' || input.status === 'CANCELLED') {
      await tx.session.updateMany({
        where: { companyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    if (input.status !== undefined) {
      const subscription = await ensureCompanySubscription(tx, companyId);
      if (subscription) {
        const subscriptionStatus =
          input.status === 'TRIAL'
            ? 'TRIALING'
            : input.status === 'SUSPENDED'
              ? 'PAUSED'
              : input.status === 'CANCELLED'
                ? 'CANCELED'
                : 'ACTIVE';
        await tx.companySubscription.update({
          where: { companyId },
          data: {
            status: subscriptionStatus,
            canceledAt: input.status === 'CANCELLED' ? new Date() : null,
            ...(input.status === 'CANCELLED'
              ? { cancelAtPeriodEnd: true }
              : input.status === 'ACTIVE' || input.status === 'TRIAL'
                ? { cancelAtPeriodEnd: false }
                : {}),
          },
        });
      }
    }
    return result;
  });

  await writePlatformAudit({
    platformAdmin,
    action: 'platform.company.update',
    entity: 'Company',
    entityId: companyId,
    targetCompanyId: companyId,
    metadata: {
      changes: {
        status:
          input.status !== undefined && input.status !== company.status
            ? { from: company.status, to: input.status }
            : undefined,
        planId:
          input.planId !== undefined && input.planId !== company.planId
            ? { from: company.planId, to: input.planId }
            : undefined,
        trialEndsAt:
          input.trialEndsAt !== undefined
            ? {
                from: company.trialEndsAt?.toISOString() ?? null,
                to: input.trialEndsAt?.toISOString() ?? null,
              }
            : undefined,
      },
    },
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return mapCompany({
    ...updated,
    _count: { memberships: 0 },
  });
}

export async function listPlans(includeInactive: boolean) {
  const plans = await prisma.plan.findMany({
    where: includeInactive ? undefined : { isActive: true },
    orderBy: [{ priceMonthly: 'asc' }, { name: 'asc' }],
    include: { _count: { select: { companies: true } } },
  });
  return plans.map(mapPlan);
}

export async function createPlan(
  platformAdmin: PlatformAdmin,
  input: CreatePlanInput,
  meta: AuthSessionMeta
) {
  const plan = await prisma.plan.create({
    data: {
      code: input.code,
      name: input.name,
      description: input.description ?? null,
      priceMonthly: input.priceMonthly,
      currency: input.currency,
      limits:
        input.limits === undefined
          ? undefined
          : input.limits === null
            ? Prisma.DbNull
            : (input.limits as Prisma.InputJsonValue),
      isActive: input.isActive,
    },
    include: { _count: { select: { companies: true } } },
  });

  await writePlatformAudit({
    platformAdmin,
    action: 'platform.plan.create',
    entity: 'Plan',
    entityId: plan.id,
    metadata: { code: plan.code, name: plan.name },
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return mapPlan(plan);
}

export async function updatePlan(
  platformAdmin: PlatformAdmin,
  planId: string,
  input: UpdatePlanInput,
  meta: AuthSessionMeta
) {
  const existing = await prisma.plan.findUnique({ where: { id: planId } });
  if (!existing) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Plan no encontrado', 'PLAN_NOT_FOUND');
  }

  const data: Prisma.PlanUpdateInput = {};
  if (input.code !== undefined) data.code = input.code;
  if (input.name !== undefined) data.name = input.name;
  if (input.description !== undefined) data.description = input.description;
  if (input.priceMonthly !== undefined) data.priceMonthly = input.priceMonthly;
  if (input.currency !== undefined) data.currency = input.currency;
  if (input.isActive !== undefined) data.isActive = input.isActive;
  if (input.limits !== undefined) {
    data.limits =
      input.limits === null
        ? Prisma.DbNull
        : (input.limits as Prisma.InputJsonValue);
  }

  const plan = await prisma.plan.update({
    where: { id: planId },
    data,
    include: { _count: { select: { companies: true } } },
  });

  await writePlatformAudit({
    platformAdmin,
    action: 'platform.plan.update',
    entity: 'Plan',
    entityId: planId,
    metadata: {
      before: {
        code: existing.code,
        name: existing.name,
        priceMonthly: Number(existing.priceMonthly),
        isActive: existing.isActive,
      },
      after: {
        code: plan.code,
        name: plan.name,
        priceMonthly: Number(plan.priceMonthly),
        isActive: plan.isActive,
      },
    },
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return mapPlan(plan);
}

export async function listAuditLogs(query: ListAuditQuery) {
  const pagination = getPagination(query);
  const where: Prisma.PlatformAuditLogWhereInput = {};
  if (query.companyId) {
    where.targetCompanyId = query.companyId;
  }
  if (query.action) {
    where.action = { contains: query.action, mode: 'insensitive' };
  }
  if (query.from || query.to) {
    where.createdAt = {
      ...(query.from ? { gte: query.from } : {}),
      ...(query.to ? { lte: query.to } : {}),
    };
  }

  const [total, logs] = await prisma.$transaction([
    prisma.platformAuditLog.count({ where }),
    prisma.platformAuditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: pagination.skip,
      take: pagination.take,
    }),
  ]);

  return {
    items: await withAuditActors(logs),
    meta: buildPaginationMeta(total, pagination),
  };
}

export async function startImpersonation(
  platformAdmin: PlatformAdmin,
  companyId: string,
  userId: string | undefined,
  meta: AuthSessionMeta
): Promise<AuthServiceResult> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, status: true, deletedAt: true },
  });
  if (!company || company.deletedAt) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Empresa no encontrada', 'COMPANY_NOT_FOUND');
  }
  if (!USABLE_STATUSES.includes(company.status)) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      'La empresa no está operativa',
      'COMPANY_NOT_OPERATIONAL'
    );
  }

  const target = await prisma.membership.findFirst({
    where: {
      companyId,
      status: 'ACTIVE',
      ...(userId ? { userId } : { isOwner: true }),
      user: { isActive: true, deletedAt: null },
    },
    select: {
      id: true,
      userId: true,
      role: { select: { name: true } },
      user: {
        select: { firstName: true, lastName: true, email: true },
      },
    },
    orderBy: [{ isOwner: 'desc' }, { createdAt: 'asc' }],
  });
  if (!target) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      'No hay un usuario activo para impersonar en esta empresa',
      'IMPERSONATION_TARGET_NOT_FOUND'
    );
  }

  const result = await createImpersonationSession(
    platformAdmin.userId,
    target.userId,
    companyId,
    meta
  );

  await writePlatformAudit({
    platformAdmin,
    action: 'platform.impersonation.start',
    entity: 'Company',
    entityId: companyId,
    targetCompanyId: companyId,
    metadata: {
      targetUserId: target.userId,
      membershipId: target.id,
      targetEmail: target.user.email,
      readOnly: true,
    },
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return result;
}

export async function endImpersonation(
  authUser: AuthUser,
  meta: AuthSessionMeta
): Promise<{ ended: true }> {
  if (!authUser.impersonatedById) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'No hay una sesión de impersonación activa',
      'IMPERSONATION_NOT_ACTIVE'
    );
  }

  const platformAdmin = await prisma.platformAdmin.findUnique({
    where: { userId: authUser.impersonatedById },
  });
  if (!platformAdmin?.isActive) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      'El administrador de plataforma ya no está activo',
      'PLATFORM_FORBIDDEN'
    );
  }

  const revoked = await prisma.session.updateMany({
    where: {
      userId: authUser.id,
      impersonatedById: authUser.impersonatedById,
      revokedAt: null,
    },
    data: { revokedAt: new Date() },
  });

  await writePlatformAudit({
    platformAdmin,
    action: 'platform.impersonation.end',
    entity: 'Company',
    entityId: authUser.companyId,
    targetCompanyId: authUser.companyId,
    metadata: {
      targetUserId: authUser.id,
      revokedSessions: revoked.count,
      readOnly: Boolean(authUser.impersonationReadOnly),
    },
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return { ended: true };
}
