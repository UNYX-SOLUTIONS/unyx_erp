import type { MovementType, Prisma } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/api-error';
import { resolveActorFullName } from './warehouses-service';

export interface InventoryMovementDto {
  id: string;
  code: string;
  variantId: string;
  variantSku: string;
  productSku?: string;
  productName?: string;
  variantName?: string;
  imageUrl?: string | null;
  category?: string | null;
  type: string;
  reference: string;
  quantity: number;
  warehouseId: string | null;
  responsible: string;
  notes?: string | null;
  reason?: string | null;
  locationCode?: string | null;
  evidenceName?: string | null;
  sourceReference?: string | null;
  orderNumber?: string | null;
  createdAt: string;
  impact?: Record<string, unknown>;
}

export interface InventoryReservationDto {
  id: string;
  orderNumber: string;
  customerName: string;
  variantSku: string;
  productName: string;
  reservedQuantity: number;
  authorizedQuantity: number;
  status: 'PAYMENT_PROCESSING' | 'PREPARATION';
  createdAt: string;
  authorizedAt: string | null;
}

export interface InventoryStateDto {
  distributions: Record<string, Record<string, number>>;
  movements: InventoryMovementDto[];
  reservations: InventoryReservationDto[];
}

function normalizeMovementType(input: string): MovementType {
  if (input === 'INITIAL') return 'IN';
  const allowed: MovementType[] = [
    'IN',
    'OUT',
    'ADJUSTMENT',
    'TRANSFER',
    'RETURN',
    'RESERVATION',
    'AUTHORIZATION',
    'BLOCK',
    'RELEASE',
    'LOCATION_UPDATE',
  ];
  return allowed.includes(input as MovementType) ? (input as MovementType) : 'ADJUSTMENT';
}

export async function getInventoryState(actor: AuthUser): Promise<InventoryStateDto> {
  const companyId = actor.companyId;
  const [stocks, movements, reservations] = await Promise.all([
    prisma.stock.findMany({
      where: { companyId },
      select: {
        warehouseId: true,
        variantId: true,
        variantSku: true,
        productName: true,
        quantity: true,
      },
    }),
    prisma.stockMovement.findMany({
      where: { companyId },
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: {
        createdBy: { select: { firstName: true, lastName: true, email: true } },
      },
    }),
    prisma.stockReservation.findMany({
      where: { companyId, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
      include: {
        orderItem: {
          select: {
            productName: true,
            variantSku: true,
            reservedQty: true,
            authorizedQty: true,
            order: { select: { number: true, customerName: true, status: true } },
          },
        },
      },
    }),
  ]);

  const distributions: Record<string, Record<string, number>> = {};
  for (const row of stocks) {
    const qty = Math.trunc(Number(row.quantity));
    if (qty <= 0) continue;
    const keys = [row.variantSku, row.variantId, row.productName].filter((v): v is string => Boolean(v));
    for (const key of keys) {
      const target = distributions[key] ?? (distributions[key] = {});
      target[row.warehouseId] = (target[row.warehouseId] ?? 0) + qty;
    }
  }

  const mappedMovements: InventoryMovementDto[] = movements.map((mov) => {
    const impactObj = (mov.impact as Record<string, unknown> | null) ?? {};
    const responsible =
      mov.responsibleName ??
      (mov.createdBy
        ? `${mov.createdBy.firstName} ${mov.createdBy.lastName}`.trim() || mov.createdBy.email
        : 'Usuario');

    return {
      id: mov.id,
      code: mov.code ?? `MOV-${mov.id.slice(-4).toUpperCase()}`,
      variantId: mov.variantId ?? mov.variantSku ?? '',
      variantSku: mov.variantSku ?? '',
      productSku: mov.productSku ?? undefined,
      productName: mov.productName ?? undefined,
      variantName: mov.variantName ?? undefined,
      imageUrl: mov.imageUrl,
      category: mov.category,
      type: mov.type === 'IN' ? 'INITIAL' : mov.type,
      reference: mov.reference ?? mov.code ?? '',
      quantity: Math.trunc(Number(mov.quantity)),
      warehouseId: mov.warehouseId,
      responsible,
      notes: mov.notes,
      reason: typeof impactObj.reason === 'string' ? impactObj.reason : null,
      locationCode: typeof impactObj.locationCode === 'string' ? impactObj.locationCode : null,
      evidenceName: typeof impactObj.evidenceName === 'string' ? impactObj.evidenceName : null,
      sourceReference: mov.sourceReference,
      orderNumber: mov.orderNumber,
      createdAt: mov.createdAt.toISOString(),
      impact: mov.impact as Record<string, unknown> | undefined,
    };
  });

  const mappedReservations: InventoryReservationDto[] = reservations.map((res) => ({
    id: res.id,
    orderNumber: res.orderNumber ?? res.orderItem?.order.number ?? '—',
    customerName: res.orderItem?.order.customerName ?? '—',
    variantSku: res.variantSku ?? res.orderItem?.variantSku ?? '',
    productName: res.orderItem?.productName ?? res.variantSku ?? 'Producto',
    reservedQuantity: Number(res.qtyReserved),
    authorizedQuantity: Number(res.orderItem?.authorizedQty ?? 0),
    status: res.orderItem?.order.status === 'PICKING' ? 'PREPARATION' : 'PAYMENT_PROCESSING',
    createdAt: res.createdAt.toISOString(),
    authorizedAt: null,
  }));

  return {
    distributions,
    movements: mappedMovements,
    reservations: mappedReservations,
  };
}

export async function saveVariantDistribution(
  actor: AuthUser,
  variantSku: string,
  input: {
    variantId?: string;
    productName?: string;
    note?: string;
    allocations: Array<{ warehouseId: string; quantity: number }>;
  }
) {
  const companyId = actor.companyId;
  const actorName = await resolveActorFullName(actor.id);

  const localVariant = await prisma.productVariant.findFirst({
    where: { companyId, deletedAt: null, sku: variantSku },
    select: { id: true, productId: true, name: true },
  });

  const totalQty = input.allocations.reduce((sum, a) => sum + Math.max(0, Math.trunc(a.quantity)), 0);

  await prisma.$transaction(async (tx) => {
    // Elimina distribuciones previas de este SKU en la empresa
    await tx.stock.deleteMany({
      where: {
        companyId,
        OR: [
          { variantSku },
          ...(localVariant ? [{ variantId: localVariant.id }] : []),
        ],
      },
    });

    for (const allocation of input.allocations) {
      const qty = Math.max(0, Math.trunc(allocation.quantity));
      if (qty <= 0) continue;
      await tx.stock.create({
        data: {
          companyId,
          productId: localVariant?.productId ?? null,
          variantId: localVariant?.id ?? null,
          variantSku,
          productName: input.variantId || input.productName || localVariant?.name || variantSku,
          warehouseId: allocation.warehouseId,
          updatedById: actor.id,
          quantity: qty,
        },
      });
    }

    const movCount = await tx.stockMovement.count({ where: { companyId } });
    const code = `MOV-${String(movCount + 85).padStart(4, '0')}`;

    await tx.stockMovement.create({
      data: {
        companyId,
        code,
        productId: localVariant?.productId ?? null,
        variantId: localVariant?.id ?? null,
        variantSku,
        productName: input.productName ?? localVariant?.name ?? variantSku,
        warehouseId: input.allocations.length === 1 ? input.allocations[0]?.warehouseId ?? null : null,
        type: 'LOCATION_UPDATE',
        syncStatus: 'ERP',
        origin: 'Módulo de Bodega',
        quantity: totalQty,
        reference: input.note?.trim() || `Distribución ${variantSku}`,
        notes: input.note?.trim() || `Distribución ${variantSku}`,
        responsibleName: actorName,
        createdById: actor.id,
      },
    });
  });

  return getInventoryState(actor);
}

export async function saveVariantLocationDistribution(
  actor: AuthUser,
  variantSku: string,
  input: {
    warehouseId: string;
    productName?: string;
    note?: string;
    locations: Array<{ locationId: string; quantity: number }>;
  }
) {
  const companyId = actor.companyId;
  const actorName = await resolveActorFullName(actor.id);
  const warehouse = await prisma.warehouse.findFirst({
    where: { id: input.warehouseId, companyId, deletedAt: null },
    select: { id: true, code: true, name: true },
  });
  if (!warehouse) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Bodega no encontrada.', 'WAREHOUSE_NOT_FOUND');
  }

  const localVariant = await prisma.productVariant.findFirst({
    where: { companyId, deletedAt: null, sku: variantSku },
    select: { id: true, productId: true, name: true },
  });

  const quantityByLocation = new Map<string, number>();
  for (const row of input.locations) {
    const qty = Math.max(0, Math.trunc(row.quantity));
    quantityByLocation.set(row.locationId, (quantityByLocation.get(row.locationId) ?? 0) + qty);
  }
  const locationIds = Array.from(quantityByLocation.keys());
  const locationRows = locationIds.length
    ? await prisma.warehouseLocation.findMany({
        where: {
          id: { in: locationIds },
          companyId,
          warehouseId: warehouse.id,
          deletedAt: null,
        },
        select: { id: true, code: true, status: true },
      })
    : [];
  if (locationRows.length !== locationIds.length) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Una o más ubicaciones no pertenecen a la bodega seleccionada.',
      'LOCATION_WAREHOUSE_MISMATCH'
    );
  }
  const inactiveLocation = locationRows.find(
    (location) =>
      location.status !== 'ACTIVE' && (quantityByLocation.get(location.id) ?? 0) > 0
  );
  if (inactiveLocation) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      `La ubicación ${inactiveLocation.code} está inactiva.`,
      'LOCATION_INACTIVE'
    );
  }

  const productName = input.productName ?? localVariant?.name ?? variantSku;
  const totalAssigned = Array.from(quantityByLocation.values()).reduce(
    (sum, qty) => sum + qty,
    0
  );

  await prisma.$transaction(async (tx) => {
    const existing = await tx.stock.findMany({
      where: {
        companyId,
        warehouseId: warehouse.id,
        OR: [{ variantSku }, ...(localVariant ? [{ variantId: localVariant.id }] : [])],
      },
    });
    const existingTotal = existing.reduce(
      (sum, row) => sum + Math.max(0, Math.trunc(Number(row.quantity))),
      0
    );
    if (existingTotal > 0 && totalAssigned > existingTotal) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'La cantidad asignada supera el stock de la bodega.',
        'LOCATION_DISTRIBUTION_EXCEEDS_STOCK'
      );
    }

    const existingByLocation = new Map<string, (typeof existing)[number]>();
    for (const row of existing) {
      if (row.locationId) {
        existingByLocation.set(row.locationId, row);
      }
    }
    const unlocatedRows = existing.filter((row) => !row.locationId);
    const unlocatedReserved = unlocatedRows.reduce(
      (sum, row) => sum + Math.max(0, Math.trunc(Number(row.reserved))),
      0
    );
    const unlocatedUnavailable = unlocatedRows.reduce(
      (sum, row) => sum + Math.max(0, Math.trunc(Number(row.unavailable))),
      0
    );

    if (existing.length > 0) {
      await tx.stock.deleteMany({
        where: { id: { in: existing.map((row) => row.id) } },
      });
    }

    const rowsToCreate: Array<{
      locationId: string | null;
      quantity: number;
      reserved: number;
      unavailable: number;
    }> = [];
    for (const locationId of locationIds) {
      const quantity = quantityByLocation.get(locationId) ?? 0;
      if (quantity <= 0) continue;
      const previous = existingByLocation.get(locationId);
      const reserved = previous
        ? Math.min(Math.trunc(Number(previous.reserved)), quantity)
        : 0;
      const unavailable = previous
        ? Math.min(
            Math.trunc(Number(previous.unavailable)),
            Math.max(0, quantity - reserved)
          )
        : 0;
      rowsToCreate.push({ locationId, quantity, reserved, unavailable });
    }
    const remainder = Math.max(0, existingTotal - totalAssigned);
    if (remainder > 0) {
      const reserved = Math.min(unlocatedReserved, remainder);
      const unavailable = Math.min(
        unlocatedUnavailable,
        Math.max(0, remainder - reserved)
      );
      rowsToCreate.push({ locationId: null, quantity: remainder, reserved, unavailable });
    }

    if (rowsToCreate.length > 0) {
      await tx.stock.createMany({
        data: rowsToCreate.map((row) => ({
          companyId,
          productId: localVariant?.productId ?? null,
          variantId: localVariant?.id ?? null,
          variantSku,
          productName,
          warehouseId: warehouse.id,
          locationId: row.locationId,
          updatedById: actor.id,
          quantity: row.quantity,
          reserved: row.reserved,
          unavailable: row.unavailable,
        })),
      });
    }

    if (existingTotal > 0 || totalAssigned > 0) {
      const movCount = await tx.stockMovement.count({ where: { companyId } });
      const code = `MOV-${String(movCount + 85).padStart(4, '0')}`;
      await tx.stockMovement.create({
        data: {
          companyId,
          code,
          productId: localVariant?.productId ?? null,
          variantId: localVariant?.id ?? null,
          variantSku,
          productName,
          variantName: productName,
          warehouseId: warehouse.id,
          type: 'LOCATION_UPDATE',
          syncStatus: 'ERP',
          origin: 'Módulo de Bodega',
          quantity: totalAssigned,
          previousStock: existingTotal,
          newStock: totalAssigned,
          reference: input.note?.trim() || `Distribución de ubicaciones ${variantSku}`,
          notes: input.note?.trim() || `Distribución de ubicaciones ${variantSku}`,
          responsibleName: actorName,
          createdById: actor.id,
          impact: {
            locations: rowsToCreate.map((row) => ({
              locationId: row.locationId,
              quantity: row.quantity,
            })),
          } as Prisma.InputJsonValue,
        },
      });
    }
  });

  return getInventoryState(actor);
}

export async function registerInventoryMovement(
  actor: AuthUser,
  input: {
    variantId: string;
    variantSku: string;
    productSku?: string;
    productName?: string;
    variantName?: string;
    imageUrl?: string | null;
    category?: string | null;
    type: string;
    reference: string;
    quantity: number;
    warehouseId?: string | null;
    notes?: string | null;
    reason?: string | null;
    locationCode?: string | null;
    evidenceName?: string | null;
    sourceReference?: string | null;
    orderNumber?: string | null;
    impact?: Record<string, unknown>;
  }
): Promise<InventoryMovementDto> {
  const companyId = actor.companyId;
  const actorName = await resolveActorFullName(actor.id);
  const prismaType = normalizeMovementType(input.type);

  const localVariant = await prisma.productVariant.findFirst({
    where: { companyId, deletedAt: null, sku: input.variantSku },
    select: { id: true, productId: true, name: true },
  });

  const movCount = await prisma.stockMovement.count({ where: { companyId } });
  const code = `MOV-${String(movCount + 85).padStart(4, '0')}`;

  const created = await prisma.$transaction(async (tx) => {
    const mov = await tx.stockMovement.create({
      data: {
        companyId,
        code,
        productId: localVariant?.productId ?? null,
        variantId: localVariant?.id ?? null,
        productSku: input.productSku ?? null,
        variantSku: input.variantSku,
        productName: input.productName ?? localVariant?.name ?? input.variantSku,
        variantName: input.variantName ?? null,
        imageUrl: input.imageUrl ?? null,
        category: input.category ?? null,
        warehouseId: input.warehouseId ?? null,
        type: prismaType,
        syncStatus: prismaType === 'ADJUSTMENT' ? 'CONTIFICO' : 'ERP',
        origin: 'Módulo de Bodega',
        quantity: input.quantity,
        reference: input.reference,
        sourceReference: input.sourceReference ?? null,
        orderNumber: input.orderNumber ?? null,
        notes: input.notes ?? input.reference,
        responsibleName: actorName,
        createdById: actor.id,
        impact: {
          ...(input.impact ?? {}),
          ...(input.reason ? { reason: input.reason } : {}),
          ...(input.locationCode ? { locationCode: input.locationCode } : {}),
          ...(input.evidenceName ? { evidenceName: input.evidenceName } : {}),
        } as Prisma.InputJsonValue,
      },
    });

    if (input.warehouseId) {
      const existingStock = await tx.stock.findFirst({
        where: { companyId, warehouseId: input.warehouseId, variantSku: input.variantSku },
      });

      const currentQty = existingStock ? Number(existingStock.quantity) : 0;
      const currentUnavailable = existingStock ? Number(existingStock.unavailable) : 0;
      let nextQty = currentQty;
      let nextUnavailable = currentUnavailable;

      if (prismaType === 'ADJUSTMENT' || prismaType === 'IN' || prismaType === 'OUT') {
        nextQty = Math.max(0, currentQty + input.quantity);
      } else if (prismaType === 'BLOCK') {
        nextUnavailable = currentUnavailable + Math.abs(input.quantity);
      } else if (prismaType === 'RELEASE') {
        nextUnavailable = Math.max(0, currentUnavailable - Math.abs(input.quantity));
      }

      if (existingStock) {
        await tx.stock.update({
          where: { id: existingStock.id },
          data: { quantity: nextQty, unavailable: nextUnavailable, updatedById: actor.id },
        });
      } else if (nextQty > 0 || nextUnavailable > 0) {
        await tx.stock.create({
          data: {
            companyId,
            productId: localVariant?.productId ?? null,
            variantId: localVariant?.id ?? null,
            variantSku: input.variantSku,
            productName: input.variantId || input.productName || input.variantSku,
            warehouseId: input.warehouseId,
            updatedById: actor.id,
            quantity: nextQty,
            unavailable: nextUnavailable,
          },
        });
      }
    }

    return mov;
  });

  return {
    id: created.id,
    code: created.code ?? code,
    variantId: input.variantId,
    variantSku: input.variantSku,
    productSku: created.productSku ?? undefined,
    productName: created.productName ?? undefined,
    variantName: created.variantName ?? undefined,
    imageUrl: created.imageUrl,
    category: created.category,
    type: input.type,
    reference: created.reference ?? input.reference,
    quantity: Math.trunc(Number(created.quantity)),
    warehouseId: created.warehouseId,
    responsible: actorName,
    notes: created.notes,
    reason: input.reason ?? null,
    locationCode: input.locationCode ?? null,
    evidenceName: input.evidenceName ?? null,
    sourceReference: created.sourceReference,
    orderNumber: created.orderNumber,
    createdAt: created.createdAt.toISOString(),
    impact: input.impact,
  };
}
