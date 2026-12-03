import type { Prisma } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { ApiError } from '../../utils/api-error';

type DbClient = Prisma.TransactionClient;

type LimitKey = 'maxUsers' | 'maxWarehouses' | 'maxMonthlyOrders';

function readLimit(limits: Prisma.JsonValue | null | undefined, key: LimitKey): number | null {
  if (!limits || typeof limits !== 'object' || Array.isArray(limits)) {
    return null;
  }
  const value = (limits as Record<string, unknown>)[key];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return Math.floor(value);
}

async function getPlanLimit(
  client: DbClient,
  companyId: string,
  key: LimitKey
): Promise<number | null> {
  const company = await client.company.findUnique({
    where: { id: companyId },
    select: { plan: { select: { limits: true } } },
  });
  return readLimit(company?.plan?.limits, key);
}

export async function lockCompanyPlanLimits(
  client: DbClient,
  companyId: string
): Promise<void> {
  await client.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${companyId}))`;
}

export async function assertCanInviteUser(
  client: DbClient,
  companyId: string,
  email: string
): Promise<void> {
  await lockCompanyPlanLimits(client, companyId);
  const limit = await getPlanLimit(client, companyId, 'maxUsers');
  if (limit === null) {
    return;
  }

  const [activeMembers, pendingInvitations] = await Promise.all([
    client.membership.count({ where: { companyId, status: 'ACTIVE' } }),
    client.invitation.count({
      where: {
        companyId,
        email: { not: email },
        expiresAt: { gt: new Date() },
      },
    }),
  ]);

  const projectedUsers = activeMembers + pendingInvitations + 1;
  if (projectedUsers > limit) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      `El plan permite hasta ${limit} usuarios activos. Actualiza el plan para invitar a más personas.`,
      'PLAN_LIMIT_USERS',
      { limit, activeMembers, pendingInvitations, projectedUsers }
    );
  }
}

export async function assertCanActivateMembership(
  client: DbClient,
  companyId: string,
  alreadyActive: boolean
): Promise<void> {
  if (alreadyActive) {
    return;
  }
  await lockCompanyPlanLimits(client, companyId);
  const limit = await getPlanLimit(client, companyId, 'maxUsers');
  if (limit === null) {
    return;
  }

  const activeMembers = await client.membership.count({
    where: { companyId, status: 'ACTIVE' },
  });
  if (activeMembers + 1 > limit) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      `El plan permite hasta ${limit} usuarios activos. Contacta al administrador del espacio para ampliar el plan.`,
      'PLAN_LIMIT_USERS',
      { limit, activeMembers }
    );
  }
}

export async function assertMonthlyOrderLimit(
  client: DbClient,
  companyId: string
): Promise<void> {
  await lockCompanyPlanLimits(client, companyId);
  const limit = await getPlanLimit(client, companyId, 'maxMonthlyOrders');
  if (limit === null) {
    return;
  }

  const now = new Date();
  const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const periodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const monthlyOrders = await client.order.count({
    where: {
      companyId,
      deletedAt: null,
      createdAt: { gte: periodStart, lt: periodEnd },
    },
  });

  if (monthlyOrders >= limit) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      `El plan permite hasta ${limit} pedidos por mes. Actualiza el plan para registrar más pedidos.`,
      'PLAN_LIMIT_ORDERS',
      { limit, monthlyOrders, periodStart, periodEnd }
    );
  }
}
