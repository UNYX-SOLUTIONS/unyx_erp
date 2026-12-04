import { z } from 'zod';

const warehouseStatusEnum = z.enum(['ACTIVE', 'MAINTENANCE', 'INACTIVE']);

const emptyToNull = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? null : value;

export const warehouseIdParamSchema = z.object({
  id: z.string().min(1),
});

export const listWarehousesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().optional(),
  city: z.string().trim().optional(),
  status: warehouseStatusEnum.optional(),
});

export const createWarehouseSchema = z
  .object({
    code: z.string().trim().min(1, 'El código es obligatorio').max(30),
    name: z.string().trim().min(1, 'El nombre es obligatorio').max(120),
    branchId: z.string().min(1).optional(),
    responsibleUserId: z.preprocess(emptyToNull, z.string().min(1).nullable().optional()),
    description: z.preprocess(emptyToNull, z.string().trim().max(500).nullable().optional()),
    city: z.preprocess(emptyToNull, z.string().trim().max(80).nullable().optional()),
    address: z.preprocess(emptyToNull, z.string().trim().max(255).nullable().optional()),
    phone: z.preprocess(emptyToNull, z.string().trim().max(40).nullable().optional()),
    email: z.preprocess(emptyToNull, z.string().trim().email('Email inválido').nullable().optional()),
    capacityM2: z.coerce.number().min(0).default(0),
    occupiedM2: z.coerce.number().min(0).default(0),
    zonesCount: z.coerce.number().int().min(0).default(0),
    status: warehouseStatusEnum.default('ACTIVE'),
    isDefault: z.boolean().default(false),
  })
  .refine((data) => data.capacityM2 === 0 || data.occupiedM2 <= data.capacityM2, {
    message: 'El área ocupada no puede superar la capacidad total',
    path: ['occupiedM2'],
  });

export const updateWarehouseSchema = z
  .object({
    code: z.string().trim().min(1).max(30).optional(),
    name: z.string().trim().min(1).max(120).optional(),
    branchId: z.string().min(1).optional(),
    responsibleUserId: z.preprocess(emptyToNull, z.string().min(1).nullable().optional()),
    description: z.preprocess(emptyToNull, z.string().trim().max(500).nullable().optional()),
    city: z.preprocess(emptyToNull, z.string().trim().max(80).nullable().optional()),
    address: z.preprocess(emptyToNull, z.string().trim().max(255).nullable().optional()),
    phone: z.preprocess(emptyToNull, z.string().trim().max(40).nullable().optional()),
    email: z.preprocess(emptyToNull, z.string().trim().email('Email inválido').nullable().optional()),
    capacityM2: z.coerce.number().min(0).optional(),
    occupiedM2: z.coerce.number().min(0).optional(),
    zonesCount: z.coerce.number().int().min(0).optional(),
    status: warehouseStatusEnum.optional(),
    isDefault: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.capacityM2 === undefined ||
      data.occupiedM2 === undefined ||
      data.capacityM2 === 0 ||
      data.occupiedM2 <= data.capacityM2,
    {
      message: 'El área ocupada no puede superar la capacidad total',
      path: ['occupiedM2'],
    }
  );

export const updateWarehouseStatusSchema = z.object({
  status: warehouseStatusEnum,
});
