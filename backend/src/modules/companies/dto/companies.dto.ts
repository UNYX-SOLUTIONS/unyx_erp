import { z } from 'zod';

const emptyToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const emptyToNull = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? null : value;

export const companyStatusEnum = z.enum(['TRIAL', 'ACTIVE', 'SUSPENDED', 'CANCELLED']);

export const companyIdParamSchema = z.object({
  id: z.string().trim().min(1),
});

export const companyMemberParamSchema = z.object({
  id: z.string().trim().min(1),
  userId: z.string().trim().min(1),
});

export const companyMemberRoleEnum = z.enum(['OWNER', 'ADMIN', 'MEMBER']);

export const addCompanyMemberSchema = z
  .object({
    userId: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
    email: z.preprocess(
      emptyToUndefined,
      z.string().trim().toLowerCase().email('Email inválido').optional()
    ),
    role: companyMemberRoleEnum.optional().default('MEMBER'),
  })
  .refine((data) => Boolean(data.userId || data.email), {
    message: 'Debes enviar userId o email del usuario existente.',
    path: ['userId'],
  });

export const listCompaniesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.preprocess(emptyToUndefined, z.string().trim().max(120).optional()),
  status: companyStatusEnum.optional(),
  isActive: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true')),
});

export const createBranchSchema = z.object({
  code: z.string().trim().min(1, 'El código de sucursal es obligatorio').max(30),
  name: z.string().trim().min(1, 'El nombre de sucursal es obligatorio').max(120),
  address: z.preprocess(emptyToNull, z.string().trim().max(255).nullable().optional()),
  phone: z.preprocess(emptyToNull, z.string().trim().max(40).nullable().optional()),
  email: z.preprocess(emptyToNull, z.string().trim().email('Email inválido').nullable().optional()),
  isActive: z.boolean().optional().default(true),
});

export const createCompanySchema = z.object({
  name: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres').max(120),
  slug: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9-]+$/, 'Solo letras minúsculas, números y guiones')
      .min(2)
      .max(60)
      .optional()
  ),
  legalName: z.preprocess(emptyToNull, z.string().trim().max(160).nullable().optional()),
  taxId: z.preprocess(emptyToNull, z.string().trim().max(30).nullable().optional()),
  email: z.preprocess(emptyToNull, z.string().trim().email('Email inválido').nullable().optional()),
  currency: z.string().trim().min(3).max(10).optional().default('USD'),
  timezone: z.string().trim().min(2).max(60).optional().default('America/Guayaquil'),
  locale: z.string().trim().min(2).max(20).optional().default('es-EC'),
  status: companyStatusEnum.optional().default('ACTIVE'),
  defaultBranch: createBranchSchema.partial().optional(),
});

export const updateCompanySchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  legalName: z.preprocess(emptyToNull, z.string().trim().max(160).nullable().optional()),
  taxId: z.preprocess(emptyToNull, z.string().trim().max(30).nullable().optional()),
  email: z.preprocess(emptyToNull, z.string().trim().email('Email inválido').nullable().optional()),
  currency: z.string().trim().min(3).max(10).optional(),
  timezone: z.string().trim().min(2).max(60).optional(),
  locale: z.string().trim().min(2).max(20).optional(),
  isActive: z.boolean().optional(),
  status: companyStatusEnum.optional(),
});

export type ListCompaniesQuery = z.infer<typeof listCompaniesQuerySchema>;
export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type CreateCompanyInput = z.infer<typeof createCompanySchema>;
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;
export type CompanyMemberParam = z.infer<typeof companyMemberParamSchema>;
export type AddCompanyMemberInput = z.infer<typeof addCompanyMemberSchema>;
