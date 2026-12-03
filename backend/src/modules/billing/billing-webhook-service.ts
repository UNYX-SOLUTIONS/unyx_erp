import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { env } from '../../config/env';
import { prisma } from '../../config/database';
import { writeAudit } from '../../utils/audit';
import { ApiError } from '../../utils/api-error';
import {
  recordFailedPayment,
  recordSuccessfulPayment,
} from './billing-subscription-service';
import type { BillingWebhookEventInput } from './billing-schema';

function secureCompare(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function verifySignature(rawBody: Buffer | undefined, signature: string | undefined): void {
  if (!env.BILLING_WEBHOOK_SECRET) {
    throw new ApiError(
      StatusCodes.SERVICE_UNAVAILABLE,
      'El webhook de pagos no está configurado',
      'BILLING_WEBHOOK_NOT_CONFIGURED'
    );
  }
  if (!rawBody || !signature) {
    throw new ApiError(
      StatusCodes.UNAUTHORIZED,
      'Firma de webhook requerida',
      'BILLING_WEBHOOK_SIGNATURE_MISSING'
    );
  }
  const expected = crypto
    .createHmac('sha256', env.BILLING_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');
  if (!secureCompare(expected, signature)) {
    throw new ApiError(
      StatusCodes.UNAUTHORIZED,
      'Firma de webhook inválida',
      'BILLING_WEBHOOK_SIGNATURE_INVALID'
    );
  }
}

async function resolveInvoice(payload: BillingWebhookEventInput) {
  const invoice = await prisma.platformInvoice.findFirst({
    where: payload.invoiceId
      ? { id: payload.invoiceId }
      : { number: payload.invoiceNumber },
    select: {
      id: true,
      companyId: true,
      number: true,
      status: true,
      total: true,
      currency: true,
    },
  });
  if (!invoice) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      'Factura no encontrada para el evento de pago',
      'BILLING_INVOICE_NOT_FOUND'
    );
  }
  return invoice;
}

export async function processBillingWebhook(params: {
  provider: string;
  payload: BillingWebhookEventInput;
  rawBody: Buffer | undefined;
  signature: string | undefined;
  ipAddress?: string;
  userAgent?: string;
}): Promise<{ received: true; duplicate: boolean }> {
  verifySignature(params.rawBody, params.signature);
  const { provider, payload } = params;

  const event = await prisma.billingWebhookEvent
    .create({
      data: {
        provider,
        eventId: payload.eventId,
        type: payload.type,
        payload: payload as unknown as Prisma.InputJsonValue,
      },
    })
    .catch(async (error: unknown) => {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await prisma.billingWebhookEvent.findUnique({
          where: { provider_eventId: { provider, eventId: payload.eventId } },
        });
        if (existing?.processedAt) {
          return null;
        }
        return existing;
      }
      throw error;
    });

  if (event === null) {
    return { received: true, duplicate: true };
  }
  if (!event) {
    throw new Error('No se pudo registrar el evento de webhook');
  }

  try {
    const invoice = await resolveInvoice(payload);
    if (invoice.status === 'VOID') {
      throw new ApiError(
        StatusCodes.CONFLICT,
        'La factura está anulada',
        'BILLING_INVOICE_VOID'
      );
    }
    if (invoice.status === 'PAID' && payload.type === 'payment.failed') {
      await prisma.billingWebhookEvent.update({
        where: { id: event.id },
        data: { processedAt: new Date(), error: 'ignored_paid_invoice' },
      });
      return { received: true, duplicate: true };
    }

    const amount = payload.amount ?? Number(invoice.total);
    if (
      payload.type === 'payment.succeeded' &&
      Math.abs(amount - Number(invoice.total)) > 0.01
    ) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'El monto del pago no coincide con la factura',
        'BILLING_AMOUNT_MISMATCH',
        { expected: Number(invoice.total), received: amount }
      );
    }

    if (invoice.status === 'PAID' && payload.type === 'payment.succeeded') {
      const existingPayment = await prisma.billingPayment.findUnique({
        where: {
          provider_externalId: {
            provider,
            externalId: payload.externalPaymentId,
          },
        },
        select: { id: true },
      });
      if (!existingPayment) {
        throw new ApiError(
          StatusCodes.CONFLICT,
          'La factura ya está pagada',
          'BILLING_INVOICE_ALREADY_PAID'
        );
      }
    }

    const currency = payload.currency ?? invoice.currency;
    const paidAt = payload.paidAt ?? new Date();
    const rawPayload = payload as unknown as Prisma.InputJsonValue;

    if (payload.type === 'payment.succeeded') {
      const result = await prisma.$transaction((tx) =>
        recordSuccessfulPayment(tx, {
          companyId: invoice.companyId,
          invoiceId: invoice.id,
          provider,
          externalId: payload.externalPaymentId,
          amount,
          currency,
          paidAt,
          rawPayload,
        })
      );

      await writeAudit({
        companyId: invoice.companyId,
        action: 'billing.payment.succeeded',
        entity: 'PlatformInvoice',
        entityId: invoice.id,
        newValues: {
          provider,
          externalId: payload.externalPaymentId,
          amount,
          currency,
          duplicate: result.duplicate,
        },
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      });
    } else {
      const result = await prisma.$transaction((tx) =>
        recordFailedPayment(tx, {
          companyId: invoice.companyId,
          invoiceId: invoice.id,
          provider,
          externalId: payload.externalPaymentId,
          amount,
          currency,
          failedAt: paidAt,
          rawPayload,
        })
      );

      await writeAudit({
        companyId: invoice.companyId,
        action: 'billing.payment.failed',
        entity: 'PlatformInvoice',
        entityId: invoice.id,
        newValues: {
          provider,
          externalId: payload.externalPaymentId,
          amount,
          currency,
          reason: payload.failureReason ?? null,
          duplicate: result.duplicate,
        },
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      });
    }

    await prisma.billingWebhookEvent.update({
      where: { id: event.id },
      data: { processedAt: new Date(), error: null },
    });

    return { received: true, duplicate: false };
  } catch (error) {
    await prisma.billingWebhookEvent
      .update({
        where: { id: event.id },
        data: {
          error: error instanceof Error ? error.message.slice(0, 500) : 'Webhook error',
        },
      })
      .catch(() => undefined);
    throw error;
  }
}
