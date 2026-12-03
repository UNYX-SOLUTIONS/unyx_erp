import dayjs from 'dayjs';
import { env } from '../../config/env';
import { prisma } from '../../config/database';
import { writeAudit } from '../../utils/audit';
import { createInvoiceRow } from './billing-service';
import { ensureCompanySubscription } from './billing-subscription-service';
import { sendDunningEmail } from './billing-email';

export interface RecurringBillingSummary {
  processed: number;
  invoicesCreated: number;
  subscriptionsCanceled: number;
  errors: Array<{ companyId: string; message: string }>;
}

export interface DunningSummary {
  processed: number;
  remindersSent: number;
  companiesSuspended: number;
  errors: Array<{ invoiceId: string; message: string }>;
}

export interface BillingRunSummary {
  recurring: RecurringBillingSummary;
  dunning: DunningSummary;
}

export async function runRecurringBilling(
  now: Date = new Date()
): Promise<RecurringBillingSummary> {
  const summary: RecurringBillingSummary = {
    processed: 0,
    invoicesCreated: 0,
    subscriptionsCanceled: 0,
    errors: [],
  };

  const dueSubscriptions = await prisma.companySubscription.findMany({
    where: {
      status: { in: ['TRIALING', 'ACTIVE'] },
      currentPeriodEnd: { lte: now },
    },
    select: { companyId: true },
    take: 500,
  });

  for (const { companyId } of dueSubscriptions) {
    summary.processed += 1;
    try {
      const result = await prisma.$transaction(async (tx) => {
        const subscription = await tx.companySubscription.findUnique({
          where: { companyId },
          include: { company: { include: { plan: true } } },
        });
        if (!subscription || subscription.currentPeriodEnd > now) {
          return { skipped: true as const };
        }

        if (subscription.cancelAtPeriodEnd) {
          await tx.companySubscription.update({
            where: { companyId },
            data: { status: 'CANCELED', canceledAt: now },
          });
          return { canceled: true as const };
        }

        const plan = subscription.company.plan;
        if (!plan) {
          throw new Error('La empresa no tiene plan asignado');
        }

        const periodStart = subscription.currentPeriodEnd;
        const periodEnd = dayjs(periodStart).add(1, 'month').toDate();
        const existingInvoice = await tx.platformInvoice.findFirst({
          where: { companyId, periodStart },
          select: { id: true },
        });
        const price = Number(plan.priceMonthly);
        const convertedTrial =
          subscription.status === 'TRIALING' && subscription.company.status === 'TRIAL';

        let invoice = null;
        if (!existingInvoice && price > 0) {
          invoice = await createInvoiceRow(tx, {
            companyId,
            planId: plan.id,
            amount: price,
            taxAmount: 0,
            currency: plan.currency,
            periodStart,
            periodEnd,
            dueAt: dayjs(periodStart).add(env.BILLING_DUE_DAYS, 'day').toDate(),
            notes: `Factura recurrente ${periodStart.toISOString().slice(0, 10)}`,
            createdByUserId: null,
          });
        }

        if (convertedTrial) {
          await tx.company.update({
            where: { id: companyId },
            data: { status: 'ACTIVE' },
          });
        }

        await tx.companySubscription.update({
          where: { companyId },
          data: {
            currentPeriodStart: periodStart,
            currentPeriodEnd: periodEnd,
            status: subscription.status === 'TRIALING' ? 'ACTIVE' : subscription.status,
            trialEndsAt: subscription.status === 'TRIALING' ? null : subscription.trialEndsAt,
          },
        });

        return {
          invoiceCreated: Boolean(invoice),
          invoiceId: invoice?.id ?? null,
          invoiceNumber: invoice?.number ?? null,
          total: invoice ? Number(invoice.total) : 0,
          periodStart,
          periodEnd,
          convertedTrial,
        };
      });

      if ('canceled' in result && result.canceled) {
        summary.subscriptionsCanceled += 1;
        await writeAudit({
          companyId,
          action: 'billing.subscription.canceled',
          entity: 'CompanySubscription',
          entityId: companyId,
          newValues: { reason: 'cancelAtPeriodEnd' },
        });
        continue;
      }
      if ('skipped' in result && result.skipped) {
        continue;
      }
      if ('invoiceCreated' in result && result.invoiceCreated && result.invoiceId) {
        summary.invoicesCreated += 1;
        await writeAudit({
          companyId,
          action: 'billing.invoice.recurring',
          entity: 'PlatformInvoice',
          entityId: result.invoiceId,
          newValues: {
            number: result.invoiceNumber,
            total: result.total,
            periodStart: result.periodStart?.toISOString(),
            periodEnd: result.periodEnd?.toISOString(),
          },
        });
      }
      if ('convertedTrial' in result && result.convertedTrial) {
        await writeAudit({
          companyId,
          action: 'billing.trial.converted',
          entity: 'Company',
          entityId: companyId,
          newValues: { status: 'ACTIVE' },
        });
      }
    } catch (error) {
      summary.errors.push({
        companyId,
        message: error instanceof Error ? error.message : 'Error de facturación recurrente',
      });
    }
  }

  return summary;
}

export async function runDunning(now: Date = new Date()): Promise<DunningSummary> {
  const summary: DunningSummary = {
    processed: 0,
    remindersSent: 0,
    companiesSuspended: 0,
    errors: [],
  };

  const reminderCutoff = dayjs(now)
    .subtract(env.BILLING_REMINDER_DAYS, 'day')
    .toDate();

  const overdueInvoices = await prisma.platformInvoice.findMany({
    where: {
      status: { in: ['OPEN', 'OVERDUE'] },
      dueAt: { lt: now },
      dunningStage: { lt: 3 },
      OR: [{ lastReminderAt: null }, { lastReminderAt: { lt: reminderCutoff } }],
    },
    include: {
      company: { select: { id: true, name: true, email: true, status: true } },
    },
    take: 500,
  });

  for (const invoice of overdueInvoices) {
    summary.processed += 1;
    try {
      if (!invoice.dueAt) {
        continue;
      }
      const stage = Math.min(invoice.dunningStage + 1, 3);
      const nextRetryAt =
        stage >= 3
          ? null
          : dayjs(now).add(env.BILLING_REMINDER_DAYS, 'day').toDate();

      await prisma.$transaction(async (tx) => {
        await tx.platformInvoice.update({
          where: { id: invoice.id },
          data: {
            status: 'OVERDUE',
            dunningStage: stage,
            lastReminderAt: now,
            nextRetryAt,
          },
        });

        const subscription = await ensureCompanySubscription(tx, invoice.companyId);
        if (subscription && subscription.status !== 'CANCELED') {
          await tx.companySubscription.update({
            where: { companyId: invoice.companyId },
            data: {
              status: subscription.status === 'PAUSED' ? 'PAUSED' : 'PAST_DUE',
              dunningStage: stage,
            },
          });
        }
      });

      if (invoice.company.email) {
        const sent = await sendDunningEmail({
          to: invoice.company.email,
          companyName: invoice.company.name,
          invoiceNumber: invoice.number,
          total: Number(invoice.total),
          currency: invoice.currency,
          dueAt: invoice.dueAt,
          stage,
        });
        if (sent) {
          summary.remindersSent += 1;
        }
      }

      await writeAudit({
        companyId: invoice.companyId,
        action: 'billing.invoice.dunning',
        entity: 'PlatformInvoice',
        entityId: invoice.id,
        newValues: {
          stage,
          dueAt: invoice.dueAt.toISOString(),
          lastReminderAt: now.toISOString(),
        },
      });

    } catch (error) {
      summary.errors.push({
        invoiceId: invoice.id,
        message: error instanceof Error ? error.message : 'Error de dunning',
      });
    }
  }

  if (env.BILLING_SUSPEND_AFTER_DAYS > 0) {
    const suspendBefore = dayjs(now)
      .subtract(env.BILLING_SUSPEND_AFTER_DAYS, 'day')
      .toDate();
    const invoicesToSuspend = await prisma.platformInvoice.findMany({
      where: {
        status: 'OVERDUE',
        dueAt: { lt: suspendBefore },
        company: { status: { notIn: ['SUSPENDED', 'CANCELLED'] } },
      },
      select: { id: true, companyId: true, dueAt: true },
      take: 500,
    });
    const suspendedCompanyIds = new Set<string>();

    for (const invoice of invoicesToSuspend) {
      if (suspendedCompanyIds.has(invoice.companyId)) {
        continue;
      }
      suspendedCompanyIds.add(invoice.companyId);
      try {
        const daysOverdue = invoice.dueAt
          ? dayjs(now).diff(invoice.dueAt, 'day')
          : 0;
        await prisma.$transaction(async (tx) => {
          await tx.company.update({
            where: { id: invoice.companyId },
            data: { status: 'SUSPENDED' },
          });
          await tx.session.updateMany({
            where: { companyId: invoice.companyId, revokedAt: null },
            data: { revokedAt: now },
          });
          await tx.companySubscription.updateMany({
            where: { companyId: invoice.companyId },
            data: { status: 'PAUSED' },
          });
        });
        summary.companiesSuspended += 1;
        await writeAudit({
          companyId: invoice.companyId,
          action: 'billing.company.suspend',
          entity: 'Company',
          entityId: invoice.companyId,
          newValues: { reason: 'invoice_overdue', invoiceId: invoice.id, daysOverdue },
        });
      } catch (error) {
        summary.errors.push({
          invoiceId: invoice.id,
          message: error instanceof Error ? error.message : 'Error al suspender empresa',
        });
      }
    }
  }

  return summary;
}

export async function runBillingCycle(now: Date = new Date()): Promise<BillingRunSummary> {
  const recurring = await runRecurringBilling(now);
  const dunning = await runDunning(now);
  return { recurring, dunning };
}
