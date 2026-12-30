import type {
  BoxTypeKind,
  Prisma,
  WarehouseLocationStatus,
  WarehouseLocationType,
} from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/api-error';
import {
  resolveActorFullName,
  resolveOrCreateWarehouseByCode,
} from './warehouses-service';

export interface LocationPackageDto {
  id: string;
  code: string;
  kind: BoxTypeKind;
  boxTypeId: string | null;
  boxTypeName: string | null;
  boxTypeCode: string | null;
  boxTypeColor: string | null;
  variantId: string | null;
  variantSku: string | null;
  productName: string | null;
  units: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  volumeM3: number;
  notes: string;
  createdAt: string;
}

export interface BoxTypeDto {
  id: string;
  code: string;
  name: string;
  description: string;
  kind: BoxTypeKind;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  volumeM3: number;
  maxWeightKg: number | null;
  unitsCapacity: number;
  color: string | null;
  isActive: boolean;
  isDefault: boolean;
  sortOrder: number;
  packagesCount: number;
  variantId: string;
  variantSku: string;
  variantName: string;
  productId: string;
  productName: string;
  productSku: string;
  productImageUrl: string | null;
}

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
  widthM: number | null;
  depthM: number | null;
  heightM: number | null;
  maxWeightKg: number | null;
  occupancyLimitPct: number | null;
  packages: LocationPackageDto[];
  products: Array<{
    id: string;
    variantId: string | null;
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
  packages: {
    orderBy: { createdAt: 'asc' as const },
    select: {
      id: true,
      code: true,
      kind: true,
      boxTypeId: true,
      variantId: true,
      variantSku: true,
      productName: true,
      units: true,
      lengthCm: true,
      widthCm: true,
      heightCm: true,
      volumeM3: true,
      notes: true,
      createdAt: true,
      boxType: { select: { name: true, code: true, color: true } },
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
        variantId: stock.variantId ?? null,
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
    widthM: record.widthM !== null ? Number(record.widthM) : null,
    depthM: record.depthM !== null ? Number(record.depthM) : null,
    heightM: record.heightM !== null ? Number(record.heightM) : null,
    maxWeightKg: record.maxWeightKg !== null ? Number(record.maxWeightKg) : null,
    occupancyLimitPct: record.occupancyLimitPct ?? null,
    packages: record.packages.map((pkg) => ({
      id: pkg.id,
      code: pkg.code,
      kind: pkg.kind,
      boxTypeId: pkg.boxTypeId,
      boxTypeName: pkg.boxType?.name ?? null,
      boxTypeCode: pkg.boxType?.code ?? null,
      boxTypeColor: pkg.boxType?.color ?? null,
      variantId: pkg.variantId,
      variantSku: pkg.variantSku,
      productName: pkg.productName,
      units: pkg.units,
      lengthCm: pkg.lengthCm,
      widthCm: pkg.widthCm,
      heightCm: pkg.heightCm,
      volumeM3: Number(pkg.volumeM3),
      notes: pkg.notes ?? '',
      createdAt: pkg.createdAt.toISOString(),
    })),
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
    widthM?: number | null;
    depthM?: number | null;
    heightM?: number | null;
    maxWeightKg?: number | null;
    occupancyLimitPct?: number | null;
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
      widthM: input.widthM ?? null,
      depthM: input.depthM ?? null,
      heightM: input.heightM ?? null,
      maxWeightKg: input.maxWeightKg ?? null,
      occupancyLimitPct: input.occupancyLimitPct ?? null,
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
    widthM?: number | null;
    depthM?: number | null;
    heightM?: number | null;
    maxWeightKg?: number | null;
    occupancyLimitPct?: number | null;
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
      ...(input.widthM !== undefined ? { widthM: input.widthM } : {}),
      ...(input.depthM !== undefined ? { depthM: input.depthM } : {}),
      ...(input.heightM !== undefined ? { heightM: input.heightM } : {}),
      ...(input.maxWeightKg !== undefined ? { maxWeightKg: input.maxWeightKg } : {}),
      ...(input.occupancyLimitPct !== undefined
        ? { occupancyLimitPct: input.occupancyLimitPct }
        : {}),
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

// ==================== DISTRIBUCIÓN (LAYOUT) ====================
export interface RackLevelMetaInput {
  level: string;
  height: number;
  maxWeight: number;
  occupancyLimit: number;
  slots: number;
}

export interface RackMetaInput {
  key: string;
  warehouseCode: string;
  zone: string;
  rack: string;
  name?: string;
  observations?: string;
  status: 'ACTIVE' | 'INACTIVE';
  width: number;
  depth: number;
  levels: RackLevelMetaInput[];
  layout: { x: number; y: number; rotation: number };
}

export interface WarehouseLayoutDto {
  racks: Record<string, RackMetaInput>;
}

function readLayoutRacks(layout: Prisma.JsonValue | null): Record<string, RackMetaInput> {
  if (!layout || typeof layout !== 'object' || Array.isArray(layout)) return {};
  const racks = (layout as { racks?: unknown }).racks;
  if (!racks || typeof racks !== 'object' || Array.isArray(racks)) return {};
  return { ...(racks as Record<string, RackMetaInput>) };
}

export async function getWarehouseLayout(actor: AuthUser): Promise<WarehouseLayoutDto> {
  const rows = await prisma.warehouse.findMany({
    where: { deletedAt: null, branch: { companyId: actor.companyId } },
    select: { layout: true },
  });
  const racks: Record<string, RackMetaInput> = {};
  for (const row of rows) {
    Object.assign(racks, readLayoutRacks(row.layout));
  }
  return { racks };
}

export async function saveWarehouseLayout(
  actor: AuthUser,
  input: { warehouseId?: string; warehouseCode: string; racks: RackMetaInput[] }
): Promise<WarehouseLayoutDto> {
  const normalizedCode = input.warehouseCode.trim().toUpperCase();
  const warehouse = await prisma.warehouse.findFirst({
    where: {
      deletedAt: null,
      branch: { companyId: actor.companyId },
      ...(input.warehouseId ? { id: input.warehouseId } : { code: normalizedCode }),
    },
    select: { id: true, layout: true },
  });
  if (!warehouse) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      `No se encontró la bodega ${normalizedCode}.`,
      'WAREHOUSE_NOT_FOUND'
    );
  }

  const merged = { ...readLayoutRacks(warehouse.layout) };
  for (const rack of input.racks) {
    merged[rack.key] = {
      ...rack,
      warehouseCode: rack.warehouseCode.trim().toUpperCase(),
      name: rack.name?.trim() ?? '',
      observations: rack.observations?.trim() ?? '',
    };
  }

  await prisma.warehouse.update({
    where: { id: warehouse.id },
    data: { layout: { racks: merged } as unknown as Prisma.InputJsonValue },
  });
  return { racks: merged };
}

// ==================== CAJAS POR PRODUCTO ====================
const boxTypeInclude = {
  _count: { select: { packages: true } },
  variant: {
    select: {
      id: true,
      sku: true,
      name: true,
      product: { select: { id: true, sku: true, name: true, imageUrl: true } },
    },
  },
} as const;

type BoxTypeRecord = Prisma.BoxTypeGetPayload<{ include: typeof boxTypeInclude }>;

const BOX_TYPE_PREFIX: Record<BoxTypeKind, string> = {
  BOX: 'CJ',
  STACK: 'AP',
  UNIT: 'UD',
};

const DEFAULT_BOX_TYPE_COLORS: Record<BoxTypeKind, string> = {
  BOX: '#d6a36a',
  STACK: '#a97f52',
  UNIT: '#8da2c0',
};

function computeVolumeM3(lengthCm: number, widthCm: number, heightCm: number): number {
  return Number(((lengthCm * widthCm * heightCm) / 1_000_000).toFixed(4));
}

function toBoxTypeDto(record: BoxTypeRecord): BoxTypeDto {
  return {
    id: record.id,
    code: record.code,
    name: record.name,
    description: record.description ?? '',
    kind: record.kind,
    lengthCm: record.lengthCm,
    widthCm: record.widthCm,
    heightCm: record.heightCm,
    volumeM3: computeVolumeM3(record.lengthCm, record.widthCm, record.heightCm),
    maxWeightKg: record.maxWeightKg !== null ? Number(record.maxWeightKg) : null,
    unitsCapacity: record.unitsCapacity,
    color: record.color,
    isActive: record.isActive,
    isDefault: record.isDefault,
    sortOrder: record.sortOrder,
    packagesCount: record._count.packages,
    variantId: record.variant.id,
    variantSku: record.variant.sku,
    variantName: record.variant.name,
    productId: record.variant.product.id,
    productName: record.variant.product.name,
    productSku: record.variant.product.sku,
    productImageUrl: record.variant.product.imageUrl,
  };
}

async function generateBoxTypeCode(variantId: string, kind: BoxTypeKind): Promise<string> {
  const prefix = BOX_TYPE_PREFIX[kind];
  const rows = await prisma.boxType.findMany({
    where: { variantId, code: { startsWith: `${prefix}-` } },
    select: { code: true },
  });
  let max = 0;
  for (const row of rows) {
    const match = row.code.match(/(\d+)$/);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `${prefix}-${String(max + 1).padStart(2, '0')}`;
}

async function resolveBoxTypeVariant(
  actor: AuthUser,
  input: { variantId?: string; variantSku?: string }
): Promise<{ id: string; sku: string }> {
  let variant: { id: string; sku: string } | null = null;
  if (input.variantId) {
    variant = await prisma.productVariant.findFirst({
      where: { id: input.variantId, companyId: actor.companyId, deletedAt: null },
      select: { id: true, sku: true },
    });
  } else if (input.variantSku) {
    variant = await prisma.productVariant.findFirst({
      where: { sku: input.variantSku, companyId: actor.companyId, deletedAt: null },
      select: { id: true, sku: true },
    });
  }
  if (!variant) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Selecciona un producto válido para configurar la caja.',
      'BOX_TYPE_VARIANT_REQUIRED'
    );
  }
  return variant;
}

export async function listBoxTypes(actor: AuthUser): Promise<BoxTypeDto[]> {
  const rows = await prisma.boxType.findMany({
    where: { companyId: actor.companyId },
    orderBy: [{ isDefault: 'desc' }, { sortOrder: 'asc' }, { name: 'asc' }],
    include: boxTypeInclude,
  });
  return rows.map(toBoxTypeDto);
}

export async function createBoxType(
  actor: AuthUser,
  input: {
    variantId?: string;
    variantSku?: string;
    code?: string;
    name: string;
    description?: string;
    kind: BoxTypeKind;
    lengthCm: number;
    widthCm: number;
    heightCm: number;
    maxWeightKg?: number | null;
    unitsCapacity: number;
    color?: string;
    isActive?: boolean;
    isDefault?: boolean;
    sortOrder?: number;
  }
): Promise<BoxTypeDto> {
  const variant = await resolveBoxTypeVariant(actor, input);
  const code =
    input.code?.trim().toUpperCase() ||
    (await generateBoxTypeCode(variant.id, input.kind));

  const duplicate = await prisma.boxType.findFirst({
    where: { variantId: variant.id, code },
    select: { id: true },
  });
  if (duplicate) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      `Ya existe una caja con el código ${code} para este producto.`,
      'BOX_TYPE_CODE_EXISTS'
    );
  }

  const existingCount = await prisma.boxType.count({
    where: { companyId: actor.companyId, variantId: variant.id },
  });
  const shouldBeDefault = input.isDefault ?? existingCount === 0;
  if (shouldBeDefault) {
    await prisma.boxType.updateMany({
      where: { companyId: actor.companyId, variantId: variant.id, isDefault: true },
      data: { isDefault: false },
    });
  }

  const maxSort = await prisma.boxType.aggregate({
    where: { companyId: actor.companyId, variantId: variant.id },
    _max: { sortOrder: true },
  });
  const created = await prisma.boxType.create({
    data: {
      companyId: actor.companyId,
      variantId: variant.id,
      code,
      name: input.name.trim(),
      description: input.description?.trim() || null,
      kind: input.kind,
      lengthCm: input.lengthCm,
      widthCm: input.widthCm,
      heightCm: input.heightCm,
      maxWeightKg: input.maxWeightKg ?? null,
      unitsCapacity: input.kind === 'UNIT' ? 1 : input.unitsCapacity,
      color: input.color ?? DEFAULT_BOX_TYPE_COLORS[input.kind],
      isActive: input.isActive ?? true,
      isDefault: shouldBeDefault,
      sortOrder: input.sortOrder ?? (maxSort._max.sortOrder ?? 0) + 1,
    },
    include: boxTypeInclude,
  });
  return toBoxTypeDto(created);
}

export async function updateBoxType(
  actor: AuthUser,
  id: string,
  input: {
    code?: string;
    name?: string;
    description?: string;
    kind?: BoxTypeKind;
    lengthCm?: number;
    widthCm?: number;
    heightCm?: number;
    maxWeightKg?: number | null;
    unitsCapacity?: number;
    color?: string;
    isActive?: boolean;
    isDefault?: boolean;
    sortOrder?: number;
  }
): Promise<BoxTypeDto> {
  const existing = await prisma.boxType.findFirst({
    where: { id, companyId: actor.companyId },
    select: { id: true, code: true, variantId: true },
  });
  if (!existing) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Caja del producto no encontrada.', 'BOX_TYPE_NOT_FOUND');
  }
  const nextCode = input.code?.trim().toUpperCase();
  if (nextCode && nextCode !== existing.code) {
    const duplicate = await prisma.boxType.findFirst({
      where: { variantId: existing.variantId, code: nextCode, id: { not: id } },
      select: { id: true },
    });
    if (duplicate) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        `Ya existe una caja con el código ${nextCode} para este producto.`,
        'BOX_TYPE_CODE_EXISTS'
      );
    }
  }
  if (input.isDefault === true) {
    await prisma.boxType.updateMany({
      where: {
        companyId: actor.companyId,
        variantId: existing.variantId,
        isDefault: true,
        id: { not: id },
      },
      data: { isDefault: false },
    });
  }
  const nextKind = input.kind;
  const updated = await prisma.boxType.update({
    where: { id },
    data: {
      ...(nextCode ? { code: nextCode } : {}),
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.description !== undefined ? { description: input.description.trim() || null } : {}),
      ...(nextKind !== undefined ? { kind: nextKind } : {}),
      ...(input.lengthCm !== undefined ? { lengthCm: input.lengthCm } : {}),
      ...(input.widthCm !== undefined ? { widthCm: input.widthCm } : {}),
      ...(input.heightCm !== undefined ? { heightCm: input.heightCm } : {}),
      ...(input.maxWeightKg !== undefined ? { maxWeightKg: input.maxWeightKg } : {}),
      ...(input.unitsCapacity !== undefined
        ? { unitsCapacity: nextKind === 'UNIT' ? 1 : input.unitsCapacity }
        : {}),
      ...(input.color !== undefined ? { color: input.color || null } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    },
    include: boxTypeInclude,
  });
  return toBoxTypeDto(updated);
}

export async function deleteBoxType(actor: AuthUser, id: string): Promise<{ id: string }> {
  const existing = await prisma.boxType.findFirst({
    where: { id, companyId: actor.companyId },
    select: {
      id: true,
      variantId: true,
      isDefault: true,
      _count: { select: { packages: true } },
    },
  });
  if (!existing) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Caja del producto no encontrada.', 'BOX_TYPE_NOT_FOUND');
  }
  if (existing._count.packages > 0) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      'No se puede eliminar una caja que está en uso en ubicaciones.',
      'BOX_TYPE_IN_USE'
    );
  }
  await prisma.boxType.delete({ where: { id } });
  if (existing.isDefault) {
    const nextDefault = await prisma.boxType.findFirst({
      where: { companyId: actor.companyId, variantId: existing.variantId },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { id: true },
    });
    if (nextDefault) {
      await prisma.boxType.update({
        where: { id: nextDefault.id },
        data: { isDefault: true },
      });
    }
  }
  return { id };
}
// ==================== PAQUETES / EMBALAJES EN UBICACIÓN ====================
async function getLocationRecordOrThrow(actor: AuthUser, id: string): Promise<LocationRecord> {
  const record = await prisma.warehouseLocation.findFirst({
    where: {
      id,
      deletedAt: null,
      warehouse: { branch: { companyId: actor.companyId }, deletedAt: null },
    },
    include: locationInclude,
  });
  if (!record) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Ubicación no encontrada.', 'LOCATION_NOT_FOUND');
  }
  return record;
}

function packageMatchesVariant(
  pkg: { variantId: string | null; variantSku: string | null },
  variant: { id: string; sku: string }
): boolean {
  if (pkg.variantId && pkg.variantId === variant.id) return true;
  return Boolean(pkg.variantSku && pkg.variantSku === variant.sku);
}

async function getLocationStockUnits(
  actor: AuthUser,
  locationId: string,
  variant: { id: string; sku: string }
): Promise<number> {
  const stocks = await prisma.stock.findMany({
    where: {
      companyId: actor.companyId,
      locationId,
      OR: [{ variantId: variant.id }, { variantSku: variant.sku }],
    },
    select: { quantity: true },
  });
  return stocks.reduce((sum, stock) => sum + Math.trunc(Number(stock.quantity)), 0);
}

function nextPackageCode(existingCodes: string[], kind: BoxTypeKind): string {
  const prefix = BOX_TYPE_PREFIX[kind];
  const taken = new Set(existingCodes.map((code) => code.toUpperCase()));
  let max = 0;
  for (const code of existingCodes) {
    const match = code.match(new RegExp(`^${prefix}-(\\d+)$`, 'i'));
    if (match) max = Math.max(max, Number(match[1]));
  }
  let next = max + 1;
  let candidate = `${prefix}-${String(next).padStart(5, '0')}`;
  while (taken.has(candidate)) {
    next += 1;
    candidate = `${prefix}-${String(next).padStart(5, '0')}`;
  }
  return candidate;
}

export async function addLocationPackage(
  actor: AuthUser,
  locationId: string,
  input: {
    variantId?: string;
    variantSku?: string;
    productName?: string;
    boxTypeId: string;
    code?: string;
    units: number;
    lengthCm?: number;
    widthCm?: number;
    heightCm?: number;
    notes?: string;
  }
): Promise<WarehouseLocationDto> {
  const record = await getLocationRecordOrThrow(actor, locationId);
  const boxType = await prisma.boxType.findFirst({
    where: { id: input.boxTypeId, companyId: actor.companyId },
  });
  if (!boxType) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Caja del producto no encontrada.', 'BOX_TYPE_NOT_FOUND');
  }
  if (!boxType.isActive) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'La caja seleccionada está inactiva.',
      'BOX_TYPE_INACTIVE'
    );
  }

  let variant: { id: string; sku: string; name: string } | null = null;
  if (input.variantId) {
    variant = await prisma.productVariant.findFirst({
      where: { id: input.variantId, companyId: actor.companyId, deletedAt: null },
      select: { id: true, sku: true, name: true },
    });
  } else if (input.variantSku) {
    variant = await prisma.productVariant.findFirst({
      where: { sku: input.variantSku, companyId: actor.companyId, deletedAt: null },
      select: { id: true, sku: true, name: true },
    });
  }
  if (!variant) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Selecciona un producto válido para empaquetar.',
      'PACKAGE_VARIANT_REQUIRED'
    );
  }
  if (boxType.variantId !== variant.id) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'La caja seleccionada no corresponde al producto indicado.',
      'BOX_TYPE_VARIANT_MISMATCH'
    );
  }

  const physicalUnits = await getLocationStockUnits(actor, record.id, variant);
  if (physicalUnits <= 0) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'No hay existencias de este producto en la ubicación.',
      'PACKAGE_NO_STOCK'
    );
  }
  const packedUnits = record.packages
    .filter((pkg) => packageMatchesVariant(pkg, variant!))
    .reduce((sum, pkg) => sum + pkg.units, 0);
  const remaining = Math.max(0, physicalUnits - packedUnits);
  if (input.units > remaining) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      `Solo hay ${remaining} ${remaining === 1 ? 'unidad disponible' : 'unidades disponibles'} sin empaquetar de este producto en la ubicación.`,
      'PACKAGE_EXCEEDS_STOCK'
    );
  }

  let packageCode = input.code?.trim().toUpperCase();
  if (packageCode) {
    const duplicate = record.packages.some(
      (pkg) => pkg.code.toUpperCase() === packageCode
    );
    if (duplicate) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        `El código ${packageCode} ya existe en esta ubicación.`,
        'PACKAGE_CODE_EXISTS'
      );
    }
  } else {
    packageCode = nextPackageCode(
      record.packages.map((pkg) => pkg.code),
      boxType.kind
    );
  }

  const lengthCm = input.lengthCm ?? boxType.lengthCm;
  const widthCm = input.widthCm ?? boxType.widthCm;
  const heightCm = input.heightCm ?? boxType.heightCm;

  await prisma.locationPackage.create({
    data: {
      locationId: record.id,
      boxTypeId: boxType.id,
      variantId: variant.id,
      variantSku: variant.sku,
      productName: input.productName?.trim() || variant.name || null,
      code: packageCode,
      kind: boxType.kind,
      units: input.units,
      lengthCm,
      widthCm,
      heightCm,
      volumeM3: computeVolumeM3(lengthCm, widthCm, heightCm),
      notes: input.notes?.trim() || null,
    },
  });

  return toLocationDto(await getLocationRecordOrThrow(actor, record.id));
}

export async function updateLocationPackage(
  actor: AuthUser,
  locationId: string,
  packageId: string,
  input: {
    units?: number;
    lengthCm?: number;
    widthCm?: number;
    heightCm?: number;
    notes?: string | null;
  }
): Promise<WarehouseLocationDto> {
  const record = await getLocationRecordOrThrow(actor, locationId);
  const pkg = record.packages.find((candidate) => candidate.id === packageId);
  if (!pkg) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Paquete no encontrado.', 'PACKAGE_NOT_FOUND');
  }

  if (input.units !== undefined) {
    let variant: { id: string; sku: string } | null = null;
    if (pkg.variantId) {
      variant = await prisma.productVariant.findFirst({
        where: { id: pkg.variantId, companyId: actor.companyId },
        select: { id: true, sku: true },
      });
    } else if (pkg.variantSku) {
      variant = await prisma.productVariant.findFirst({
        where: { sku: pkg.variantSku, companyId: actor.companyId },
        select: { id: true, sku: true },
      });
    }
    if (variant) {
      const physicalUnits = await getLocationStockUnits(actor, record.id, variant);
      const otherPacked = record.packages
        .filter((other) => other.id !== pkg.id && packageMatchesVariant(other, variant!))
        .reduce((sum, other) => sum + other.units, 0);
      const remaining = Math.max(0, physicalUnits - otherPacked);
      if (input.units > remaining) {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          `Solo hay ${remaining} ${remaining === 1 ? 'unidad disponible' : 'unidades disponibles'} para este producto en la ubicación.`,
          'PACKAGE_EXCEEDS_STOCK'
        );
      }
    }
  }

  const dimsChanged =
    input.lengthCm !== undefined ||
    input.widthCm !== undefined ||
    input.heightCm !== undefined;
  const nextLength = input.lengthCm ?? pkg.lengthCm;
  const nextWidth = input.widthCm ?? pkg.widthCm;
  const nextHeight = input.heightCm ?? pkg.heightCm;

  await prisma.locationPackage.update({
    where: { id: pkg.id },
    data: {
      ...(input.units !== undefined ? { units: input.units } : {}),
      ...(dimsChanged
        ? {
            lengthCm: nextLength,
            widthCm: nextWidth,
            heightCm: nextHeight,
            volumeM3: computeVolumeM3(nextLength, nextWidth, nextHeight),
          }
        : {}),
      ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
    },
  });

  return toLocationDto(await getLocationRecordOrThrow(actor, record.id));
}

export async function deleteLocationPackage(
  actor: AuthUser,
  locationId: string,
  packageId: string
): Promise<WarehouseLocationDto> {
  const record = await getLocationRecordOrThrow(actor, locationId);
  const pkg = record.packages.find((candidate) => candidate.id === packageId);
  if (!pkg) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Paquete no encontrado.', 'PACKAGE_NOT_FOUND');
  }
  await prisma.locationPackage.delete({ where: { id: pkg.id } });
  return toLocationDto(await getLocationRecordOrThrow(actor, record.id));
}
