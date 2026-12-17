import { z } from 'zod';

const emptyToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const emptyToNull = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? null : value;

export const licenseIdParamSchema = z.object({
  id: z.string().trim().min(1),
});

export const licenseStatusEnum = z.enum([
  'TRIAL',
  'ACTIVE',
  'EXPIRED',
  'SUSPENDED',
  'REVOKED',
]);

export const listLicensesQuerySchema = z.object({
  status: licenseStatusEnum.optional(),
  companyId: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
  ownerId: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
  search: z.preprocess(emptyToUndefined, z.string().trim().max(120).optional()),
});

export const createLicenseSchema = z
  .object({
    companyId: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
    ownerId: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
    licenseKey: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .toUpperCase()
        .min(4, 'La clave de licencia debe tener al menos 4 caracteres')
        .max(64)
        .optional()
    ),
    status: licenseStatusEnum.optional().default('ACTIVE'),
    startsAt: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
    expiresAt: z.preprocess(emptyToNull, z.coerce.date().nullable().optional()),
    notes: z.preprocess(emptyToNull, z.string().trim().max(500).nullable().optional()),
  })
  .refine(
    (data) => !(data.startsAt && data.expiresAt && data.expiresAt <= data.startsAt),
    {
      message: 'La fecha de vencimiento debe ser posterior a la fecha de inicio.',
      path: ['expiresAt'],
    }
  );

export const updateLicenseSchema = z.object({
  ownerId: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
  licenseKey: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .toUpperCase()
      .min(4, 'La clave de licencia debe tener al menos 4 caracteres')
      .max(64)
      .optional()
  ),
  status: licenseStatusEnum.optional(),
  startsAt: z.coerce.date().optional(),
  expiresAt: z.preprocess(emptyToNull, z.coerce.date().nullable().optional()),
  notes: z.preprocess(emptyToNull, z.string().trim().max(500).nullable().optional()),
});

export type ListLicensesQuery = z.infer<typeof listLicensesQuerySchema>;
export type CreateLicenseInput = z.infer<typeof createLicenseSchema>;
export type UpdateLicenseInput = z.infer<typeof updateLicenseSchema>;
