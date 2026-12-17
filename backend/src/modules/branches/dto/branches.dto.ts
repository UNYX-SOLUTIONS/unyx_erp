import { z } from 'zod';

const emptyToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const emptyToNull = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? null : value;

export const branchIdParamSchema = z.object({
  id: z.string().trim().min(1),
});

export const listBranchesQuerySchema = z.object({
  search: z.preprocess(emptyToUndefined, z.string().trim().max(120).optional()),
  isActive: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true')),
});

export const createBranchSchema = z.object({
  code: z.string().trim().min(1, 'El código de la rama es obligatorio').max(30),
  name: z.string().trim().min(1, 'El nombre de la rama es obligatorio').max(120),
  address: z.preprocess(emptyToNull, z.string().trim().max(255).nullable().optional()),
  phone: z.preprocess(emptyToNull, z.string().trim().max(40).nullable().optional()),
  email: z.preprocess(emptyToNull, z.string().trim().email('Email inválido').nullable().optional()),
  customFields: z.record(z.unknown()).nullable().optional(),
  isActive: z.boolean().optional().default(true),
});

export const updateBranchSchema = z.object({
  code: z.string().trim().min(1).max(30).optional(),
  name: z.string().trim().min(1).max(120).optional(),
  address: z.preprocess(emptyToNull, z.string().trim().max(255).nullable().optional()),
  phone: z.preprocess(emptyToNull, z.string().trim().max(40).nullable().optional()),
  email: z.preprocess(emptyToNull, z.string().trim().email('Email inválido').nullable().optional()),
  customFields: z.record(z.unknown()).nullable().optional(),
  isActive: z.boolean().optional(),
});

export type ListBranchesQuery = z.infer<typeof listBranchesQuerySchema>;
export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;
