import { z } from 'zod';

export const invoiceListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createInvoiceSchema = z
  .object({
    periodStart: z.coerce.date(),
    periodEnd: z.coerce.date(),
    dueAt: z.coerce.date().nullable().optional(),
    amount: z.coerce.number().min(0).max(1_000_000).optional(),
    taxAmount: z.coerce.number().min(0).max(1_000_000).optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .refine((value) => value.periodEnd > value.periodStart, {
    message: 'El fin del periodo debe ser posterior al inicio',
    path: ['periodEnd'],
  });

export const updateInvoiceSchema = z
  .object({
    status: z.enum(['OPEN', 'PAID', 'VOID', 'OVERDUE']).optional(),
    dueAt: z.coerce.date().nullable().optional(),
    paidAt: z.coerce.date().nullable().optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Debes indicar al menos un campo',
  })
  .refine((value) => value.paidAt === undefined || value.status === 'PAID', {
    message: 'paidAt solo puede enviarse con status PAID',
    path: ['paidAt'],
  });

export const invoiceIdParamSchema = z.object({
  id: z.string().trim().min(1).max(100),
});

export const updatePlatformSubscriptionSchema = z
  .object({
    status: z.enum(['TRIALING', 'ACTIVE', 'PAST_DUE', 'PAUSED', 'CANCELED']).optional(),
    currentPeriodStart: z.coerce.date().optional(),
    currentPeriodEnd: z.coerce.date().optional(),
    cancelAtPeriodEnd: z.boolean().optional(),
    provider: z.string().trim().min(2).max(40).optional(),
    externalCustomerId: z.string().trim().max(200).nullable().optional(),
    externalSubscriptionId: z.string().trim().max(200).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Debes indicar al menos un campo',
  });

export const tenantSubscriptionUpdateSchema = z.object({
  cancelAtPeriodEnd: z.boolean(),
});

export const billingWebhookEventSchema = z
  .object({
    eventId: z.string().trim().min(1).max(200),
    type: z.enum(['payment.succeeded', 'payment.failed']),
    invoiceId: z.string().trim().min(1).max(100).optional(),
    invoiceNumber: z.string().trim().min(1).max(150).optional(),
    externalPaymentId: z.string().trim().min(1).max(200),
    amount: z.coerce.number().min(0).max(1_000_000).optional(),
    currency: z.string().trim().toUpperCase().length(3).optional(),
    paidAt: z.coerce.date().optional(),
    failureReason: z.string().trim().max(500).optional(),
  })
  .refine((value) => Boolean(value.invoiceId || value.invoiceNumber), {
    message: 'invoiceId o invoiceNumber es requerido',
  });

export const billingWebhookProviderSchema = z.object({
  provider: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9_-]+$/),
});

export type InvoiceListQuery = z.infer<typeof invoiceListQuerySchema>;
export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type UpdateInvoiceInput = z.infer<typeof updateInvoiceSchema>;
export type UpdateSubscriptionInput = z.infer<typeof updatePlatformSubscriptionSchema>;
export type TenantSubscriptionUpdateInput = z.infer<typeof tenantSubscriptionUpdateSchema>;
export type BillingWebhookEventInput = z.infer<typeof billingWebhookEventSchema>;
