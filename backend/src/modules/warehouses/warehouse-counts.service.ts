import { Prisma, type InventoryCountStatus, type InventoryCountType } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '../../config/database';
import { logger } from '../../config/logger';
import { ApiError } from '../../utils/api-error';
import {
  resolveActorFullName,
  resolveOrCreateWarehouseByCode,
} from './warehouses-service';
import { registerInventoryMovement } from './warehouse-inventory.service';

export interface InventoryCountDto {
  id: string;
  code: string;
  warehouse: { code: string; city: string; name: string; responsible: string };
  type: InventoryCountType;
  responsible: string;
  scheduledDate: string;
  status: InventoryCountStatus;
  observations: string;
  createdAt: string;
  createdBy: string;
  estimatedLocations: number;
  estimatedVariants: number;
  estimatedRecords: number;
  countedRecords: number;
  differences: number | null;
  zones: string[];
  locations: Array<Record<string, unknown>>;
  variants: Array<Record<string, unknown>>;
  adjustments: Array<Record<string, unknown>>;
  approval: Record<string, unknown> | null;
  activity: Array<Record<string, unknown>>;
}

const countInclude = {
  warehouse: {
    select: {
      code: true,
      name: true,
      city: true,
      responsibleUser: { select: { firstName: true, lastName: true } },
    },
  },
  createdBy: { select: { firstName: true, lastName: true, email: true } },
} as const;

type CountRecord = Prisma.InventoryCountGetPayload<{ include: typeof countInclude }>;

function toCountDto(record: CountRecord): InventoryCountDto {
  const whResponsible = record.warehouse.responsibleUser
    ? `${record.warehouse.responsibleUser.firstName} ${record.warehouse.responsibleUser.lastName}`.trim()
    : 'Sin asignar';

  const createdByName = record.createdBy
    ? `${record.createdBy.firstName} ${record.createdBy.lastName}`.trim() || record.createdBy.email
    : record.responsibleName;

  return {
    id: record.id,
    code: record.code,
    warehouse: {
      code: record.warehouse.code,
      city: record.warehouse.city ?? record.warehouse.name,
      name: record.warehouse.name,
      responsible: whResponsible,
    },
    type: record.type,
    responsible: record.responsibleName,
    scheduledDate: record.scheduledDate,
    status: record.status,
    observations: record.observations ?? '',
    createdAt: record.createdAt.toISOString(),
    createdBy: createdByName,
    estimatedLocations: record.estimatedLocations,
    estimatedVariants: record.estimatedVariants,
    estimatedRecords: record.estimatedRecords,
    countedRecords: record.countedRecords,
    differences: record.differences,
    zones: Array.isArray(record.zones) ? (record.zones as string[]) : [],
    locations: Array.isArray(record.locations)
      ? (record.locations as Array<Record<string, unknown>>)
      : [],
    variants: Array.isArray(record.variants)
      ? (record.variants as Array<Record<string, unknown>>)
      : [],
    adjustments: Array.isArray(record.adjustments)
      ? (record.adjustments as Array<Record<string, unknown>>)
      : [],
    approval: (record.approval as Record<string, unknown> | null) ?? null,
    activity: Array.isArray(record.activity)
      ? (record.activity as Array<Record<string, unknown>>)
      : [],
  };
}

export async function listCounts(actor: AuthUser): Promise<InventoryCountDto[]> {
  const rows = await prisma.inventoryCount.findMany({
    where: { companyId: actor.companyId, deletedAt: null },
    orderBy: { createdAt: 'desc' },
    include: countInclude,
  });
  return rows.map(toCountDto);
}

export async function createCount(
  actor: AuthUser,
  input: {
    warehouse: { code: string; city: string; name: string; responsible: string };
    type: InventoryCountType;
    responsible: string;
    scheduledDate: string;
    observations: string;
    estimatedLocations: number;
    estimatedVariants: number;
    estimatedRecords: number;
    zones: string[];
    locations: Array<Record<string, unknown>>;
    variants: Array<Record<string, unknown>>;
  }
): Promise<InventoryCountDto> {
  const companyId = actor.companyId;
  const warehouse = await resolveOrCreateWarehouseByCode(companyId, actor.id, input.warehouse.code, {
    city: input.warehouse.city,
    name: input.warehouse.name,
  });

  const actorName = await resolveActorFullName(actor.id);
  const count = await prisma.inventoryCount.count({ where: { companyId } });
  const code = `CNT-${String(count + 1).padStart(4, '0')}`;
  const now = new Date().toISOString();

  const created = await prisma.inventoryCount.create({
    data: {
      companyId,
      warehouseId: warehouse.id,
      createdById: actor.id,
      responsibleUserId: actor.id,
      code,
      type: input.type,
      status: 'PENDING',
      responsibleName: input.responsible.trim() || actorName,
      scheduledDate: input.scheduledDate,
      observations: input.observations.trim() || null,
      estimatedLocations: input.estimatedLocations,
      estimatedVariants: input.estimatedVariants,
      estimatedRecords: input.estimatedRecords,
      countedRecords: 0,
      differences: null,
      zones: input.zones as Prisma.InputJsonValue,
      locations: input.locations as Prisma.InputJsonValue,
      variants: input.variants as Prisma.InputJsonValue,
      adjustments: [] as Prisma.InputJsonValue,
      activity: [
        {
          id: `${code}-act-created`,
          title: 'Conteo creado',
          description: `${actorName} creó el conteo ${code} en bodega ${warehouse.city ?? warehouse.name}.`,
          actor: actorName,
          createdAt: now,
        },
      ] as Prisma.InputJsonValue,
    },
    include: countInclude,
  });

  return toCountDto(created);
}

export async function updateCount(
  actor: AuthUser,
  codeOrId: string,
  patch: {
    status?: InventoryCountStatus;
    countedRecords?: number;
    differences?: number | null;
    observations?: string;
    locations?: Array<Record<string, unknown>>;
    variants?: Array<Record<string, unknown>>;
    adjustments?: Array<Record<string, unknown>>;
    approval?: Record<string, unknown> | null;
    activity?: Array<Record<string, unknown>>;
  }
): Promise<InventoryCountDto> {
  const current = await prisma.inventoryCount.findFirst({
    where: {
      companyId: actor.companyId,
      deletedAt: null,
      OR: [{ id: codeOrId }, { code: codeOrId }],
    },
    select: { id: true, status: true, warehouseId: true },
  });
  if (!current) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Conteo no encontrado.', 'COUNT_NOT_FOUND');
  }

  const updated = await prisma.inventoryCount.update({
    where: { id: current.id },
    data: {
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.countedRecords !== undefined ? { countedRecords: patch.countedRecords } : {}),
      ...(patch.differences !== undefined ? { differences: patch.differences } : {}),
      ...(patch.observations !== undefined ? { observations: patch.observations } : {}),
      ...(patch.locations !== undefined
        ? { locations: patch.locations as Prisma.InputJsonValue }
        : {}),
      ...(patch.variants !== undefined
        ? { variants: patch.variants as Prisma.InputJsonValue }
        : {}),
      ...(patch.adjustments !== undefined
        ? { adjustments: patch.adjustments as Prisma.InputJsonValue }
        : {}),
      ...(patch.approval !== undefined
        ? {
            approval:
              patch.approval === null
                ? Prisma.JsonNull
                : (patch.approval as Prisma.InputJsonValue),
            approvedById: patch.approval ? actor.id : null,
          }
        : {}),
      ...(patch.activity !== undefined
        ? { activity: patch.activity as Prisma.InputJsonValue }
        : {}),
    },
    include: countInclude,
  });

  // Al aprobar/completar el conteo, aplicar ajustes reales en ERP y Contífico
  if (
    current.status !== 'COMPLETED' &&
    patch.status === 'COMPLETED' &&
    Array.isArray(patch.adjustments)
  ) {
    for (const adj of patch.adjustments) {
      const sku = typeof adj.sku === 'string' ? adj.sku.trim() : '';
      const diff = Math.trunc(Number(adj.difference ?? 0));
      if (!sku || !Number.isFinite(diff) || diff === 0) continue;
      try {
        await registerInventoryMovement(actor, {
          type: 'ADJUSTMENT',
          variantId: typeof adj.variantId === 'string' && adj.variantId.trim()
            ? adj.variantId.trim()
            : sku,
          variantSku: sku,
          productName:
            typeof adj.productName === 'string' && adj.productName.trim()
              ? adj.productName.trim()
              : sku,
          quantity: diff,
          warehouseId: current.warehouseId,
          reference: updated.code,
          notes: `Ajuste por conteo ${updated.code}`,
          reason: 'Diferencia de conteo',
        });
      } catch (error) {
        logger.warn(
          { err: error, countCode: updated.code, sku, diff },
          'Error aplicando ajuste de conteo en inventario/Contífico'
        );
      }
    }
  }

  return toCountDto(updated);
}
