import type { MovementType, Prisma } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '../../config/database';
import {
  createContificoInventoryMovement,
  ensureVariantContificoProduct,
  findContificoProductByCode,
  formatContificoDate,
  getContificoProductStock,
  isContificoConfigured,
  listContificoWarehouses,
  resolveContificoPosToken,
  resolveContificoWarehouseId,
  resolveVariantContificoProduct,
  type ContificoSyncMeta,
} from '../../integrations/contifico/contifico-client';
import { ApiError } from '../../utils/api-error';
import { logger } from '../../config/logger';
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
  syncStatus?: 'CONTIFICO' | 'ERP';
  contificoSync?: ContificoSyncMeta;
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
  unavailable: Record<string, Record<string, number>>;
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
  const [stocks, movements, reservations, reservedOrderItems] = await Promise.all([
    prisma.stock.findMany({
      where: { companyId },
      select: {
        warehouseId: true,
        variantId: true,
        variantSku: true,
        productName: true,
        quantity: true,
        reserved: true,
        unavailable: true,
      },
    }),
    prisma.stockMovement.findMany({
      where: { companyId },
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: {
        createdBy: { select: { firstName: true, lastName: true, email: true } },
        variant: { select: { imageUrl: true } },
        product: { select: { thumbnailUrl: true, imageUrl: true } },
      },
    }),
    prisma.stockReservation.findMany({
      where: { companyId, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
      include: {
        orderItem: {
          select: {
            id: true,
            productName: true,
            variantSku: true,
            reservedQty: true,
            authorizedQty: true,
            order: {
              select: {
                number: true,
                customerName: true,
                status: true,
                deletedAt: true,
                archivedAt: true,
              },
            },
          },
        },
      },
    }),
    prisma.orderItem.findMany({
      where: {
        order: {
          companyId,
          deletedAt: null,
          archivedAt: null,
          status: { in: ['RESERVED', 'PICKING'] },
        },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        productName: true,
        variantSku: true,
        quantity: true,
        reservedQty: true,
        authorizedQty: true,
        createdAt: true,
        order: {
          select: {
            number: true,
            customerName: true,
            status: true,
          },
        },
      },
    }),
  ]);

  const distributions: Record<string, Record<string, number>> = {};
  const unavailable: Record<string, Record<string, number>> = {};
  for (const row of stocks) {
    const qty = Math.trunc(Number(row.quantity));
    const unavail = Math.trunc(Number(row.unavailable));
    if (qty > 0) {
      const keys = [row.variantSku, row.variantId, row.productName].filter(
        (v): v is string => Boolean(v)
      );
      for (const key of keys) {
        const target = distributions[key] ?? (distributions[key] = {});
        target[row.warehouseId] = (target[row.warehouseId] ?? 0) + qty;
      }
    }
    if (unavail > 0) {
      const unavailKeys = [row.variantSku, row.variantId].filter(
        (v): v is string => Boolean(v)
      );
      for (const key of unavailKeys) {
        const target = unavailable[key] ?? (unavailable[key] = {});
        target[row.warehouseId] = (target[row.warehouseId] ?? 0) + unavail;
      }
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
      imageUrl:
        mov.imageUrl ??
        mov.variant?.imageUrl ??
        mov.product?.thumbnailUrl ??
        mov.product?.imageUrl ??
        null,
      category: mov.category,
      type: mov.type,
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
      syncStatus: mov.syncStatus === 'CONTIFICO' ? 'CONTIFICO' : 'ERP',
    };
  });

  const activeReservationOrderItemIds = new Set<string>();
  const mappedReservations: InventoryReservationDto[] = [];

  for (const res of reservations) {
    if (
      res.orderItem?.order &&
      (res.orderItem.order.deletedAt !== null ||
        res.orderItem.order.archivedAt !== null ||
        res.orderItem.order.status === 'CANCELLED' ||
        res.orderItem.order.status === 'DISPATCHED' ||
        res.orderItem.order.status === 'DELIVERED')
    ) {
      continue;
    }

    if (res.orderItem?.id) {
      activeReservationOrderItemIds.add(res.orderItem.id);
    }

    mappedReservations.push({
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
    });
  }

  // Respaldo para pedidos en RESERVED/PICKING creados antes de persistir stock_reservations.
  for (const item of reservedOrderItems) {
    if (activeReservationOrderItemIds.has(item.id)) {
      continue;
    }
    const qty = Math.max(0, Number(item.reservedQty) || Number(item.quantity));
    if (qty <= 0) {
      continue;
    }
    mappedReservations.push({
      id: `order-item-${item.id}`,
      orderNumber: item.order.number,
      customerName: item.order.customerName,
      variantSku: item.variantSku,
      productName: item.productName,
      reservedQuantity: qty,
      authorizedQuantity: Number(item.authorizedQty),
      status: item.order.status === 'PICKING' ? 'PREPARATION' : 'PAYMENT_PROCESSING',
      createdAt: item.createdAt.toISOString(),
      authorizedAt: null,
    });
  }

  return {
    distributions,
    unavailable,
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
    select: {
      id: true,
      productId: true,
      name: true,
      stock: true,
      price: true,
      costPrice: true,
      taxRate: true,
      customFields: true,
    },
  });

  const previousStocks = await prisma.stock.findMany({
    where: {
      companyId,
      OR: [
        { variantSku },
        ...(localVariant ? [{ variantId: localVariant.id }] : []),
      ],
    },
    select: { warehouseId: true, quantity: true },
  });
  const previousQtyByWarehouse = new Map<string, number>();
  for (const row of previousStocks) {
    previousQtyByWarehouse.set(
      row.warehouseId,
      (previousQtyByWarehouse.get(row.warehouseId) ?? 0) + Math.trunc(Number(row.quantity))
    );
  }

  const totalQty = input.allocations.reduce((sum, a) => sum + Math.max(0, Math.trunc(a.quantity)), 0);

  const createdMovement = await prisma.$transaction(async (tx) => {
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

    return tx.stockMovement.create({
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

  if (isContificoConfigured() && localVariant) {
    try {
      const newQtyByWarehouse = new Map<string, number>();
      for (const allocation of input.allocations) {
        const qty = Math.max(0, Math.trunc(allocation.quantity));
        newQtyByWarehouse.set(
          allocation.warehouseId,
          (newQtyByWarehouse.get(allocation.warehouseId) ?? 0) + qty
        );
      }
      const allWhIds = new Set([
        ...Array.from(previousQtyByWarehouse.keys()),
        ...Array.from(newQtyByWarehouse.keys()),
      ]);
      const negatives: Array<{ warehouseId: string; qty: number }> = [];
      const positives: Array<{ warehouseId: string; qty: number }> = [];
      for (const whId of Array.from(allWhIds)) {
        const delta = (newQtyByWarehouse.get(whId) ?? 0) - (previousQtyByWarehouse.get(whId) ?? 0);
        if (delta < 0) negatives.push({ warehouseId: whId, qty: Math.abs(delta) });
        if (delta > 0) positives.push({ warehouseId: whId, qty: delta });
      }

      if (negatives.length > 0 || positives.length > 0) {
        const ensured = await ensureVariantContificoProduct({
          id: localVariant.id,
          sku: variantSku,
          name: input.productName ?? localVariant.name ?? variantSku,
          price: Number(localVariant.price ?? localVariant.costPrice ?? 0),
          taxRate: Number(localVariant.taxRate ?? 15),
          customFields: localVariant.customFields,
        });

        if (ensured.contificoProductId) {
          const whRows = await prisma.warehouse.findMany({
            where: { id: { in: Array.from(allWhIds) }, branch: { companyId } },
            select: { id: true, code: true },
          });
          const whById = new Map(whRows.map((w) => [w.id, w]));
          const posToken = await resolveContificoPosToken();
          const unitPrice = Number(localVariant.price ?? localVariant.costPrice ?? 0);
          let syncedAny = false;

          let negIdx = 0;
          let posIdx = 0;
          while (negIdx < negatives.length && posIdx < positives.length) {
            const from = negatives[negIdx]!;
            const to = positives[posIdx]!;
            const moveQty = Math.min(from.qty, to.qty);
            const fromWh = whById.get(from.warehouseId);
            const toWh = whById.get(to.warehouseId);
            if (fromWh && toWh && moveQty > 0) {
              const [fromRemote, toRemote] = await Promise.all([
                resolveContificoWarehouseId(fromWh),
                resolveContificoWarehouseId(toWh),
              ]);
              if (fromRemote && toRemote) {
                await createContificoInventoryMovement({
                  tipo: 'TRA',
                  bodega_id: fromRemote,
                  bodega_destino_id: toRemote,
                  fecha: formatContificoDate(new Date()),
                  descripcion: input.note?.trim() || `Distribución ERP ${variantSku}`,
                  generar_asiento: false,
                  ...(posToken ? { pos: posToken } : {}),
                  detalles: [
                    {
                      producto_id: ensured.contificoProductId,
                      cantidad: moveQty,
                      precio: Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice : 0,
                    },
                  ],
                });
                syncedAny = true;
              }
            }
            from.qty -= moveQty;
            to.qty -= moveQty;
            if (from.qty <= 0) negIdx += 1;
            if (to.qty <= 0) posIdx += 1;
          }

          for (const rem of positives.slice(posIdx)) {
            if (rem.qty <= 0) continue;
            const wh = whById.get(rem.warehouseId);
            const remoteId = wh ? await resolveContificoWarehouseId(wh) : null;
            if (!remoteId) continue;
            await createContificoInventoryMovement({
              tipo: 'ING',
              bodega_id: remoteId,
              fecha: formatContificoDate(new Date()),
              descripcion: input.note?.trim() || `Ingreso distribución ERP ${variantSku}`,
              generar_asiento: false,
              detalles: [
                {
                  producto_id: ensured.contificoProductId,
                  cantidad: rem.qty,
                  precio: Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice : 0,
                },
              ],
            });
            syncedAny = true;
          }

          for (const rem of negatives.slice(negIdx)) {
            if (rem.qty <= 0) continue;
            const wh = whById.get(rem.warehouseId);
            const remoteId = wh ? await resolveContificoWarehouseId(wh) : null;
            if (!remoteId) continue;
            await createContificoInventoryMovement({
              tipo: 'EGR',
              bodega_id: remoteId,
              fecha: formatContificoDate(new Date()),
              descripcion: input.note?.trim() || `Egreso distribución ERP ${variantSku}`,
              generar_asiento: false,
              detalles: [
                {
                  producto_id: ensured.contificoProductId,
                  cantidad: rem.qty,
                  precio: Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice : 0,
                },
              ],
            });
            syncedAny = true;
          }

          if (syncedAny) {
            await prisma.stockMovement.update({
              where: { id: createdMovement.id },
              data: { syncStatus: 'CONTIFICO' },
            });
          }
        }
      }
    } catch (error) {
      logger.warn(
        { err: error, variantSku },
        'Error sincronizando distribución de bodegas en Contífico'
      );
    }
  }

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
    where: { id: input.warehouseId, branch: { companyId }, deletedAt: null },
    select: { id: true, code: true, name: true },
  });
  if (!warehouse) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Bodega no encontrada.', 'WAREHOUSE_NOT_FOUND');
  }

  const localVariant = await prisma.productVariant.findFirst({
    where: { companyId, deletedAt: null, sku: variantSku },
    select: { id: true, productId: true, name: true, stock: true },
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
          warehouseId: warehouse.id,
          deletedAt: null,
        },
        select: { id: true, code: true, status: true },
      })
    : [];
  if (locationRows.length !== locationIds.length) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Una o más Secciones no pertenecen a la bodega seleccionada.',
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
    const otherWarehouses = await tx.stock.findMany({
      where: {
        companyId,
        warehouseId: { not: warehouse.id },
        OR: [{ variantSku }, ...(localVariant ? [{ variantId: localVariant.id }] : [])],
      },
      select: { quantity: true },
    });
    const otherWarehousesTotal = otherWarehouses.reduce(
      (sum, row) => sum + Math.max(0, Math.trunc(Number(row.quantity))),
      0
    );
    const maxAllowedInWarehouse =
      localVariant && localVariant.stock > 0
        ? Math.max(existingTotal, Math.max(0, localVariant.stock - otherWarehousesTotal))
        : existingTotal > 0
          ? existingTotal
          : null;
    if (maxAllowedInWarehouse !== null && totalAssigned > maxAllowedInWarehouse) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'La cantidad asignada supera el stock disponible para esta bodega.',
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
          reference: input.note?.trim() || `Distribución de Secciones ${variantSku}`,
          notes: input.note?.trim() || `Distribución de Secciones ${variantSku}`,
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
    originLocationId?: string | null;
    destinationLocationId?: string | null;
    originLocationCode?: string | null;
    destinationLocationCode?: string | null;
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
    select: {
      id: true,
      productId: true,
      name: true,
      stock: true,
      price: true,
      costPrice: true,
      taxRate: true,
      description: true,
      isActive: true,
      customFields: true,
    },
  });

  const warehouse = input.warehouseId
    ? await prisma.warehouse.findFirst({
        where: { id: input.warehouseId, branch: { companyId }, deletedAt: null },
        select: { id: true, code: true, name: true },
      })
    : null;

  let trackedAppliedDelta = 0;

  const movCount = await prisma.stockMovement.count({ where: { companyId } });
  const code = `MOV-${String(movCount + 85).padStart(4, '0')}`;

  const created = await prisma.$transaction(async (tx) => {
    const resolveWarehouseLocation = async (
      locId?: string | null,
      locCode?: string | null
    ) => {
      if (!input.warehouseId || (!locId && !locCode)) {
        return null;
      }
      if (locId) {
        return tx.warehouseLocation.findFirst({
          where: { id: locId, warehouseId: input.warehouseId, deletedAt: null },
          select: { id: true, code: true },
        });
      }
      if (locCode) {
        return tx.warehouseLocation.findFirst({
          where: {
            warehouseId: input.warehouseId,
            code: locCode,
            deletedAt: null,
          },
          select: { id: true, code: true },
        });
      }
      return null;
    };

    const originLocation =
      prismaType === 'TRANSFER'
        ? await resolveWarehouseLocation(input.originLocationId, input.originLocationCode)
        : null;
    const destinationLocation =
      prismaType === 'TRANSFER'
        ? await resolveWarehouseLocation(
            input.destinationLocationId,
            input.destinationLocationCode ?? input.locationCode
          )
        : await resolveWarehouseLocation(
            input.destinationLocationId ?? input.originLocationId,
            input.destinationLocationCode ?? input.locationCode
          );

    if (
      prismaType === 'TRANSFER' &&
      (input.originLocationId || input.originLocationCode) &&
      (input.destinationLocationId || input.destinationLocationCode)
    ) {
      if (!originLocation || !destinationLocation) {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          'Las Secciones de origen o destino no existen en esta bodega.',
          'LOCATION_NOT_FOUND'
        );
      }
      if (originLocation.id === destinationLocation.id) {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          'La ubicación de destino debe ser distinta a la de origen.',
          'SAME_LOCATION_TRANSFER'
        );
      }
    }

    let previousStock = 0;
    let newStock = 0;

    if (input.warehouseId) {
      if (
        prismaType === 'TRANSFER' &&
        originLocation &&
        destinationLocation
      ) {
        const transferQty = Math.abs(Math.trunc(Number(input.quantity)));
        if (transferQty <= 0) {
          throw new ApiError(
            StatusCodes.BAD_REQUEST,
            'La cantidad a reubicar debe ser mayor a 0.',
            'INVALID_TRANSFER_QUANTITY'
          );
        }

        const originStock = await tx.stock.findFirst({
          where: {
            companyId,
            warehouseId: input.warehouseId,
            variantSku: input.variantSku,
            locationId: originLocation.id,
          },
        });
        const originQty = originStock ? Math.trunc(Number(originStock.quantity)) : 0;
        if (!originStock || originQty < transferQty) {
          throw new ApiError(
            StatusCodes.BAD_REQUEST,
            'No hay stock suficiente en la ubicación de origen para reubicar.',
            'INSUFFICIENT_LOCATION_STOCK'
          );
        }

        previousStock = originQty;
        newStock = originQty;

        const nextOriginQty = originQty - transferQty;
        const originReserved = Math.min(Math.trunc(Number(originStock.reserved)), nextOriginQty);
        const originUnavailable = Math.min(
          Math.trunc(Number(originStock.unavailable)),
          Math.max(0, nextOriginQty - originReserved)
        );
        if (nextOriginQty <= 0 && originReserved <= 0 && originUnavailable <= 0) {
          await tx.stock.delete({ where: { id: originStock.id } });
        } else {
          await tx.stock.update({
            where: { id: originStock.id },
            data: {
              quantity: nextOriginQty,
              reserved: originReserved,
              unavailable: originUnavailable,
              updatedById: actor.id,
            },
          });
        }

        const destStock = await tx.stock.findFirst({
          where: {
            companyId,
            warehouseId: input.warehouseId,
            variantSku: input.variantSku,
            locationId: destinationLocation.id,
          },
        });
        if (destStock) {
          await tx.stock.update({
            where: { id: destStock.id },
            data: {
              quantity: Math.trunc(Number(destStock.quantity)) + transferQty,
              updatedById: actor.id,
            },
          });
        } else {
          await tx.stock.create({
            data: {
              companyId,
              productId: localVariant?.productId ?? null,
              variantId: localVariant?.id ?? null,
              variantSku: input.variantSku,
              productName: input.productName || localVariant?.name || input.variantSku,
              warehouseId: input.warehouseId,
              locationId: destinationLocation.id,
              updatedById: actor.id,
              quantity: transferQty,
              reserved: 0,
              unavailable: 0,
            },
          });
        }
      } else if (prismaType === 'ADJUSTMENT' || prismaType === 'IN' || prismaType === 'OUT') {
        const delta =
          prismaType === 'OUT'
            ? -Math.abs(Math.trunc(Number(input.quantity)))
            : prismaType === 'IN'
              ? Math.abs(Math.trunc(Number(input.quantity)))
              : Math.trunc(Number(input.quantity));

        const variantWhere = {
          OR: [
            { variantSku: input.variantSku },
            ...(localVariant ? [{ variantId: localVariant.id }] : []),
          ],
        };

        if (prismaType === 'ADJUSTMENT') {
          const allVariantStocks = await tx.stock.findMany({
            where: { companyId, ...variantWhere },
          });
          const totalAllocatedAllWarehouses = allVariantStocks.reduce(
            (sum, r) => sum + Math.max(0, Math.trunc(Number(r.quantity))),
            0
          );

          if (
            totalAllocatedAllWarehouses === 0 &&
            localVariant &&
            localVariant.stock > 0
          ) {
            previousStock = localVariant.stock;
            newStock = Math.max(0, localVariant.stock + delta);
            trackedAppliedDelta = newStock - previousStock;

            if (newStock > 0) {
              await tx.stock.create({
                data: {
                  companyId,
                  productId: localVariant.productId,
                  variantId: localVariant.id,
                  variantSku: input.variantSku,
                  productName: input.productName || localVariant.name || input.variantSku,
                  warehouseId: input.warehouseId,
                  locationId: destinationLocation?.id ?? null,
                  updatedById: actor.id,
                  quantity: newStock,
                  reserved: 0,
                  unavailable: 0,
                },
              });
            }

            await tx.productVariant.update({
              where: { id: localVariant.id },
              data: { stock: newStock },
            });
          } else if (destinationLocation) {
            const existingLocStock = allVariantStocks.find(
              (r) =>
                r.warehouseId === input.warehouseId &&
                r.locationId === destinationLocation.id
            );
            const currentQty = existingLocStock
              ? Math.trunc(Number(existingLocStock.quantity))
              : 0;
            const nextQty = Math.max(0, currentQty + delta);
            const appliedDelta = nextQty - currentQty;
            trackedAppliedDelta = appliedDelta;
            previousStock = currentQty;
            newStock = nextQty;

            if (existingLocStock) {
              const reserved = Math.min(
                Math.trunc(Number(existingLocStock.reserved)),
                nextQty
              );
              const unavailable = Math.min(
                Math.trunc(Number(existingLocStock.unavailable)),
                Math.max(0, nextQty - reserved)
              );
              if (nextQty <= 0 && reserved <= 0 && unavailable <= 0) {
                await tx.stock.delete({ where: { id: existingLocStock.id } });
              } else {
                await tx.stock.update({
                  where: { id: existingLocStock.id },
                  data: {
                    quantity: nextQty,
                    reserved,
                    unavailable,
                    updatedById: actor.id,
                  },
                });
              }
            } else if (nextQty > 0) {
              await tx.stock.create({
                data: {
                  companyId,
                  productId: localVariant?.productId ?? null,
                  variantId: localVariant?.id ?? null,
                  variantSku: input.variantSku,
                  productName: input.productName || localVariant?.name || input.variantSku,
                  warehouseId: input.warehouseId,
                  locationId: destinationLocation.id,
                  updatedById: actor.id,
                  quantity: nextQty,
                  reserved: 0,
                  unavailable: 0,
                },
              });
            }

            if (localVariant) {
              await tx.productVariant.update({
                where: { id: localVariant.id },
                data: { stock: Math.max(0, localVariant.stock + appliedDelta) },
              });
            }
          } else {
            const warehouseRows = allVariantStocks.filter(
              (r) => r.warehouseId === input.warehouseId
            );
            const warehouseTotal = warehouseRows.reduce(
              (sum, r) => sum + Math.max(0, Math.trunc(Number(r.quantity))),
              0
            );
            const nextWarehouseTotal = Math.max(0, warehouseTotal + delta);
            const appliedDelta = nextWarehouseTotal - warehouseTotal;
            trackedAppliedDelta = appliedDelta;
            previousStock = warehouseTotal;
            newStock = nextWarehouseTotal;

            const unlocatedRow = warehouseRows.find((r) => r.locationId === null) ?? null;

            if (appliedDelta > 0) {
              if (unlocatedRow) {
                await tx.stock.update({
                  where: { id: unlocatedRow.id },
                  data: {
                    quantity: Math.trunc(Number(unlocatedRow.quantity)) + appliedDelta,
                    updatedById: actor.id,
                  },
                });
              } else {
                await tx.stock.create({
                  data: {
                    companyId,
                    productId: localVariant?.productId ?? null,
                    variantId: localVariant?.id ?? null,
                    variantSku: input.variantSku,
                    productName: input.productName || localVariant?.name || input.variantSku,
                    warehouseId: input.warehouseId,
                    locationId: null,
                    updatedById: actor.id,
                    quantity: appliedDelta,
                    reserved: 0,
                    unavailable: 0,
                  },
                });
              }
            } else if (appliedDelta < 0) {
              let remainingToDeduct = Math.abs(appliedDelta);
              const orderedRows = [
                ...(unlocatedRow ? [unlocatedRow] : []),
                ...warehouseRows
                  .filter((r) => r.locationId !== null)
                  .sort((a, b) => Number(b.quantity) - Number(a.quantity)),
              ];

              for (const row of orderedRows) {
                if (remainingToDeduct <= 0) break;
                const rowQty = Math.max(0, Math.trunc(Number(row.quantity)));
                if (rowQty <= 0) continue;
                const deduct = Math.min(rowQty, remainingToDeduct);
                const nextRowQty = rowQty - deduct;
                remainingToDeduct -= deduct;

                const reserved = Math.min(
                  Math.trunc(Number(row.reserved)),
                  nextRowQty
                );
                const unavailable = Math.min(
                  Math.trunc(Number(row.unavailable)),
                  Math.max(0, nextRowQty - reserved)
                );

                if (nextRowQty <= 0 && reserved <= 0 && unavailable <= 0) {
                  await tx.stock.delete({ where: { id: row.id } });
                } else {
                  await tx.stock.update({
                    where: { id: row.id },
                    data: {
                      quantity: nextRowQty,
                      reserved,
                      unavailable,
                      updatedById: actor.id,
                    },
                  });
                }
              }
            }

            if (localVariant) {
              await tx.productVariant.update({
                where: { id: localVariant.id },
                data: { stock: Math.max(0, localVariant.stock + appliedDelta) },
              });
            }
          }
        } else {
          const existingStock = destinationLocation
            ? await tx.stock.findFirst({
                where: {
                  companyId,
                  warehouseId: input.warehouseId,
                  variantSku: input.variantSku,
                  locationId: destinationLocation.id,
                },
              })
            : (await tx.stock.findFirst({
                where: {
                  companyId,
                  warehouseId: input.warehouseId,
                  variantSku: input.variantSku,
                  locationId: null,
                },
              })) ??
              (prismaType === 'OUT'
                ? await tx.stock.findFirst({
                    where: {
                      companyId,
                      warehouseId: input.warehouseId,
                      variantSku: input.variantSku,
                    },
                  })
                : null);

          const currentQty = existingStock ? Math.trunc(Number(existingStock.quantity)) : 0;
          const nextQty = Math.max(0, currentQty + delta);
          trackedAppliedDelta = nextQty - currentQty;
          previousStock = currentQty;
          newStock = nextQty;

          if (existingStock) {
            await tx.stock.update({
              where: { id: existingStock.id },
              data: { quantity: nextQty, updatedById: actor.id },
            });
          } else if (nextQty > 0) {
            await tx.stock.create({
              data: {
                companyId,
                productId: localVariant?.productId ?? null,
                variantId: localVariant?.id ?? null,
                variantSku: input.variantSku,
                productName: input.productName || localVariant?.name || input.variantSku,
                warehouseId: input.warehouseId,
                locationId: destinationLocation?.id ?? null,
                updatedById: actor.id,
                quantity: nextQty,
                unavailable: 0,
              },
            });
          }

          if (localVariant) {
            await tx.productVariant.update({
              where: { id: localVariant.id },
              data: { stock: Math.max(0, localVariant.stock + delta) },
            });
          }
        }
      } else if (prismaType === 'BLOCK' || prismaType === 'RELEASE') {
        const existingStock = destinationLocation
          ? (await tx.stock.findFirst({
              where: {
                companyId,
                warehouseId: input.warehouseId,
                variantSku: input.variantSku,
                locationId: destinationLocation.id,
              },
            })) ??
            (await tx.stock.findFirst({
              where: {
                companyId,
                warehouseId: input.warehouseId,
                variantSku: input.variantSku,
              },
            }))
          : await tx.stock.findFirst({
              where: {
                companyId,
                warehouseId: input.warehouseId,
                variantSku: input.variantSku,
              },
            });

        const currentQty = existingStock ? Number(existingStock.quantity) : 0;
        const currentUnavailable = existingStock ? Number(existingStock.unavailable) : 0;
        previousStock = currentQty;
        newStock = currentQty;

        const nextUnavailable =
          prismaType === 'BLOCK'
            ? currentUnavailable + Math.abs(input.quantity)
            : Math.max(0, currentUnavailable - Math.abs(input.quantity));

        if (existingStock) {
          await tx.stock.update({
            where: { id: existingStock.id },
            data: { unavailable: nextUnavailable, updatedById: actor.id },
          });
        } else if (nextUnavailable > 0) {
          await tx.stock.create({
            data: {
              companyId,
              productId: localVariant?.productId ?? null,
              variantId: localVariant?.id ?? null,
              variantSku: input.variantSku,
              productName: input.productName || localVariant?.name || input.variantSku,
              warehouseId: input.warehouseId,
              locationId: destinationLocation?.id ?? null,
              updatedById: actor.id,
              quantity: 0,
              unavailable: nextUnavailable,
            },
          });
        }
      }
    }

    const mov = await tx.stockMovement.create({
      data: {
        companyId,
        code,
        productId: localVariant?.productId ?? null,
        variantId: localVariant?.id ?? null,
        productSku: input.productSku ?? null,
        variantSku: input.variantSku,
        productName: input.productName || localVariant?.name || input.variantSku,
        variantName: input.variantName ?? null,
        imageUrl: input.imageUrl ?? null,
        category: input.category ?? null,
        warehouseId: input.warehouseId ?? null,
        locationId: destinationLocation?.id ?? null,
        type: prismaType,
        syncStatus: 'ERP',
        origin: 'Módulo de Bodega',
        quantity: input.quantity,
        previousStock,
        newStock,
        reference: input.reference,
        sourceReference: input.sourceReference ?? null,
        orderNumber: input.orderNumber ?? null,
        notes: input.notes ?? input.reference,
        responsibleName: actorName,
        createdById: actor.id,
        impact: {
          ...(input.impact ?? {}),
          ...(input.reason ? { reason: input.reason } : {}),
          ...(destinationLocation?.code || input.locationCode
            ? { locationCode: destinationLocation?.code ?? input.locationCode }
            : {}),
          ...(originLocation?.code || input.originLocationCode
            ? { originLocationCode: originLocation?.code ?? input.originLocationCode }
            : {}),
          ...(destinationLocation?.code || input.destinationLocationCode
            ? {
                destinationLocationCode:
                  destinationLocation?.code ?? input.destinationLocationCode,
              }
            : {}),
          ...(input.evidenceName ? { evidenceName: input.evidenceName } : {}),
        } as Prisma.InputJsonValue,
      },
    });

    return mov;
  });

  let contificoSync: ContificoSyncMeta | undefined;
  const shouldSyncContifico =
    (prismaType === 'ADJUSTMENT' || prismaType === 'IN' || prismaType === 'OUT') &&
    Boolean(warehouse) &&
    trackedAppliedDelta !== 0 &&
    isContificoConfigured();

  if (shouldSyncContifico && warehouse) {
    try {
      const [contificoWarehouseId, resolvedProduct] = await Promise.all([
        resolveContificoWarehouseId(warehouse),
        localVariant
          ? ensureVariantContificoProduct({
              id: localVariant.id,
              sku: input.variantSku,
              name: localVariant.name || input.productName || input.variantSku,
              price: Number(localVariant.price ?? localVariant.costPrice ?? 0),
              taxRate: Number(localVariant.taxRate ?? 15),
              description: localVariant.description,
              isActive: localVariant.isActive,
              customFields: localVariant.customFields,
            })
          : resolveVariantContificoProduct({
              id: input.variantId,
              sku: input.variantSku,
            }),
      ]);

      if (!contificoWarehouseId) {
        contificoSync = {
          synced: false,
          status: 'SKIPPED',
          message: `La bodega ${warehouse.code} no está vinculada en Contífico.`,
        };
      } else if (!resolvedProduct.contificoProductId) {
        contificoSync = {
          synced: false,
          status: 'SKIPPED',
          message: `El SKU ${input.variantSku} no se encontró en Contífico.`,
        };
      } else {
        const unitPrice = Number(localVariant?.price ?? localVariant?.costPrice ?? 0);
        const contificoRes = await createContificoInventoryMovement({
          tipo: trackedAppliedDelta > 0 ? 'ING' : 'EGR',
          bodega_id: contificoWarehouseId,
          fecha: formatContificoDate(new Date()),
          descripcion: input.notes || input.reference || `Ajuste ERP ${code}`,
          generar_asiento: false,
          detalles: [
            {
              producto_id: resolvedProduct.contificoProductId,
              cantidad: Math.abs(trackedAppliedDelta),
              precio: Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice : 0,
            },
          ],
        });

        const existingImpact =
          created.impact && typeof created.impact === 'object' && !Array.isArray(created.impact)
            ? (created.impact as Record<string, unknown>)
            : {};

        await prisma.stockMovement.update({
          where: { id: created.id },
          data: {
            syncStatus: 'CONTIFICO',
            referenceId: contificoRes.id ? String(contificoRes.id) : null,
            impact: {
              ...existingImpact,
              contificoMovementId: contificoRes.id ? String(contificoRes.id) : null,
              contificoMovementCode: contificoRes.codigo ? String(contificoRes.codigo) : null,
            } as Prisma.InputJsonValue,
          },
        });

        contificoSync = {
          synced: true,
          status: 'SYNCED',
          externalId: contificoRes.id ? String(contificoRes.id) : null,
          externalCode: contificoRes.codigo ? String(contificoRes.codigo) : null,
        };
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.warn(
        { err: error, movementId: created.id, sku: input.variantSku },
        'Error sincronizando movimiento de inventario en Contífico'
      );
      const existingImpact =
        created.impact && typeof created.impact === 'object' && !Array.isArray(created.impact)
          ? (created.impact as Record<string, unknown>)
          : {};
      await prisma.stockMovement
        .update({
          where: { id: created.id },
          data: {
            impact: {
              ...existingImpact,
              contificoError: message,
            } as Prisma.InputJsonValue,
          },
        })
        .catch(() => undefined);

      contificoSync = {
        synced: false,
        status: 'ERROR',
        message,
      };
    }
  }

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
    syncStatus: contificoSync?.synced ? 'CONTIFICO' : 'ERP',
    ...(contificoSync ? { contificoSync } : {}),
  };
}

export async function getContificoStatus(): Promise<{
  configured: boolean;
  connected: boolean;
  warehousesCount: number;
  message: string;
}> {
  if (!isContificoConfigured()) {
    return {
      configured: false,
      connected: false,
      warehousesCount: 0,
      message: 'CONTIFICO_API_KEY no está configurada en el backend.',
    };
  }
  try {
    const warehouses = await listContificoWarehouses(false);
    return {
      configured: true,
      connected: true,
      warehousesCount: warehouses.length,
      message: 'Conectado con Contífico',
    };
  } catch (error) {
    return {
      configured: true,
      connected: false,
      warehousesCount: 0,
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function getContificoStockBySku(actor: AuthUser, variantSku: string) {
  const cleanSku = variantSku.trim();
  if (!cleanSku) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'SKU inválido.', 'INVALID_SKU');
  }
  if (!isContificoConfigured()) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'CONTIFICO_API_KEY no está configurada en el backend.',
      'CONTIFICO_NOT_CONFIGURED'
    );
  }

  const localVariant = await prisma.productVariant.findFirst({
    where: { companyId: actor.companyId, deletedAt: null, sku: cleanSku },
    select: { id: true, sku: true, customFields: true },
  });

  let contificoProductId: string | null = null;
  if (localVariant) {
    const resolved = await resolveVariantContificoProduct(localVariant);
    contificoProductId = resolved.contificoProductId;
  } else {
    const found = await findContificoProductByCode(cleanSku);
    contificoProductId = found?.id ? String(found.id).trim() : null;
  }

  if (!contificoProductId) {
    return {
      contificoProductId: null,
      sku: cleanSku,
      found: false,
      items: [] as Array<{
        contificoWarehouseId: string;
        warehouseId: string | null;
        warehouseCode: string | null;
        warehouseName: string;
        quantity: number;
      }>,
    };
  }

  const [remoteStocks, localWarehouses] = await Promise.all([
    getContificoProductStock(contificoProductId),
    prisma.warehouse.findMany({
      where: { branch: { companyId: actor.companyId }, deletedAt: null },
      select: { id: true, code: true, name: true },
    }),
  ]);

  const whById = new Map(localWarehouses.map((w) => [w.id, w]));
  const whByCode = new Map(localWarehouses.map((w) => [w.code.toUpperCase(), w]));

  const items = remoteStocks.map((entry) => {
    const remoteId = String(entry.bodega_id ?? '').trim();
    const matched =
      whById.get(remoteId) ??
      whByCode.get(String(entry.bodega_nombre ?? '').trim().toUpperCase()) ??
      null;
    const qty = Math.trunc(Number(entry.cantidad ?? 0));
    return {
      contificoWarehouseId: remoteId,
      warehouseId: matched?.id ?? null,
      warehouseCode: matched?.code ?? null,
      warehouseName: matched?.name ?? String(entry.bodega_nombre ?? remoteId),
      quantity: Number.isFinite(qty) ? qty : 0,
    };
  });

  return {
    contificoProductId,
    sku: cleanSku,
    found: true,
    items,
  };
}
