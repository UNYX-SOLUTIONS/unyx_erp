import { z } from 'zod';

const passwordSchema = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .max(72)
  .regex(/[A-Za-z]/, 'Debe contener al menos una letra')
  .regex(/\d/, 'Debe contener al menos un número');

export const registerSchema = z.object({
  companyName: z.string().trim().min(2).max(120),
  companySlug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'Solo letras minúsculas, números y guiones')
    .min(2)
    .max(60)
    .optional(),
  firstName: z.string().trim().min(2).max(60),
  lastName: z.string().trim().min(2).max(60),
  email: z.string().trim().toLowerCase().email(),
  password: passwordSchema,
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(3),
  password: z.string().min(1),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(20).optional(),
});

export const switchCompanySchema = z.object({
  companyId: z.string().trim().min(1).max(100),
});

export const logoutSchema = refreshSchema;

export const invitationTokenParamSchema = z.object({
  token: z.string().trim().min(10).max(100),
});

export const acceptInvitationSchema = z.object({
  token: z.string().trim().min(10).max(100),
  firstName: z.string().trim().min(2).max(60).optional(),
  lastName: z.string().trim().min(2).max(60).optional(),
  password: passwordSchema.optional(),
});

export const createWorkspaceSchema = z.object({
  companyName: z.string().trim().min(2).max(120),
  companySlug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'Solo letras minúsculas, números y guiones')
    .min(2)
    .max(60)
    .optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;
export type SwitchCompanyInput = z.infer<typeof switchCompanySchema>;
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
