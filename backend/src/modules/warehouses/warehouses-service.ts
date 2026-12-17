import type { Prisma } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/api-error';
import { getPagination } from '../../utils/pagination';
import type {
  WarehouseDto,
  WarehouseListResult,
  WarehouseOptionsDto,
  WarehouseStatusValue,
  WarehouseSummaryDto,
} from './types/warehouses.types';

const warehouseInclude = {
  branch: {
    select: {
      id: true,
      companyId: true,
      code: true,
      name: true,
    },
  },
  responsibleUser: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
    },
  },
} as const;

type WarehouseRecord = Prisma.WarehouseGetPayload<{ include: typeof warehouseInclude }>;

function toWarehouseDto(record: WarehouseRecord): WarehouseDto {
  const capacityM2 = Number(record.capacityM2);
  const occupiedM2 = Number(record.occupiedM2);
  const occupancyPercent =
    capacityM2 > 0 ? Math.min(100, Math.round((occupiedM2 / capacityM2) * 100)) : 0;

  return {
    id: record.id,
    companyId: record.branch.companyId,
    branchId: record.branchId,
    responsibleUserId: record.responsibleUserId,
    code: record.code,
    name: record.name,
    description: record.description,
    city: record.city,
    address: record.address,
    phone: record.phone,
    email: record.email,
    capacityM2,
    occupiedM2,
    occupancyPercent,
    zonesCount: record.zonesCount,
    status: record.status as WarehouseStatusValue,
    isDefault: record.isDefault,
    isActive: record.isActive,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    branch: record.branch,
    responsibleUser: record.responsibleUser,
  };
}

async function computeSummary(companyId: string): Promise<WarehouseSummaryDto> {
  const all = await prisma.warehouse.findMany({
    where: { branch: { companyId }, deletedAt: null },
    select: {
      status: true,
      city: true,
      capacityM2: true,
      occupiedM2: true,
      zonesCount: true,
    },
  });

  let activeCount = 0;
  let maintenanceCount = 0;
  let inactiveCount = 0;
  let totalCapacityM2 = 0;
  let totalOccupiedM2 = 0;
  let totalZones = 0;
  const citySet = new Set<string>();

  for (const row of all) {
    if (row.status === 'ACTIVE') {
      activeCount += 1;
      if (row.city && row.city.trim()) {
        citySet.add(row.city.trim());
      }
      totalZones += row.zonesCount;
    } else if (row.status === 'MAINTENANCE') {
      maintenanceCount += 1;
    } else {
      inactiveCount += 1;
    }
    totalCapacityM2 += Number(row.capacityM2);
    totalOccupiedM2 += Number(row.occupiedM2);
  }

  const utilizationPercent =
    totalCapacityM2 > 0
      ? Math.min(100, Math.round((totalOccupiedM2 / totalCapacityM2) * 100))
      : 0;

  const cities = Array.from(
    new Set(all.map((row) => row.city?.trim()).filter((value): value is string => Boolean(value)))
  ).sort((a, b) => a.localeCompare(b));

  return {
    total: all.length,
    activeCount,
    maintenanceCount,
    inactiveCount,
    connectedCities: citySet.size,
    cities,
    totalCapacityM2,
    totalOccupiedM2,
    utilizationPercent,
    totalZones,
  };
}

async function resolveBranchId(companyId: string, requestedBranchId?: string): Promise<string> {
  if (requestedBranchId) {
    const branch = await prisma.branch.findFirst({
      where: { id: requestedBranchId, companyId, deletedAt: null },
      select: { id: true },
    });
    if (!branch) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'La sucursal seleccionada no pertenece a la empresa.',
        'WAREHOUSE_BRANCH_NOT_FOUND'
      );
    }
    return branch.id;
  }

  const defaultBranch = await prisma.branch.findFirst({
    where: { companyId, deletedAt: null, isActive: true },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  if (defaultBranch) {
    return defaultBranch.id;
  }

  // Crea una sucursal principal si la empresa aún no tiene ninguna
  const created = await prisma.branch.create({
    data: {
      companyId,
      code: 'SUC-01',
      name: 'Sede Central',
      isActive: true,
    },
    select: { id: true },
  });
  return created.id;
}

async function assertResponsibleUser(
  companyId: string,
  responsibleUserId?: string | null
): Promise<void> {
  if (!responsibleUserId) {
    return;
  }
  const user = await prisma.user.findFirst({
    where: { id: responsibleUserId, companyId, deletedAt: null, isActive: true },
    select: { id: true },
  });
  if (!user) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'El usuario responsable no existe o no está activo en la empresa.',
      'WAREHOUSE_USER_NOT_FOUND'
    );
  }
}

export async function listWarehouses(
  actor: AuthUser,
  filters: {
    page?: number;
    limit?: number;
    search?: string;
    city?: string;
    status?: WarehouseStatusValue;
  }
): Promise<WarehouseListResult> {
  const companyId = actor.companyId;
  const { skip, take, page, limit } = getPagination({
    page: filters.page,
    limit: filters.limit,
  });

  const where: Prisma.WarehouseWhereInput = {
    branch: { companyId },
    deletedAt: null,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.city ? { city: { equals: filters.city, mode: 'insensitive' } } : {}),
    ...(filters.search
      ? {
          OR: [
            { code: { contains: filters.search, mode: 'insensitive' } },
            { name: { contains: filters.search, mode: 'insensitive' } },
            { city: { contains: filters.search, mode: 'insensitive' } },
            { address: { contains: filters.search, mode: 'insensitive' } },
            { branch: { name: { contains: filters.search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };

  const [total, rows, summary] = await Promise.all([
    prisma.warehouse.count({ where }),
    prisma.warehouse.findMany({
      where,
      skip,
      take,
      orderBy: [{ isDefault: 'desc' }, { code: 'asc' }],
      include: warehouseInclude,
    }),
    computeSummary(companyId),
  ]);

  return {
    items: rows.map(toWarehouseDto),
    summary,
    total,
    page,
    limit,
  };
}

export async function getWarehouseOptions(actor: AuthUser): Promise<WarehouseOptionsDto> {
  const companyId = actor.companyId;
  const [branches, users] = await Promise.all([
    prisma.branch.findMany({
      where: { companyId, deletedAt: null, isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, code: true, name: true },
    }),
    prisma.user.findMany({
      where: { companyId, deletedAt: null, isActive: true },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      select: { id: true, firstName: true, lastName: true, email: true },
    }),
  ]);

  return { branches, users };
}

export async function getWarehouseById(actor: AuthUser, id: string): Promise<WarehouseDto> {
  const record = await prisma.warehouse.findFirst({
    where: { id, branch: { companyId: actor.companyId }, deletedAt: null },
    include: warehouseInclude,
  });
  if (!record) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Bodega no encontrada.', 'WAREHOUSE_NOT_FOUND');
  }
  return toWarehouseDto(record);
}

export async function resolveActorFullName(userId: string): Promise<string> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { firstName: true, lastName: true, email: true },
  });
  if (!user) return 'Usuario';
  const full = `${user.firstName} ${user.lastName}`.trim();
  return full || user.email || 'Usuario';
}

export async function resolveOrCreateWarehouseByCode(
  companyId: string,
  actorUserId: string,
  codeOrId: string,
  defaults?: { city?: string; name?: string; responsibleUserId?: string | null }
) {
  const normalized = codeOrId.trim().toUpperCase();
  const existing = await prisma.warehouse.findFirst({
    where: {
      branch: { companyId },
      deletedAt: null,
      OR: [{ id: codeOrId }, { code: normalized }],
    },
  });
  if (existing) {
    return existing;
  }

  const branchId = await resolveBranchId(companyId);
  return prisma.warehouse.create({
    data: {
      branchId,
      createdById: actorUserId,
      responsibleUserId: defaults?.responsibleUserId ?? actorUserId,
      code: normalized.slice(0, 30),
      name: defaults?.name?.trim() || `Bodega ${defaults?.city || normalized}`,
      city: defaults?.city?.trim() || null,
      status: 'ACTIVE',
      isDefault: false,
      isActive: true,
    },
  });
}

export async function createWarehouse(
  actor: AuthUser,
  input: {
    code: string;
    name: string;
    branchId?: string;
    responsibleUserId?: string | null;
    description?: string | null;
    city?: string | null;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
    capacityM2: number;
    occupiedM2: number;
    zonesCount: number;
    status: WarehouseStatusValue;
    isDefault: boolean;
  }
): Promise<WarehouseDto> {
  const companyId = actor.companyId;
  const normalizedCode = input.code.trim().toUpperCase();

  const existing = await prisma.warehouse.findFirst({
    where: { branch: { companyId }, code: normalizedCode, deletedAt: null },
    select: { id: true },
  });
  if (existing) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      `Ya existe una bodega con el código ${normalizedCode}.`,
      'WAREHOUSE_CODE_EXISTS'
    );
  }

  const [branchId] = await Promise.all([
    resolveBranchId(companyId, input.branchId),
    assertResponsibleUser(companyId, input.responsibleUserId),
  ]);

  const created = await prisma.$transaction(async (tx) => {
    if (input.isDefault) {
      await tx.warehouse.updateMany({
        where: { branch: { companyId }, deletedAt: null, isDefault: true },
        data: { isDefault: false },
      });
    }

    return tx.warehouse.create({
      data: {
        branchId,
        responsibleUserId: input.responsibleUserId ?? null,
        createdById: actor.id,
        code: normalizedCode,
        name: input.name.trim(),
        description: input.description ?? null,
        city: input.city ?? null,
        address: input.address ?? null,
        phone: input.phone ?? null,
        email: input.email ?? null,
        capacityM2: input.capacityM2,
        occupiedM2: input.occupiedM2,
        zonesCount: input.zonesCount,
        status: input.status,
        isDefault: input.isDefault,
        isActive: input.status === 'ACTIVE',
      },
      include: warehouseInclude,
    });
  });

  return toWarehouseDto(created);
}

export async function updateWarehouse(
  actor: AuthUser,
  id: string,
  input: {
    code?: string;
    name?: string;
    branchId?: string;
    responsibleUserId?: string | null;
    description?: string | null;
    city?: string | null;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
    capacityM2?: number;
    occupiedM2?: number;
    zonesCount?: number;
    status?: WarehouseStatusValue;
    isDefault?: boolean;
  }
): Promise<WarehouseDto> {
  const companyId = actor.companyId;
  const current = await prisma.warehouse.findFirst({
    where: { id, branch: { companyId }, deletedAt: null },
  });
  if (!current) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Bodega no encontrada.', 'WAREHOUSE_NOT_FOUND');
  }

  const normalizedCode = input.code ? input.code.trim().toUpperCase() : undefined;
  if (normalizedCode && normalizedCode !== current.code) {
    const duplicate = await prisma.warehouse.findFirst({
      where: { branch: { companyId }, code: normalizedCode, deletedAt: null, id: { not: id } },
      select: { id: true },
    });
    if (duplicate) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        `Ya existe una bodega con el código ${normalizedCode}.`,
        'WAREHOUSE_CODE_EXISTS'
      );
    }
  }

  const nextCapacity = input.capacityM2 ?? Number(current.capacityM2);
  const nextOccupied = input.occupiedM2 ?? Number(current.occupiedM2);
  if (nextCapacity > 0 && nextOccupied > nextCapacity) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'El área ocupada no puede superar la capacidad total.',
      'WAREHOUSE_CAPACITY_EXCEEDED'
    );
  }

  if (input.branchId) {
    await resolveBranchId(companyId, input.branchId);
  }
  if (input.responsibleUserId !== undefined) {
    await assertResponsibleUser(companyId, input.responsibleUserId);
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (input.isDefault) {
      await tx.warehouse.updateMany({
        where: { branch: { companyId }, deletedAt: null, isDefault: true, id: { not: id } },
        data: { isDefault: false },
      });
    }

    return tx.warehouse.update({
      where: { id },
      data: {
        ...(normalizedCode !== undefined ? { code: normalizedCode } : {}),
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.branchId !== undefined ? { branchId: input.branchId } : {}),
        ...(input.responsibleUserId !== undefined
          ? { responsibleUserId: input.responsibleUserId }
          : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.city !== undefined ? { city: input.city } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.capacityM2 !== undefined ? { capacityM2: input.capacityM2 } : {}),
        ...(input.occupiedM2 !== undefined ? { occupiedM2: input.occupiedM2 } : {}),
        ...(input.zonesCount !== undefined ? { zonesCount: input.zonesCount } : {}),
        ...(input.status !== undefined
          ? { status: input.status, isActive: input.status === 'ACTIVE' }
          : {}),
        ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
      },
      include: warehouseInclude,
    });
  });

  return toWarehouseDto(updated);
}

export async function updateWarehouseStatus(
  actor: AuthUser,
  id: string,
  status: WarehouseStatusValue
): Promise<WarehouseDto> {
  return updateWarehouse(actor, id, { status });
}

export async function deleteWarehouse(actor: AuthUser, id: string): Promise<{ id: string }> {
  const current = await prisma.warehouse.findFirst({
    where: { id, branch: { companyId: actor.companyId }, deletedAt: null },
    select: { id: true },
  });
  if (!current) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Bodega no encontrada.', 'WAREHOUSE_NOT_FOUND');
  }

  await prisma.warehouse.update({
    where: { id },
    data: {
      deletedAt: new Date(),
      isActive: false,
      status: 'INACTIVE',
      isDefault: false,
    },
  });

  return { id };
}
