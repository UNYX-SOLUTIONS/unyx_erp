import { z } from 'zod';

const emptyToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const optionalNullableNumber = (min: number, max: number) =>
  z.preprocess(
    (value) => {
      if (value === undefined) return undefined;
      if (value === null || (typeof value === 'string' && value.trim() === '')) {
        return null;
      }
      return typeof value === 'string' ? Number(value.replace(',', '.')) : value;
    },
    z.union([z.number().finite().min(min).max(max), z.null()]).optional()
  );

const optionalNullableInt = (min: number, max: number) =>
  z.preprocess(
    (value) => {
      if (value === undefined) return undefined;
      if (value === null || (typeof value === 'string' && value.trim() === '')) {
        return null;
      }
      return typeof value === 'string' ? Number(value) : value;
    },
    z.union([z.number().int().min(min).max(max), z.null()]).optional()
  );

export const codeOrIdParamSchema = z.object({
  code: z.string().min(1),
});

export const incidentParamsSchema = z.object({
  code: z.string().min(1),
  incidentId: z.string().min(1),
});

export const variantSkuParamSchema = z.object({
  variantSku: z.string().min(1),
});

// ==================== Secciones ====================
export const locationTypeEnum = z.enum(['RACK', 'FLOOR', 'DISPATCH', 'UNAVAILABLE']);

export const createLocationSchema = z.object({
  warehouseId: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  warehouseCode: z.string().trim().min(1).max(30),
  warehouseCity: z.string().trim().max(80).optional().default(''),
  type: locationTypeEnum.default('RACK'),
  zone: z.string().trim().min(1).max(80),
  rack: z.string().trim().max(20).optional().default(''),
  level: z.string().trim().min(1).max(20),
  code: z.string().trim().min(1, 'El código de ubicación es obligatorio').max(40),
  name: z.string().trim().max(120).optional().default(''),
  observations: z.string().trim().max(500).optional().default(''),
  widthM: optionalNullableNumber(0.1, 50),
  depthM: optionalNullableNumber(0.1, 50),
  heightM: optionalNullableNumber(0.05, 20),
  maxWeightKg: optionalNullableNumber(0, 100000),
  occupancyLimitPct: optionalNullableInt(1, 100),
});

export const updateLocationSchema = createLocationSchema.partial();

export const toggleLocationReasonSchema = z.object({
  reason: z.string().trim().min(1, 'El motivo es obligatorio').max(500),
});

// ==================== DISTRIBUCIÓN (LAYOUT) ====================
export const rackLevelMetaSchema = z.object({
  level: z.string().trim().min(1).max(20),
  height: z.number().finite().min(0.05).max(10),
  maxWeight: z.number().finite().min(0).max(100000),
  occupancyLimit: z.number().finite().min(1).max(100),
  slots: z.number().int().min(1).max(50),
});

export const rackMetaSchema = z.object({
  key: z.string().min(1).max(240),
  warehouseCode: z.string().trim().min(1).max(30),
  zone: z.string().trim().min(1).max(80),
  rack: z.string().trim().min(1).max(20),
  name: z.string().trim().max(120).optional().default(''),
  observations: z.string().trim().max(500).optional().default(''),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
  width: z.number().finite().min(0.1).max(50),
  depth: z.number().finite().min(0.1).max(50),
  levels: z.array(rackLevelMetaSchema).min(1).max(50),
  layout: z.object({
    x: z.number().finite().min(-50).max(150),
    y: z.number().finite().min(-50).max(150),
    rotation: z.number().finite().min(-360).max(360),
  }),
});

export const saveWarehouseLayoutSchema = z.object({
  warehouseId: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  warehouseCode: z.string().trim().min(1).max(30),
  racks: z.array(rackMetaSchema).max(200),
});

// ==================== CAJAS POR PRODUCTO ====================
export const boxTypeKindEnum = z.enum(['BOX', 'STACK', 'UNIT']);

const boxTypeCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(1)
  .max(20)
  .regex(/^[A-Z0-9_-]+$/, 'El código solo permite letras, números, guiones y guion bajo');

export const createBoxTypeSchema = z.object({
  variantId: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  variantSku: z.preprocess(emptyToUndefined, z.string().trim().max(80).optional()),
  code: z.preprocess(emptyToUndefined, boxTypeCodeSchema.optional()),
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(80),
  description: z.string().trim().max(300).optional().default(''),
  kind: boxTypeKindEnum.default('BOX'),
  lengthCm: z.coerce.number().int().min(1).max(500),
  widthCm: z.coerce.number().int().min(1).max(500),
  heightCm: z.coerce.number().int().min(1).max(500),
  maxWeightKg: optionalNullableNumber(0, 100000),
  unitsCapacity: z.coerce.number().int().min(1).max(1000).default(1),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Color hexadecimal inválido')
    .optional(),
  isActive: z.boolean().optional().default(true),
  isDefault: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(10000).optional(),
});

export const updateBoxTypeSchema = createBoxTypeSchema
  .partial()
  .omit({ variantId: true, variantSku: true });

export const boxTypeIdParamSchema = z.object({
  id: z.string().min(1),
});

// ==================== PAQUETES / EMBALAJES EN UBICACIÓN ====================
export const createLocationPackageSchema = z.object({
  variantId: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  variantSku: z.preprocess(emptyToUndefined, z.string().trim().max(80).optional()),
  productName: z.string().trim().max(160).optional(),
  boxTypeId: z.string().min(1),
  code: z.preprocess(emptyToUndefined, z.string().trim().max(30).optional()),
  units: z.coerce.number().int().min(1).max(100000),
  lengthCm: z.coerce.number().int().min(1).max(500).optional(),
  widthCm: z.coerce.number().int().min(1).max(500).optional(),
  heightCm: z.coerce.number().int().min(1).max(500).optional(),
  notes: z.string().trim().max(300).optional(),
});

export const updateLocationPackageSchema = z.object({
  units: z.coerce.number().int().min(1).max(100000).optional(),
  lengthCm: z.coerce.number().int().min(1).max(500).optional(),
  widthCm: z.coerce.number().int().min(1).max(500).optional(),
  heightCm: z.coerce.number().int().min(1).max(500).optional(),
  notes: z.string().trim().max(300).nullable().optional(),
});

export const locationPackageParamsSchema = z.object({
  id: z.string().min(1),
  packageId: z.string().min(1),
});

// ==================== INVENTARIO Y MOVIMIENTOS ====================
export const saveDistributionSchema = z.object({
  variantId: z.string().optional(),
  productName: z.string().optional(),
  note: z.string().trim().max(500).optional(),
  allocations: z.array(
    z.object({
      warehouseId: z.string().min(1),
      quantity: z.coerce.number().int().min(0),
    })
  ),
});

export const saveLocationDistributionSchema = z.object({
  warehouseId: z.string().min(1),
  productName: z.string().optional(),
  note: z.string().trim().max(500).optional(),
  locations: z.array(
    z.object({
      locationId: z.string().min(1),
      quantity: z.coerce.number().int().min(0),
    })
  ),
});

export const createMovementSchema = z.object({
  variantId: z.string().min(1),
  variantSku: z.string().min(1),
  productSku: z.string().optional(),
  productName: z.string().optional(),
  variantName: z.string().optional(),
  imageUrl: z.string().nullable().optional(),
  category: z.string().nullable().optional(),
  type: z.enum([
    'RESERVATION',
    'AUTHORIZATION',
    'LOCATION_UPDATE',
    'ADJUSTMENT',
    'BLOCK',
    'RELEASE',
    'TRANSFER',
    'INITIAL',
    'IN',
    'OUT',
    'RETURN',
  ]),
  reference: z.string().trim().min(1).max(160),
  quantity: z.coerce.number().int(),
  warehouseId: z.string().nullable().optional(),
  responsible: z.string().optional(),
  notes: z.string().nullable().optional(),
  reason: z.string().nullable().optional(),
  locationCode: z.string().nullable().optional(),
  originLocationId: z.string().nullable().optional(),
  destinationLocationId: z.string().nullable().optional(),
  originLocationCode: z.string().nullable().optional(),
  destinationLocationCode: z.string().nullable().optional(),
  evidenceName: z.string().nullable().optional(),
  sourceReference: z.string().nullable().optional(),
  orderNumber: z.string().nullable().optional(),
  impact: z.record(z.unknown()).optional(),
});

// ==================== PICKING ====================
export const syncPickingOrdersSchema = z.object({
  orders: z.array(
    z.object({
      code: z.string().min(1),
      orderNumber: z.string().min(1),
      customerName: z.string().min(1),
      authorizedUnits: z.coerce.number().int().min(0),
      authorizedValue: z.coerce.number().min(0),
      deliveryDate: z.string().default(''),
      toBeArranged: z.boolean().default(false),
      authorizedAt: z.string().optional(),
      warehouseId: z.string().nullable().optional(),
      warehouseCode: z.string().nullable().optional(),
      items: z.array(
        z.object({
          itemId: z.string().optional(),
          productName: z.string().min(1),
          variantSku: z.string().default(''),
          authorizedQuantity: z.coerce.number().min(0),
          unitPrice: z.coerce.number().min(0),
        })
      ),
    })
  ),
});

export const pickingIdParamSchema = z.object({
  id: z.string().min(1),
});

export const pickingItemParamsSchema = z.object({
  id: z.string().min(1),
  itemId: z.string().min(1),
});

export const assignPickingSchema = z.object({
  responsibleId: z.string().min(1).nullable().optional(),
  responsibleName: z.string().nullable().optional(),
  status: z
    .enum(['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'IN_TRANSFER', 'READY', 'COMPLETED', 'CANCELLED'])
    .optional(),
  preparedUnits: z.coerce.number().int().min(0).optional(),
});

export const updatePickingItemSchema = z.object({
  preparedQuantity: z.coerce.number().int().min(0).optional(),
  missingQuantity: z.coerce.number().int().min(0).optional(),
  locationId: z.string().min(1).nullable().optional(),
  note: z.string().trim().max(500).optional(),
});

// ==================== TRANSFERENCIAS ====================
const transferWarehouseSchema = z.object({
  code: z.string().min(1),
  city: z.string().default(''),
  name: z.string().default(''),
  responsible: z.string().default(''),
});

export const createTransferSchema = z.object({
  source: transferWarehouseSchema,
  destination: transferWarehouseSchema,
  requestDate: z.string().min(1),
  estimatedArrivalDate: z.string().nullable().optional(),
  notes: z.string().default(''),
  orderNumber: z.string().nullable().optional(),
  type: z.enum(['ORDER', 'INTERNAL']).optional().default('INTERNAL'),
  items: z
    .array(
      z.object({
        productName: z.string().min(1),
        sku: z.string().min(1),
        originLocation: z.string().default(''),
        requested: z.coerce.number().min(1),
        imageUrl: z.string().nullable().optional(),
      })
    )
    .min(1),
});

export const updateTransferSchema = z.object({
  status: z
    .enum([
      'DRAFT',
      'PENDING',
      'PREPARING',
      'IN_TRANSIT',
      'PENDING_RECEIPT',
      'RECEIVED',
      'COMPLETED',
      'WITH_DIFFERENCES',
      'CANCELLED',
    ])
    .optional(),
  source: transferWarehouseSchema.optional(),
  destination: transferWarehouseSchema.optional(),
  requestDate: z.string().min(1).optional(),
  shipDate: z.string().nullable().optional(),
  estimatedArrivalDate: z.string().nullable().optional(),
  arrivalDate: z.string().nullable().optional(),
  arrivalTime: z.string().nullable().optional(),
  transporter: z.record(z.unknown()).nullable().optional(),
  guide: z.record(z.unknown()).nullable().optional(),
  inboundDocuments: z.array(z.record(z.unknown())).optional(),
  notes: z.string().optional(),
  items: z
    .array(
      z.object({
        id: z.string().optional(),
        productName: z.string().min(1),
        sku: z.string().min(1),
        originLocation: z.string().default(''),
        requested: z.coerce.number().min(1),
        sent: z.coerce.number().min(0).optional(),
        imageUrl: z.string().nullable().optional(),
      })
    )
    .min(1)
    .optional(),
  syncContifico: z.boolean().optional(),
});

export const registerReceptionSchema = z.object({
  receivedAt: z.string(),
  notes: z.string().default(''),
  items: z.array(
    z.object({
      itemId: z.string().min(1),
      received: z.coerce.number().min(0),
      good: z.coerce.number().min(0),
      damaged: z.coerce.number().min(0),
      missing: z.coerce.number().min(0),
      locations: z.array(
        z.object({
          code: z.string(),
          quantity: z.coerce.number().min(0),
        })
      ),
      description: z.string().default(''),
      evidenceName: z.string().nullable().optional(),
    })
  ),
});

export const resolveIncidentSchema = z.object({
  type: z.enum(['RECOVER', 'WRITE_OFF', 'RECEIVE_LATER', 'CANCEL']),
  quantity: z.coerce.number().min(0),
  destinationLocation: z.string().nullable().optional(),
  receivedAt: z.string().nullable().optional(),
  justification: z.string().trim().min(1),
  evidenceName: z.string().nullable().optional(),
});

// ==================== CONTEOS ====================
export const createCountSchema = z.object({
  warehouse: transferWarehouseSchema,
  type: z.enum(['GENERAL', 'LOCATION', 'SELECTIVE']),
  responsible: z.string().min(1),
  scheduledDate: z.string().min(1),
  observations: z.string().default(''),
  estimatedLocations: z.coerce.number().int().min(0).default(0),
  estimatedVariants: z.coerce.number().int().min(0).default(0),
  estimatedRecords: z.coerce.number().int().min(0).default(0),
  zones: z.array(z.string()).default([]),
  locations: z.array(z.record(z.unknown())).default([]),
  variants: z.array(z.record(z.unknown())).default([]),
});

export const updateCountSchema = z.object({
  status: z.enum(['PENDING', 'IN_PROGRESS', 'REVIEW', 'COMPLETED']).optional(),
  countedRecords: z.coerce.number().int().min(0).optional(),
  differences: z.coerce.number().int().nullable().optional(),
  observations: z.string().optional(),
  locations: z.array(z.record(z.unknown())).optional(),
  variants: z.array(z.record(z.unknown())).optional(),
  adjustments: z.array(z.record(z.unknown())).optional(),
  approval: z.record(z.unknown()).nullable().optional(),
  activity: z.array(z.record(z.unknown())).optional(),
});
