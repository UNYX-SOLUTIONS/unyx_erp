import type { Prisma, WarehouseLocationStatus, WarehouseLocationType } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/api-error';
import {
  resolveActorFullName,
  resolveOrCreateWarehouseByCode,
} from './warehouses-service';

interface LocationActivityEntryDto {
  id: string;
  kind: 'created' | 'updated' | 'observations' | 'deactivated' | 'reactivated';
  title: string;
  description: string;
  actor: string;
  createdAt: string;
}

export interface WarehouseLocationDto {
  id: string;
  code: string;
  qrCode: string;
  name: string;
  warehouseId: string;
  warehouseCode: string;
  warehouseCity: string;
  zone: string;
  type: WarehouseLocationType;
  rack: string;
  level: string;
  storedVariants: number;
  physicalUnits: number;
  status: WarehouseLocationStatus;
  observations: string;
  products: Array<{
    id: string;
    name: string;
    sku: string;
    imageUrl: string | null;
    physical: number;
    reserved: number;
    unavailable: number;
    available: number;
  }>;
  movements: Array<{
    id: string;
    code: string;
    date: string;
    productName: string;
    sku: string;
    type: string;
    quantity: number;
    showSign: boolean;
    responsible: string;
  }>;
  activity: LocationActivityEntryDto[];
  deactivation: {
    deactivatedBy: string;
    deactivatedAt: string;
    reason: string;
  } | null;
}

const locationInclude = {
  warehouse: {
    select: {
      id: true,
      code: true,
      name: true,
      city: true,
    },
  },
  deactivatedBy: {
    select: {
      firstName: true,
      lastName: true,
      email: true,
    },
  },
  stocks: {
    select: {
      id: true,
      variantId: true,
      variantSku: true,
      productName: true,
      quantity: true,
      reserved: true,
      unavailable: true,
      product: { select: { name: true, sku: true, thumbnailUrl: true, imageUrl: true } },
      variant: { select: { name: true, sku: true, imageUrl: true } },
    },
  },
  stockMovements: {
    take: 50,
    orderBy: { createdAt: 'desc' as const },
    select: {
      id: true,
      code: true,
      createdAt: true,
      productName: true,
      variantSku: true,
      type: true,
      quantity: true,
      responsibleName: true,
      createdBy: { select: { firstName: true, lastName: true } },
    },
  },
} as const;

type LocationRecord = Prisma.WarehouseLocationGetPayload<{ include: typeof locationInclude }>;

function parseActivity(raw: Prisma.JsonValue | null): LocationActivityEntryDto[] {
  if (!Array.isArray(raw)) return [];
  return raw as unknown as LocationActivityEntryDto[];
}

function buildDefaultLocationName(type: WarehouseLocationType, code: string, rack: string, level: string): string {
  if (type === 'RACK') {
    return `Pasillo ${code.split('-')[0] || 'A01'} · Rack ${rack || '01'} · Nivel ${level || '01'}`;
  }
  if (type === 'FLOOR') return `Almacenamiento en piso ${code}`;
  if (type === 'DISPATCH') return `Zona de despacho ${code}`;
  return `Zona de productos no disponibles ${code}`;
}

function toLocationDto(record: LocationRecord): WarehouseLocationDto {
  const products = record.stocks
    .filter((stock) => Number(stock.quantity) > 0 || Number(stock.reserved) > 0 || Number(stock.unavailable) > 0)
    .map((stock) => {
      const physical = Math.trunc(Number(stock.quantity));
      const reserved = Math.trunc(Number(stock.reserved));
      const unavailable = Math.trunc(Number(stock.unavailable));
      return {
        id: stock.id,
        name: stock.variant?.name ?? stock.product?.name ?? stock.productName ?? stock.variantSku ?? 'Producto',
        sku: stock.variant?.sku ?? stock.variantSku ?? stock.product?.sku ?? '',
        imageUrl:
          stock.variant?.imageUrl ??
          stock.product?.thumbnailUrl ??
          stock.product?.imageUrl ??
          null,
        physical,
        reserved,
        unavailable,
        available: Math.max(0, physical - reserved - unavailable),
      };
    });

  const physicalUnits = products.reduce((sum, item) => sum + item.physical, 0);
  const deactivatedByName = record.deactivatedBy
    ? `${record.deactivatedBy.firstName} ${record.deactivatedBy.lastName}`.trim() || record.deactivatedBy.email
    : 'Usuario';

  return {
    id: record.id,
    code: record.code,
    qrCode: `${record.warehouse.code}-${record.code}`,
    name: record.name,
    warehouseId: record.warehouse.id,
    warehouseCode: record.warehouse.code,
    warehouseCity: record.warehouse.city ?? record.warehouse.name,
    zone: record.zone ?? 'Zona A',
    type: record.type,
    rack: record.rack ?? '',
    level: record.level ?? '',
    storedVariants: products.length,
    physicalUnits,
    status: record.status,
    observations: record.observations ?? '',
    products,
    movements: record.stockMovements.map((mov) => ({
      id: mov.id,
      code: mov.code ?? `MOV-${mov.id.slice(-4).toUpperCase()}`,
      date: mov.createdAt.toISOString().slice(0, 10),
      productName: mov.productName ?? mov.variantSku ?? 'Producto',
      sku: mov.variantSku ?? '',
      type: mov.type,
      quantity: Math.trunc(Number(mov.quantity)),
      showSign: mov.type === 'IN' || mov.type === 'OUT' || mov.type === 'ADJUSTMENT',
      responsible:
        mov.responsibleName ??
        (mov.createdBy ? `${mov.createdBy.firstName} ${mov.createdBy.lastName}`.trim() : 'Usuario'),
    })),
    activity: parseActivity(record.activity),
    deactivation:
      record.status === 'INACTIVE' && record.deactivatedAt
        ? {
            deactivatedBy: deactivatedByName,
            deactivatedAt: record.deactivatedAt.toISOString(),
            reason: record.deactivationReason ?? '',
          }
        : null,
  };
}

export async function listLocations(actor: AuthUser): Promise<WarehouseLocationDto[]> {
  const rows = await prisma.warehouseLocation.findMany({
    where: {
      deletedAt: null,
      warehouse: { branch: { companyId: actor.companyId }, deletedAt: null },
    },
    orderBy: [{ warehouse: { code: 'asc' } }, { code: 'asc' }],
    include: locationInclude,
  });
  return rows.map(toLocationDto);
}

export async function getLocationByQrCode(
  actor: AuthUser,
  rawCode: string
): Promise<WarehouseLocationDto> {
  const normalized = rawCode.trim().toUpperCase();
  if (!normalized) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'El código QR de ubicación es obligatorio.',
      'LOCATION_QR_INVALID'
    );
  }

  let record: LocationRecord | null = null;
  const dashIndex = normalized.indexOf('-');
  if (dashIndex > 0) {
    const warehouseCode = normalized.slice(0, dashIndex);
    const locationCode = normalized.slice(dashIndex + 1);
    if (warehouseCode && locationCode) {
      record = await prisma.warehouseLocation.findFirst({
        where: {
          deletedAt: null,
          code: locationCode,
          warehouse: {
            branch: { companyId: actor.companyId },
            code: warehouseCode,
            deletedAt: null,
          },
        },
        include: locationInclude,
      });
    }
  }

  if (!record) {
    record = await prisma.warehouseLocation.findFirst({
      where: {
        deletedAt: null,
        code: normalized,
        warehouse: { branch: { companyId: actor.companyId }, deletedAt: null },
      },
      include: locationInclude,
    });
  }

  if (!record) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      'Ubicación no encontrada para el código QR escaneado.',
      'LOCATION_QR_NOT_FOUND'
    );
  }

  return toLocationDto(record);
}

export async function createLocation(
  actor: AuthUser,
  input: {
    warehouseId?: string;
    warehouseCode: string;
    warehouseCity?: string;
    type: WarehouseLocationType;
    zone: string;
    rack?: string;
    level: string;
    code: string;
    name?: string;
    observations?: string;
  }
): Promise<WarehouseLocationDto> {
  const warehouse = await resolveOrCreateWarehouseByCode(
    actor.companyId,
    actor.id,
    input.warehouseId || input.warehouseCode,
    { city: input.warehouseCity }
  );

  const normalizedCode = input.code.trim().toUpperCase();
  const duplicate = await prisma.warehouseLocation.findFirst({
    where: { warehouseId: warehouse.id, code: normalizedCode, deletedAt: null },
    select: { id: true },
  });
  if (duplicate) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      `El código ${normalizedCode} ya existe en la bodega ${warehouse.code}.`,
      'LOCATION_CODE_EXISTS'
    );
  }

  const actorName = await resolveActorFullName(actor.id);
  const now = new Date().toISOString();
  const rack = input.type === 'RACK' ? (input.rack ?? '') : '';
  const name = input.name?.trim() || buildDefaultLocationName(input.type, normalizedCode, rack, input.level);

  const activity: LocationActivityEntryDto[] = [
    {
      id: `act-created-${Date.now()}`,
      kind: 'created',
      title: 'Ubicación creada',
      description: `${actorName} registró la ubicación ${normalizedCode} en la bodega ${warehouse.city ?? warehouse.name} — ${warehouse.code}.`,
      actor: actorName,
      createdAt: now,
    },
  ];

  const created = await prisma.warehouseLocation.create({
    data: {
      warehouseId: warehouse.id,
      createdById: actor.id,
      code: normalizedCode,
      name,
      zone: input.zone,
      type: input.type,
      rack,
      level: input.level.trim(),
      status: 'ACTIVE',
      isActive: true,
      observations: input.observations?.trim() || null,
      activity: activity as unknown as Prisma.InputJsonValue,
    },
    include: locationInclude,
  });

  return toLocationDto(created);
}

export async function updateLocation(
  actor: AuthUser,
  id: string,
  input: {
    warehouseId?: string;
    warehouseCode?: string;
    warehouseCity?: string;
    type?: WarehouseLocationType;
    zone?: string;
    rack?: string;
    level?: string;
    code?: string;
    name?: string;
    observations?: string;
  }
): Promise<WarehouseLocationDto> {
  const current = await prisma.warehouseLocation.findFirst({
    where: {
      id,
      deletedAt: null,
      warehouse: { branch: { companyId: actor.companyId }, deletedAt: null },
    },
    include: { warehouse: true },
  });
  if (!current) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Ubicación no encontrada.', 'LOCATION_NOT_FOUND');
  }

  let nextWarehouseId = current.warehouseId;
  if (input.warehouseId || (input.warehouseCode && input.warehouseCode !== current.warehouse.code)) {
    const targetWh = await resolveOrCreateWarehouseByCode(
      actor.companyId,
      actor.id,
      input.warehouseId || input.warehouseCode || current.warehouseId,
      { city: input.warehouseCity }
    );
    nextWarehouseId = targetWh.id;
  }

  const nextCode = input.code ? input.code.trim().toUpperCase() : current.code;
  if (nextCode !== current.code || nextWarehouseId !== current.warehouseId) {
    const duplicate = await prisma.warehouseLocation.findFirst({
      where: {
        warehouseId: nextWarehouseId,
        code: nextCode,
        deletedAt: null,
        id: { not: id },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        `El código ${nextCode} ya existe en esta bodega.`,
        'LOCATION_CODE_EXISTS'
      );
    }
  }

  const actorName = await resolveActorFullName(actor.id);
  const now = new Date().toISOString();
  const existingActivity = parseActivity(current.activity);
  const nextType = input.type ?? current.type;
  const nextRack = nextType === 'RACK' ? (input.rack ?? current.rack ?? '') : '';
  const nextLevel = input.level?.trim() ?? current.level ?? '';
  const nextName =
    input.name !== undefined
      ? input.name.trim() || buildDefaultLocationName(nextType, nextCode, nextRack, nextLevel)
      : current.name;

  const nextObs = input.observations !== undefined ? input.observations.trim() : (current.observations ?? '');
  const obsChanged = input.observations !== undefined && nextObs !== (current.observations ?? '');

  const nextActivity: LocationActivityEntryDto[] = [
    ...existingActivity,
    {
      id: `act-updated-${Date.now()}`,
      kind: 'updated',
      title: 'Información de ubicación actualizada',
      description: `${actorName} actualizó la información de la ubicación.`,
      actor: actorName,
      createdAt: now,
    },
    ...(obsChanged
      ? [
          {
            id: `act-obs-${Date.now() + 1}`,
            kind: 'observations' as const,
            title: 'Observaciones actualizadas',
            description: `${actorName} actualizó las observaciones de almacenamiento.`,
            actor: actorName,
            createdAt: now,
          },
        ]
      : []),
  ];

  const updated = await prisma.warehouseLocation.update({
    where: { id },
    data: {
      warehouseId: nextWarehouseId,
      code: nextCode,
      name: nextName,
      type: nextType,
      zone: input.zone ?? current.zone,
      rack: nextRack,
      level: nextLevel,
      observations: nextObs || null,
      activity: nextActivity as unknown as Prisma.InputJsonValue,
    },
    include: locationInclude,
  });

  return toLocationDto(updated);
}

export async function deactivateLocation(
  actor: AuthUser,
  id: string,
  reason: string
): Promise<WarehouseLocationDto> {
  const current = await prisma.warehouseLocation.findFirst({
    where: {
      id,
      deletedAt: null,
      warehouse: { branch: { companyId: actor.companyId }, deletedAt: null },
    },
    include: { stocks: { select: { quantity: true, reserved: true } } },
  });
  if (!current) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Ubicación no encontrada.', 'LOCATION_NOT_FOUND');
  }

  const hasStock = current.stocks.some(
    (s) => Number(s.quantity) > 0 || Number(s.reserved) > 0
  );
  if (hasStock) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      'No se puede desactivar una ubicación que contiene existencias o reservas.',
      'LOCATION_HAS_STOCK'
    );
  }

  const actorName = await resolveActorFullName(actor.id);
  const nowDate = new Date();
  const nowIso = nowDate.toISOString();
  const nextActivity: LocationActivityEntryDto[] = [
    ...parseActivity(current.activity),
    {
      id: `act-deactivated-${Date.now()}`,
      kind: 'deactivated',
      title: 'Ubicación desactivada',
      description: `${actorName} desactivó la ubicación ${current.code}. Motivo: ${reason.trim()}`,
      actor: actorName,
      createdAt: nowIso,
    },
  ];

  const updated = await prisma.warehouseLocation.update({
    where: { id },
    data: {
      status: 'INACTIVE',
      isActive: false,
      deactivatedById: actor.id,
      deactivatedAt: nowDate,
      deactivationReason: reason.trim(),
      activity: nextActivity as unknown as Prisma.InputJsonValue,
    },
    include: locationInclude,
  });

  return toLocationDto(updated);
}

export async function reactivateLocation(
  actor: AuthUser,
  id: string,
  reason: string
): Promise<WarehouseLocationDto> {
  const current = await prisma.warehouseLocation.findFirst({
    where: {
      id,
      deletedAt: null,
      warehouse: { branch: { companyId: actor.companyId }, deletedAt: null },
    },
  });
  if (!current) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Ubicación no encontrada.', 'LOCATION_NOT_FOUND');
  }

  const actorName = await resolveActorFullName(actor.id);
  const nowIso = new Date().toISOString();
  const nextActivity: LocationActivityEntryDto[] = [
    ...parseActivity(current.activity),
    {
      id: `act-reactivated-${Date.now()}`,
      kind: 'reactivated',
      title: 'Ubicación reactivada',
      description: `${actorName} reactivó la ubicación ${current.code}. Motivo: ${reason.trim()}`,
      actor: actorName,
      createdAt: nowIso,
    },
  ];

  const updated = await prisma.warehouseLocation.update({
    where: { id },
    data: {
      status: 'ACTIVE',
      isActive: true,
      deactivatedById: null,
      deactivatedAt: null,
      deactivationReason: null,
      activity: nextActivity as unknown as Prisma.InputJsonValue,
    },
    include: locationInclude,
  });

  return toLocationDto(updated);
}
