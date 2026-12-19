import { z } from 'zod';

const passwordSchema = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .max(72)
  .regex(/[A-Za-z]/, 'Debe contener al menos una letra')
  .regex(/\d/, 'Debe contener al menos un número');

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Ingresa tu correo electrónico o usuario.'),
  password: z.string().min(1, 'La contraseña es requerida'),
});

export const registerCompanySchema = z
  .object({
    companyName: z.string().trim().min(2, 'Ingresa el nombre de la empresa').max(120),
    firstName: z.string().trim().min(2, 'Ingresa tu nombre').max(60),
    lastName: z.string().trim().min(2, 'Ingresa tu apellido').max(60),
    email: z.string().trim().toLowerCase().email('Ingresa un correo electrónico válido.'),
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirma la contraseña'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Las contraseñas no coinciden',
  });

export const acceptInvitationSchema = z
  .object({
    firstName: z.string().trim().min(2, 'Ingresa tu nombre').max(60),
    lastName: z.string().trim().min(2, 'Ingresa tu apellido').max(60),
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirma la contraseña'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Las contraseñas no coinciden',
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterCompanyInput = z.infer<typeof registerCompanySchema>;
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;
