import { z } from 'zod';

const companyStatusSchema = z.enum(['TRIAL', 'ACTIVE', 'SUSPENDED', 'CANCELLED']);

const planLimitsSchema = z
  .record(z.union([z.number().int().min(0), z.null()]))
  .nullable()
  .optional();

export const listCompaniesQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: companyStatusSchema.optional(),
  planId: z.string().trim().min(1).max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const companyIdParamSchema = z.object({
  id: z.string().trim().min(1).max(100),
});

export const updateCompanySchema = z
  .object({
    status: companyStatusSchema.optional(),
    planId: z.string().trim().min(1).max(100).nullable().optional(),
    trialEndsAt: z.coerce.date().nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Debes indicar al menos un campo',
  });

export const impersonateSchema = z.object({
  userId: z.string().trim().min(1).max(100).optional(),
});

export const listPlansQuerySchema = z.object({
  includeInactive: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
});

export const createPlanSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2)
    .max(40)
    .regex(/^[A-Z0-9_-]+$/, 'Solo letras mayúsculas, números, guiones y guiones bajos'),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).nullable().optional(),
  priceMonthly: z.coerce.number().min(0).max(1_000_000),
  currency: z.string().trim().toUpperCase().length(3).default('USD'),
  limits: planLimitsSchema,
  isActive: z.boolean().default(true),
});

export const updatePlanSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2)
    .max(40)
    .regex(/^[A-Z0-9_-]+$/, 'Solo letras mayúsculas, números, guiones y guiones bajos')
    .optional(),
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  priceMonthly: z.coerce.number().min(0).max(1_000_000).optional(),
  currency: z.string().trim().toUpperCase().length(3).optional(),
  limits: planLimitsSchema,
  isActive: z.boolean().optional(),
});

export const planIdParamSchema = z.object({
  id: z.string().trim().min(1).max(100),
});

export const listAuditQuerySchema = z.object({
  companyId: z.string().trim().min(1).max(100).optional(),
  action: z.string().trim().max(120).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type ListCompaniesQuery = z.infer<typeof listCompaniesQuerySchema>;
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;
export type ImpersonateInput = z.infer<typeof impersonateSchema>;
export type CreatePlanInput = z.infer<typeof createPlanSchema>;
export type UpdatePlanInput = z.infer<typeof updatePlanSchema>;
export type ListAuditQuery = z.infer<typeof listAuditQuerySchema>;
