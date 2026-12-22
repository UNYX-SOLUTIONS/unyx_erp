import type { Prisma } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '../../config/database';
import {
  ContificoApiError,
  createContificoWarehouse,
  deleteContificoWarehouse,
  isContificoConfigured,
  listContificoWarehouses,
  resolveContificoWarehouseId,
  updateContificoWarehouse,
  type ContificoSyncMeta,
} from '../../integrations/contifico/contifico-client';
import { ApiError } from '../../utils/api-error';
import { logger } from '../../config/logger';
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
  const code = normalized.slice(0, 30);
  const softDeleted = await prisma.warehouse.findUnique({
    where: { branchId_code: { branchId, code } },
  });
  if (softDeleted) {
    return prisma.warehouse.update({
      where: { id: softDeleted.id },
      data: {
        name: defaults?.name?.trim() || softDeleted.name,
        city: defaults?.city?.trim() || softDeleted.city,
        responsibleUserId: defaults?.responsibleUserId ?? softDeleted.responsibleUserId ?? actorUserId,
        status: 'ACTIVE',
        isActive: true,
        deletedAt: null,
      },
    });
  }

  return prisma.warehouse.create({
    data: {
      branchId,
      createdById: actorUserId,
      responsibleUserId: defaults?.responsibleUserId ?? actorUserId,
      code,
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

  let contificoId: string | undefined;
  let contificoSync: ContificoSyncMeta | undefined;

  if (isContificoConfigured()) {
    try {
      const existingRemote = await listContificoWarehouses(true);
      const match = existingRemote.find(
        (item) => item.codigo.trim().toUpperCase() === normalizedCode
      );
      if (match) {
        contificoId = match.id;
        contificoSync = {
          synced: true,
          status: 'SYNCED',
          externalId: match.id,
          externalCode: match.codigo,
          message: 'Vinculada con bodega existente en Contífico.',
        };
      } else {
        const remote = await createContificoWarehouse({
          codigo: normalizedCode,
          nombre: input.name.trim(),
          venta: true,
          compra: true,
          produccion: false,
        });
        if (remote.id) {
          contificoId = String(remote.id).trim();
        }
        contificoSync = {
          synced: true,
          status: 'SYNCED',
          externalId: contificoId ?? null,
          externalCode: remote.codigo ?? normalizedCode,
          message: 'Bodega creada en Contífico.',
        };
      }
    } catch (error) {
      if (error instanceof ContificoApiError && (error.status === 403 || error.status === 405)) {
        contificoSync = {
          synced: false,
          status: 'SKIPPED',
          message:
            'La API de Contífico solo permite consultar bodegas (GET). Si la bodega es nueva, créala en el portal web de Contífico con el mismo código y pulsa «Sincronizar Contífico».',
        };
      } else {
        const message = error instanceof Error ? error.message : String(error);
        logger.warn({ err: error, code: normalizedCode }, 'Error creando bodega en Contífico');
        contificoSync = {
          synced: false,
          status: 'ERROR',
          message,
        };
      }
    }
  }

  const created = await prisma.$transaction(async (tx) => {
    if (input.isDefault) {
      await tx.warehouse.updateMany({
        where: { branch: { companyId }, deletedAt: null, isDefault: true },
        data: { isDefault: false },
      });
    }

    const softDeleted =
      (contificoId
        ? await tx.warehouse.findUnique({
            where: { id: contificoId },
            select: { id: true },
          })
        : null) ??
      (await tx.warehouse.findFirst({
        where: { branchId, code: normalizedCode, deletedAt: { not: null } },
        select: { id: true },
      }));

    const data = {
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
      deletedAt: null,
    };

    if (softDeleted) {
      return tx.warehouse.update({
        where: { id: softDeleted.id },
        data,
        include: warehouseInclude,
      });
    }

    return tx.warehouse.create({
      data: {
        ...(contificoId ? { id: contificoId } : {}),
        ...data,
      },
      include: warehouseInclude,
    });
  });

  return {
    ...toWarehouseDto(created),
    ...(contificoSync ? { contificoSync } : {}),
  };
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
    const targetBranchId = input.branchId ?? current.branchId;
    const targetCode = normalizedCode ?? current.code;

    if (targetBranchId !== current.branchId || targetCode !== current.code) {
      const softDeletedConflict = await tx.warehouse.findFirst({
        where: {
          branchId: targetBranchId,
          code: targetCode,
          deletedAt: { not: null },
          id: { not: id },
        },
        select: { id: true },
      });
      if (softDeletedConflict) {
        await tx.warehouse.update({
          where: { id: softDeletedConflict.id },
          data: { code: `${targetCode}__DEL_${softDeletedConflict.id.slice(-6)}` },
        });
      }
    }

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

  let contificoSync: ContificoSyncMeta | undefined;
  if (isContificoConfigured() && (input.code !== undefined || input.name !== undefined)) {
    try {
      const remoteId = await resolveContificoWarehouseId({
        id: updated.id,
        code: current.code,
      });
      if (remoteId) {
        const remote = await updateContificoWarehouse(remoteId, {
          ...(normalizedCode !== undefined ? { codigo: updated.code } : {}),
          ...(input.name !== undefined ? { nombre: updated.name } : {}),
        });
        contificoSync = {
          synced: true,
          status: 'SYNCED',
          externalId: remote.id ?? remoteId,
          externalCode: remote.codigo ?? updated.code,
        };
      } else {
        contificoSync = {
          synced: false,
          status: 'SKIPPED',
          message: 'La bodega no existe aún en Contífico.',
        };
      }
    } catch (error) {
      if (error instanceof ContificoApiError && (error.status === 403 || error.status === 405)) {
        contificoSync = {
          synced: false,
          status: 'SKIPPED',
          message:
            'La API de Contífico solo permite consultar bodegas (GET). Si cambiaste nombre o código, refléjalo en el portal web de Contífico y pulsa «Sincronizar Contífico».',
        };
      } else {
        const message = error instanceof Error ? error.message : String(error);
        logger.warn({ err: error, warehouseId: id }, 'Error actualizando bodega en Contífico');
        contificoSync = {
          synced: false,
          status: 'ERROR',
          message,
        };
      }
    }
  }

  return {
    ...toWarehouseDto(updated),
    ...(contificoSync ? { contificoSync } : {}),
  };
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
    select: { id: true, code: true },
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

  if (isContificoConfigured()) {
    try {
      const remoteId = await resolveContificoWarehouseId({
        id: current.id,
        code: current.code,
      });
      if (remoteId) {
        await deleteContificoWarehouse(remoteId);
      }
    } catch (error) {
      logger.warn(
        { err: error, warehouseId: id },
        'No se pudo eliminar la bodega en Contífico (puede tener movimientos)'
      );
    }
  }

  return { id };
}

function normalizeRemoteWarehouseCode(rawCode: string, fallbackId: string): string {
  const cleaned = rawCode
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);
  return cleaned || fallbackId.slice(0, 30);
}

export async function syncWarehousesFromContifico(actor: AuthUser): Promise<{
  fetched: number;
  created: number;
  updated: number;
  items: WarehouseDto[];
}> {
  if (!isContificoConfigured()) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'CONTIFICO_API_KEY no está configurada en el backend.',
      'CONTIFICO_NOT_CONFIGURED'
    );
  }

  const remoteWarehouses = await listContificoWarehouses(true);
  const companyId = actor.companyId;
  const branchId = await resolveBranchId(companyId);

  let created = 0;
  let updated = 0;
  const syncedRows: WarehouseRecord[] = [];

  await prisma.$transaction(async (tx) => {
    for (const remote of remoteWarehouses) {
      const contificoId = String(remote.id).trim();
      if (!contificoId) continue;
      const code = normalizeRemoteWarehouseCode(remote.codigo, contificoId);
      const name = remote.nombre.trim() || code;

      const existing =
        (await tx.warehouse.findUnique({ where: { id: contificoId } })) ??
        (await tx.warehouse.findUnique({
          where: { branchId_code: { branchId, code } },
        }));

      if (existing) {
        const row = await tx.warehouse.update({
          where: { id: existing.id },
          data: {
            code,
            name,
            status: existing.deletedAt ? 'ACTIVE' : existing.status,
            isActive: existing.deletedAt ? true : existing.isActive,
            deletedAt: null,
          },
          include: warehouseInclude,
        });
        syncedRows.push(row);
        updated += 1;
      } else {
        const row = await tx.warehouse.create({
          data: {
            id: contificoId,
            branchId,
            createdById: actor.id,
            code,
            name,
            status: 'ACTIVE',
            isDefault: false,
            isActive: true,
          },
          include: warehouseInclude,
        });
        syncedRows.push(row);
        created += 1;
      }
    }
  });

  return {
    fetched: remoteWarehouses.length,
    created,
    updated,
    items: syncedRows.map(toWarehouseDto),
  };
}
