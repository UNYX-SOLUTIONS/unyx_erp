import dayjs from 'dayjs';
import type {
  CompanySubscription,
  PlatformAdmin,
  Prisma,
  SubscriptionStatus,
} from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '../../config/database';
import { writeAudit } from '../../utils/audit';
import { ApiError } from '../../utils/api-error';
import type { AuthSessionMeta } from '../auth/auth-types';
import { writePlatformAudit } from '../platform/platform-audit';
import type { UpdateSubscriptionInput } from './billing-schema';

type DbClient = Prisma.TransactionClient;

interface PlanInfo {
  id: string;
  code: string;
  name: string;
  priceMonthly: Prisma.Decimal;
  currency: string;
}

export interface SubscriptionView {
  id: string;
  companyId: string;
  status: SubscriptionStatus;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  trialEndsAt: Date | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: Date | null;
  provider: string;
  externalCustomerId: string | null;
  externalSubscriptionId: string | null;
  dunningStage: number;
  lastPaymentAt: Date | null;
  graceUntil: Date | null;
  plan: {
    id: string;
    code: string;
    name: string;
    priceMonthly: number;
    currency: string;
  } | null;
}

function mapSubscription(
  subscription: CompanySubscription,
  plan: PlanInfo | null
): SubscriptionView {
  return {
    id: subscription.id,
    companyId: subscription.companyId,
    status: subscription.status,
    currentPeriodStart: subscription.currentPeriodStart,
    currentPeriodEnd: subscription.currentPeriodEnd,
    trialEndsAt: subscription.trialEndsAt,
    cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
    canceledAt: subscription.canceledAt,
    provider: subscription.provider,
    externalCustomerId: subscription.externalCustomerId,
    externalSubscriptionId: subscription.externalSubscriptionId,
    dunningStage: subscription.dunningStage,
    lastPaymentAt: subscription.lastPaymentAt,
    graceUntil: subscription.graceUntil,
    plan: plan
      ? {
          id: plan.id,
          code: plan.code,
          name: plan.name,
          priceMonthly: Number(plan.priceMonthly),
          currency: plan.currency,
        }
      : null,
  };
}

function statusForCompany(status: string): SubscriptionStatus {
  if (status === 'TRIAL') return 'TRIALING';
  if (status === 'SUSPENDED') return 'PAUSED';
  if (status === 'CANCELLED') return 'CANCELED';
  return 'ACTIVE';
}

export async function ensureCompanySubscription(
  client: DbClient,
  companyId: string
): Promise<CompanySubscription | null> {
  const existing = await client.companySubscription.findUnique({ where: { companyId } });
  if (existing) {
    return existing;
  }

  const company = await client.company.findUnique({
    where: { id: companyId },
    select: {
      status: true,
      trialEndsAt: true,
      plan: { select: { id: true } },
    },
  });
  if (!company?.plan) {
    return null;
  }

  const now = new Date();
  const trialEndsAt =
    company.trialEndsAt && company.trialEndsAt > now ? company.trialEndsAt : null;
  const currentPeriodEnd =
    company.status === 'TRIAL' && trialEndsAt
      ? trialEndsAt
      : dayjs(now).add(1, 'month').toDate();

  return client.companySubscription.upsert({
    where: { companyId },
    update: {},
    create: {
      companyId,
      status: statusForCompany(company.status),
      currentPeriodStart: now,
      currentPeriodEnd,
      trialEndsAt: company.trialEndsAt,
      provider: 'MANUAL',
    },
  });
}

async function getPlanInfo(companyId: string): Promise<PlanInfo | null> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: {
      plan: {
        select: {
          id: true,
          code: true,
          name: true,
          priceMonthly: true,
          currency: true,
        },
      },
    },
  });
  return company?.plan ?? null;
}

export async function getSubscriptionView(
  companyId: string
): Promise<SubscriptionView | null> {
  const subscription = await ensureCompanySubscription(prisma, companyId);
  if (!subscription) {
    return null;
  }
  const plan = await getPlanInfo(companyId);
  return mapSubscription(subscription, plan);
}

export async function updatePlatformSubscription(
  platformAdmin: PlatformAdmin,
  companyId: string,
  input: UpdateSubscriptionInput,
  meta: AuthSessionMeta
): Promise<SubscriptionView> {
  const subscription = await ensureCompanySubscription(prisma, companyId);
  if (!subscription) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      'La empresa no tiene plan asignado',
      'SUBSCRIPTION_PLAN_REQUIRED'
    );
  }

  const data: Prisma.CompanySubscriptionUpdateInput = {};
  if (input.status !== undefined) data.status = input.status;
  if (input.currentPeriodStart !== undefined) data.currentPeriodStart = input.currentPeriodStart;
  if (input.currentPeriodEnd !== undefined) data.currentPeriodEnd = input.currentPeriodEnd;
  if (input.cancelAtPeriodEnd !== undefined) {
    data.cancelAtPeriodEnd = input.cancelAtPeriodEnd;
    data.canceledAt = input.cancelAtPeriodEnd ? new Date() : null;
  }
  if (input.provider !== undefined) data.provider = input.provider;
  if (input.externalCustomerId !== undefined) {
    data.externalCustomerId = input.externalCustomerId;
  }
  if (input.externalSubscriptionId !== undefined) {
    data.externalSubscriptionId = input.externalSubscriptionId;
  }

  const updated = await prisma.companySubscription.update({
    where: { companyId },
    data,
  });

  await writePlatformAudit({
    platformAdmin,
    action: 'platform.subscription.update',
    entity: 'CompanySubscription',
    entityId: updated.id,
    targetCompanyId: companyId,
    metadata: {
      status: updated.status,
      currentPeriodStart: updated.currentPeriodStart.toISOString(),
      currentPeriodEnd: updated.currentPeriodEnd.toISOString(),
      cancelAtPeriodEnd: updated.cancelAtPeriodEnd,
    },
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  const plan = await getPlanInfo(companyId);
  return mapSubscription(updated, plan);
}

export async function setTenantCancellation(
  companyId: string,
  cancelAtPeriodEnd: boolean
): Promise<SubscriptionView> {
  const subscription = await ensureCompanySubscription(prisma, companyId);
  if (!subscription) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      'La empresa no tiene plan asignado',
      'SUBSCRIPTION_PLAN_REQUIRED'
    );
  }

  const updated = await prisma.companySubscription.update({
    where: { companyId },
    data: {
      cancelAtPeriodEnd,
      canceledAt: cancelAtPeriodEnd ? new Date() : null,
    },
  });

  await writeAudit({
    companyId,
    action: 'billing.subscription.cancel',
    entity: 'CompanySubscription',
    entityId: updated.id,
    newValues: { cancelAtPeriodEnd },
  });

  const plan = await getPlanInfo(companyId);
  return mapSubscription(updated, plan);
}

export interface RecordPaymentInput {
  companyId: string;
  invoiceId?: string | null;
  provider: string;
  externalId: string;
  amount: number;
  currency: string;
  paidAt: Date;
  rawPayload?: Prisma.InputJsonValue;
}

export async function recordSuccessfulPayment(
  client: DbClient,
  input: RecordPaymentInput
): Promise<{ duplicate: boolean; paymentId: string }> {
  const existing = await client.billingPayment.findUnique({
    where: {
      provider_externalId: { provider: input.provider, externalId: input.externalId },
    },
    select: { id: true },
  });
  if (existing) {
    return { duplicate: true, paymentId: existing.id };
  }

  const payment = await client.billingPayment.create({
    data: {
      companyId: input.companyId,
      invoiceId: input.invoiceId ?? null,
      provider: input.provider,
      externalId: input.externalId,
      status: 'SUCCEEDED',
      amount: input.amount,
      currency: input.currency,
      paidAt: input.paidAt,
      rawPayload: input.rawPayload,
    },
  });

  if (input.invoiceId) {
    await client.platformInvoice.update({
      where: { id: input.invoiceId },
      data: {
        status: 'PAID',
        paidAt: input.paidAt,
        dunningStage: 0,
        lastReminderAt: null,
        nextRetryAt: null,
      },
    });
  }

  const subscription = await ensureCompanySubscription(client, input.companyId);
  if (subscription) {
    const company = await client.company.findUnique({
      where: { id: input.companyId },
      select: { status: true },
    });
    const canReactivate =
      company?.status === 'ACTIVE' || company?.status === 'TRIAL';
    await client.companySubscription.update({
      where: { companyId: input.companyId },
      data: {
        ...(subscription.status === 'CANCELED' || !canReactivate
          ? {}
          : { status: 'ACTIVE' as const, graceUntil: null }),
        lastPaymentAt: input.paidAt,
        dunningStage: 0,
      },
    });
  }

  return { duplicate: false, paymentId: payment.id };
}

export interface RecordFailedPaymentInput {
  companyId: string;
  invoiceId?: string | null;
  provider: string;
  externalId: string;
  amount: number;
  currency: string;
  failedAt: Date;
  rawPayload?: Prisma.InputJsonValue;
}

export async function recordFailedPayment(
  client: DbClient,
  input: RecordFailedPaymentInput
): Promise<{ duplicate: boolean; paymentId: string }> {
  const existing = await client.billingPayment.findUnique({
    where: {
      provider_externalId: { provider: input.provider, externalId: input.externalId },
    },
    select: { id: true },
  });
  if (existing) {
    return { duplicate: true, paymentId: existing.id };
  }

  const payment = await client.billingPayment.create({
    data: {
      companyId: input.companyId,
      invoiceId: input.invoiceId ?? null,
      provider: input.provider,
      externalId: input.externalId,
      status: 'FAILED',
      amount: input.amount,
      currency: input.currency,
      paidAt: input.failedAt,
      rawPayload: input.rawPayload,
    },
  });

  const subscription = await ensureCompanySubscription(client, input.companyId);
  if (subscription && subscription.status !== 'CANCELED') {
    await client.companySubscription.update({
      where: { companyId: input.companyId },
      data: { status: 'PAST_DUE' },
    });
  }

  return { duplicate: false, paymentId: payment.id };
}
