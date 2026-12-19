import { z } from 'zod';
import { ERP_MODULES, normalizePermissionAction } from '../types/roles.types';

const ALLOWED_MODULES_SET = new Set<string>(ERP_MODULES);
const INVALID_MODULE_MESSAGE =
  'Módulo no válido. Solo se permiten: warehouses (Bodegas), orders (Pedidos) y logistics (Logística).';

const emptyToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const emptyToNull = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? null : value;

export const RESERVED_ROLE_KEYS = new Set(['system', 'owner', 'admin', 'member']);

export const permissionActionSchema = z.preprocess(
  (value) => normalizePermissionAction(value) ?? value,
  z.enum(['view', 'create', 'edit', 'update', 'delete'])
);

export const modulesListSchema = z
  .array(
    z
      .string()
      .trim()
      .toLowerCase()
      .min(1, 'El nombre del módulo no puede estar vacío')
      .max(60)
      .refine((mod) => ALLOWED_MODULES_SET.has(mod), { message: INVALID_MODULE_MESSAGE })
  )
  .transform((items) => Array.from(new Set(items)));

export const modulePermissionsMapSchema = z
  .record(
    z
      .string()
      .trim()
      .toLowerCase()
      .min(1, 'El nombre del módulo no puede estar vacío')
      .max(60),
    z.array(permissionActionSchema).transform((actions) => Array.from(new Set(actions)))
  )
  .refine(
    (map) => Object.keys(map).every((key) => ALLOWED_MODULES_SET.has(key)),
    { message: INVALID_MODULE_MESSAGE }
  );

const customRoleKeySchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_-]+$/, 'La clave del rol solo puede tener minúsculas, números, _ o -')
  .min(2, 'La clave del rol debe tener al menos 2 caracteres')
  .max(50)
  .refine((key) => !RESERVED_ROLE_KEYS.has(key), {
    message: 'No puedes usar una clave reservada del sistema (system, owner, admin, member).',
  });

export const roleKeyParamSchema = z.object({
  key: z.string().trim().toLowerCase().min(2).max(50),
});

export const assignRoleParamSchema = z.object({
  userId: z.string().trim().min(1),
});

export const listRolesQuerySchema = z.object({
  companyId: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
});

export const createCustomRoleSchema = z.object({
  companyId: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
  key: z.preprocess(emptyToUndefined, customRoleKeySchema.optional()),
  name: z.string().trim().min(2, 'El nombre del rol debe tener al menos 2 caracteres').max(80),
  description: z.preprocess(emptyToNull, z.string().trim().max(255).nullable().optional()),
  modules: modulesListSchema.optional().default([]),
  permissions: modulePermissionsMapSchema.optional().default({}),
  isActive: z.boolean().optional().default(true),
});

export const updateCustomRoleSchema = z.object({
  companyId: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
  name: z.string().trim().min(2).max(80).optional(),
  description: z.preprocess(emptyToNull, z.string().trim().max(255).nullable().optional()),
  modules: modulesListSchema.optional(),
  permissions: modulePermissionsMapSchema.optional(),
  isActive: z.boolean().optional(),
});

export const setRolePermissionsSchema = z.object({
  companyId: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
  modules: modulesListSchema.optional(),
  permissions: modulePermissionsMapSchema,
});

export const assignCustomRoleSchema = z.object({
  companyId: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
  customRoleKey: z.preprocess(
    emptyToNull,
    customRoleKeySchema.nullable()
  ),
});

export type ListRolesQuery = z.infer<typeof listRolesQuerySchema>;
export type CreateCustomRoleInput = z.infer<typeof createCustomRoleSchema>;
export type UpdateCustomRoleInput = z.infer<typeof updateCustomRoleSchema>;
export type SetRolePermissionsInput = z.infer<typeof setRolePermissionsSchema>;
export type AssignCustomRoleInput = z.infer<typeof assignCustomRoleSchema>;
