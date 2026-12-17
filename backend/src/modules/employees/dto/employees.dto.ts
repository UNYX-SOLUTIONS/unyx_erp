import { z } from 'zod';

const emptyToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const emptyToNull = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? null : value;

export const employeeIdParamSchema = z.object({
  id: z.string().trim().min(1),
});

export const listEmployeesQuerySchema = z.object({
  branchId: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
  search: z.preprocess(emptyToUndefined, z.string().trim().max(120).optional()),
  isActive: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true')),
});

export const createEmployeeSchema = z.object({
  branchId: z.string().trim().min(1, 'Debes asignar una rama/sucursal al empleado'),
  firstName: z.string().trim().min(1, 'El nombre es obligatorio').max(80),
  lastName: z.string().trim().min(1, 'El apellido es obligatorio').max(80),
  identification: z.preprocess(emptyToNull, z.string().trim().max(40).nullable().optional()),
  position: z.preprocess(emptyToNull, z.string().trim().max(80).nullable().optional()),
  userId: z.preprocess(emptyToNull, z.string().trim().min(1).nullable().optional()),
  isActive: z.boolean().optional().default(true),
});

export const updateEmployeeSchema = z.object({
  branchId: z.string().trim().min(1, 'La rama/sucursal no puede estar vacía').optional(),
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().min(1).max(80).optional(),
  identification: z.preprocess(emptyToNull, z.string().trim().max(40).nullable().optional()),
  position: z.preprocess(emptyToNull, z.string().trim().max(80).nullable().optional()),
  userId: z.preprocess(emptyToNull, z.string().trim().min(1).nullable().optional()),
  isActive: z.boolean().optional(),
});

export type ListEmployeesQuery = z.infer<typeof listEmployeesQuerySchema>;
export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
