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

export type InvoiceListQuery = z.infer<typeof invoiceListQuerySchema>;
export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type UpdateInvoiceInput = z.infer<typeof updateInvoiceSchema>;
