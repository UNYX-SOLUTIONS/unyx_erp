import { OrderDeliveryModality, OrderStatus } from '@prisma/client';
import { z } from 'zod';

const dateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha debe tener formato YYYY-MM-DD')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, 'Fecha inválida');

const timeSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'La hora debe tener formato HH:mm');

const leadSchema = z.object({
  id: z.string().trim().min(1, 'El Lead es obligatorio').max(100),
  code: z.string().trim().min(1, 'El código del Lead es obligatorio').max(40),
  name: z.string().trim().min(1, 'El nombre del Lead es obligatorio').max(200),
  stage: z.string().trim().max(80).optional().or(z.literal('')),
});

const customerSchema = z.object({
  id: z.string().trim().min(1).max(100).optional().or(z.literal('')),
  name: z.string().trim().min(1, 'El cliente es obligatorio').max(200),
  taxId: z.string().trim().max(20).optional().or(z.literal('')),
  email: z.string().trim().toLowerCase().email('Email inválido').optional().or(z.literal('')),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  contactName: z.string().trim().max(120).optional().or(z.literal('')),
  contactPhone: z.string().trim().max(30).optional().or(z.literal('')),
});

const deliverySchema = z
  .object({
    modality: z.nativeEnum(OrderDeliveryModality).default(OrderDeliveryModality.TO_BE_ARRANGED),
    address: z.string().trim().max(300).optional().or(z.literal('')),
    city: z.string().trim().max(100).optional().or(z.literal('')),
    sector: z.string().trim().max(160).optional().or(z.literal('')),
    contactName: z.string().trim().max(120).optional().or(z.literal('')),
    contactPhone: z.string().trim().max(30).optional().or(z.literal('')),
    preferredDate: dateOnlySchema.optional().or(z.literal('')),
    preferredTimeFrom: timeSchema.optional().or(z.literal('')),
    preferredTimeTo: timeSchema.optional().or(z.literal('')),
    notes: z.string().trim().max(1000).optional().or(z.literal('')),
  })
  .superRefine((value, ctx) => {
    if (value.modality === OrderDeliveryModality.HOME_DELIVERY) {
      if (!value.address) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['address'],
          message: 'La dirección es requerida para entrega a domicilio',
        });
      }
      if (!value.city) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['city'],
          message: 'La ciudad es requerida para entrega a domicilio',
        });
      }
    }

    if (
      value.preferredTimeFrom &&
      value.preferredTimeTo &&
      value.preferredTimeTo <= value.preferredTimeFrom
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['preferredTimeTo'],
        message: 'La hora final debe ser mayor a la hora inicial',
      });
    }
  });

const orderContactSchema = z.object({
  id: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(200),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  email: z.string().trim().toLowerCase().email('Email inválido').optional().or(z.literal('')),
  company: z.string().trim().max(200).optional().or(z.literal('')),
  isMain: z.boolean().optional().default(false),
});

const orderItemSchema = z.object({
  altosaProductId: z.string().trim().max(100).optional().or(z.literal('')),
  altosaVariantId: z.string().trim().max(100).optional().or(z.literal('')),
  productSku: z.string().trim().min(1, 'El SKU del producto es obligatorio').max(80),
  variantSku: z.string().trim().min(1, 'El SKU de la variante es obligatorio').max(80),
  productName: z.string().trim().min(1, 'El nombre del producto es obligatorio').max(200),
  variantName: z.string().trim().max(120).optional().or(z.literal('')),
  productLine: z.string().trim().max(120).optional().or(z.literal('')),
  imageUrl: z.string().trim().url('URL de imagen inválida').optional().or(z.literal('')),
  quantity: z.coerce
    .number()
    .positive('La cantidad debe ser mayor a 0')
    .max(1_000_000, 'Cantidad fuera de rango'),
  unitPrice: z.coerce
    .number()
    .min(0, 'El precio no puede ser negativo')
    .max(10_000_000, 'Precio fuera de rango'),
  discountPercent: z.coerce.number().min(0).max(100).default(0),
  taxRate: z.coerce.number().min(0).max(100).default(15),
  notes: z.string().trim().max(500).optional().or(z.literal('')),
});

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function unwrapCreateOrderPayload(input: unknown): unknown {
  const candidate = Array.isArray(input) && input.length > 0 ? input[0] : input;
  if (isPlainRecord(candidate) && isPlainRecord(candidate.payload)) {
    return {
      ...(typeof candidate.companyId === 'string' ? { companyId: candidate.companyId } : {}),
      ...(typeof candidate.companySlug === 'string' ? { companySlug: candidate.companySlug } : {}),
      ...candidate.payload,
    };
  }
  return candidate;
}

const createOrderBaseSchema = z
  .object({
    companyId: z.string().trim().min(1).max(100).optional().or(z.literal('')),
    companySlug: z.string().trim().min(1).max(100).optional().or(z.literal('')),
    lead: leadSchema,
    customer: customerSchema,
    contacts: z.array(orderContactSchema).max(20).optional(),
    channel: z.string().trim().max(80).optional().or(z.literal('')),
    responsibleId: z.string().trim().min(1).max(100).optional().or(z.literal('')),
    notes: z.string().trim().max(2000).optional().or(z.literal('')),
    delivery: deliverySchema.optional(),
    items: z
      .array(orderItemSchema)
      .min(1, 'El pedido debe tener al menos un producto')
      .max(200, 'El pedido no puede tener más de 200 productos'),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    value.items.forEach((item, index) => {
      const key = (item.altosaVariantId || item.variantSku).toLowerCase();
      if (seen.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['items', index, 'variantSku'],
          message: 'La variante está duplicada en el pedido',
        });
      }
      seen.add(key);
    });
  });

export const createOrderSchema = z.preprocess(
  unwrapCreateOrderPayload,
  createOrderBaseSchema
);

export const updateOrderStatusSchema = z.object({
  status: z.nativeEnum(OrderStatus),
  comment: z.string().trim().max(1000).optional().or(z.literal('')),
  acceptPriceChanges: z.boolean().optional().default(false),
});

export const orderPaymentMethodSchema = z.enum([
  'TRANSFERENCIA',
  'DEPOSITO',
  'EFECTIVO',
  'TARJETA',
  'CHEQUE',
  '',
]);

export const orderPaymentStatusSchema = z.enum([
  'REGISTERED',
  'PENDING_VALIDATION',
  'VALIDATED',
  'REJECTED',
]);

export const orderPaymentSchema = z.object({
  id: z.string().trim().min(1).max(120),
  number: z.coerce.number().int().positive(),
  amount: z.coerce.number().min(0).max(100_000_000),
  date: z.string().trim().max(40).default(''),
  method: orderPaymentMethodSchema.default(''),
  reference: z.string().trim().max(200).default(''),
  notes: z.string().trim().max(2000).default(''),
  fileName: z.string().trim().max(300).nullable().optional().default(null),
  fileSize: z.coerce.number().min(0).nullable().optional().default(null),
  fileType: z.string().trim().max(120).nullable().optional().default(null),
  previewDataUrl: z.string().max(1000).nullable().optional(),
  status: orderPaymentStatusSchema.default('REGISTERED'),
  rejectionReason: z.string().trim().max(1000).nullable().optional().default(null),
  rejectedAt: z.string().trim().max(60).nullable().optional().default(null),
  rejectedBy: z.string().trim().max(200).nullable().optional().default(null),
  correctionReason: z.string().trim().max(1000).nullable().optional().default(null),
  createdAt: z.string().trim().max(60).optional(),
});

export const updateOrderPaymentsSchema = z.object({
  payments: z.array(orderPaymentSchema).max(100),
});

export const updateOrderItemsSchema = z
  .object({
    items: z
      .array(orderItemSchema)
      .min(1, 'El pedido debe tener al menos un producto')
      .max(200, 'El pedido no puede tener más de 200 productos'),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    value.items.forEach((item, index) => {
      const key = (item.altosaVariantId || item.variantSku).toLowerCase();
      if (seen.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['items', index, 'variantSku'],
          message: 'La variante está duplicada en el pedido',
        });
      }
      seen.add(key);
    });
  });

export const archiveOrderSchema = z.object({
  archived: z.boolean().default(true),
});

export const listOrdersQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  search: z.string().trim().min(1).max(120).optional(),
  leadId: z.string().trim().min(1).max(100).optional(),
  customerId: z.string().trim().min(1).max(100).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  archived: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true')),
  status: z
    .string()
    .trim()
    .optional()
    .transform((value) => {
      if (!value) {
        return undefined;
      }
      return value
        .split(',')
        .map((status) => status.trim())
        .filter(Boolean);
    })
    .pipe(z.array(z.nativeEnum(OrderStatus)).min(1).optional()),
});

export const orderIdParamSchema = z.object({
  id: z.string().trim().min(1).max(100),
});
