import { z } from 'zod';

export const userIdParamSchema = z.object({
  id: z.string().trim().min(1),
});

export const upsertUserEmployeeSchema = z.object({
  branchId: z.string().trim().min(1),
  identification: z.string().trim().max(40).nullable().optional(),
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().min(1).max(80).optional(),
  position: z.string().trim().max(80).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const createUserSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  username: z.string().trim().min(2).max(40).optional(),
  password: z
    .string()
    .min(8, 'La contraseña debe tener al menos 8 caracteres')
    .max(72),
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  companyId: z.string().trim().min(1).optional(),
  role: z.enum(['OWNER', 'ADMIN', 'MEMBER']).optional(),
  customRoleKey: z.string().trim().toLowerCase().min(2).max(50).nullable().optional(),
  branchId: z.string().trim().min(1).optional(),
  employee: upsertUserEmployeeSchema.optional(),
});

export const updateUserSchema = z.object({
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().min(1).max(80).optional(),
  password: z
    .string()
    .min(8, 'La contraseña debe tener al menos 8 caracteres')
    .max(72)
    .optional(),
  role: z.enum(['OWNER', 'ADMIN', 'MEMBER']).optional(),
  customRoleKey: z.string().trim().toLowerCase().min(2).max(50).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const updateUserCompanySchema = z.object({
  companyId: z.string().trim().min(1),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type UpdateUserCompanyInput = z.infer<typeof updateUserCompanySchema>;
export type UpsertUserEmployeeInput = z.infer<typeof upsertUserEmployeeSchema>;
