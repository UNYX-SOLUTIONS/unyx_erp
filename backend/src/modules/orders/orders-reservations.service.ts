import { Prisma, type StockReservationStatus } from '@prisma/client';

export interface ReservableOrderItem {
  id: string;
  variantId: string | null;
  variantSku: string;
  productName: string;
  quantity: Prisma.Decimal | number;
  notes: string | null;
}

interface ParsedOriginEntry {
  warehouseCode: string;
  quantity: number;
}

/**
 * Parsea notas de origen tipo `Origen: GYE (2), UIO (1)` generadas por el wizard
 * de pedidos para priorizar esas bodegas al reservar stock.
 */
function parseOriginPreferences(notes: string | null | undefined): ParsedOriginEntry[] {
  if (!notes) {
    return [];
  }
  const match = notes.match(/Origen:\s*([^\n]+)/i);
  if (!match?.[1]) {
    return [];
  }
  const entries: ParsedOriginEntry[] = [];
  const regex = /([A-Za-z0-9_-]+)\s*\(\s*(\d+)\s*\)/g;
  let found: RegExpExecArray | null = regex.exec(match[1]);
  while (found) {
    const code = found[1]?.trim().toUpperCase();
    const qty = Number.parseInt(found[2] ?? '0', 10);
    if (code && code !== 'SIN-BOD' && Number.isFinite(qty) && qty > 0) {
      entries.push({ warehouseCode: code, quantity: qty });
    }
    found = regex.exec(match[1]);
  }
  return entries;
}

async function adjustWarehouseStockReserved(
  tx: Prisma.TransactionClient,
  params: {
    companyId: string;
    warehouseId: string;
    variantId: string | null;
    variantSku: string;
    delta: number;
  }
): Promise<void> {
  if (params.delta === 0) {
    return;
  }

  const rows = await tx.stock.findMany({
    where: {
      companyId: params.companyId,
      warehouseId: params.warehouseId,
      OR: [
        ...(params.variantId ? [{ variantId: params.variantId }] : []),
        { variantSku: params.variantSku },
      ],
    },
    orderBy: { quantity: 'desc' },
    select: { id: true, quantity: true, reserved: true },
  });

  if (rows.length === 0) {
    return;
  }

  if (params.delta > 0) {
    const target = rows[0];
    if (!target) {
      return;
    }
    const nextReserved = Math.max(0, Number(target.reserved) + params.delta);
    await tx.stock.update({
      where: { id: target.id },
      data: { reserved: new Prisma.Decimal(nextReserved) },
    });
    return;
  }

  let remainingToRelease = Math.abs(params.delta);
  for (const row of rows) {
    if (remainingToRelease <= 0) {
      break;
    }
    const currentReserved = Math.max(0, Number(row.reserved));
    if (currentReserved <= 0) {
      continue;
    }
    const decrement = Math.min(currentReserved, remainingToRelease);
    await tx.stock.update({
      where: { id: row.id },
      data: { reserved: new Prisma.Decimal(Math.max(0, currentReserved - decrement)) },
    });
    remainingToRelease -= decrement;
  }
}

/**
 * Libera o consume las reservas activas de un pedido, revirtiendo `Stock.reserved`
 * y poniendo `OrderItem.reservedQty = 0`.
 */
export async function releaseOrderReservations(
  tx: Prisma.TransactionClient,
  params: {
    companyId: string;
    orderId: string;
    orderNumber: string;
    nextStatus: Extract<StockReservationStatus, 'RELEASED' | 'CONSUMED'>;
  }
): Promise<void> {
  const activeReservations = await tx.stockReservation.findMany({
    where: {
      companyId: params.companyId,
      status: 'ACTIVE',
      OR: [
        { orderItem: { orderId: params.orderId } },
        { orderNumber: params.orderNumber },
      ],
    },
    include: {
      orderItem: {
        select: { id: true, variantId: true, variantSku: true },
      },
    },
  });

  for (const reservation of activeReservations) {
    const qty = Number(reservation.qtyReserved);
    const sku = reservation.variantSku ?? reservation.orderItem?.variantSku ?? '';
    if (qty > 0 && sku) {
      await adjustWarehouseStockReserved(tx, {
        companyId: params.companyId,
        warehouseId: reservation.warehouseId,
        variantId: reservation.orderItem?.variantId ?? null,
        variantSku: sku,
        delta: -qty,
      });
    }
  }

  if (activeReservations.length > 0) {
    await tx.stockReservation.updateMany({
      where: { id: { in: activeReservations.map((r) => r.id) } },
      data: { status: params.nextStatus },
    });
  }

  await tx.orderItem.updateMany({
    where: { orderId: params.orderId },
    data: { reservedQty: new Prisma.Decimal(0) },
  });
}

/**
 * Crea (o recrea de forma idempotente) las reservas activas de inventario para
 * todos los ítems de un pedido en estado `RESERVED`.
 * Actualiza `stock_reservations`, `stocks.reserved` y `order_items.reservedQty`.
 */
export async function reserveOrderStock(
  tx: Prisma.TransactionClient,
  params: {
    companyId: string;
    actorId: string | null;
    orderId: string;
    orderNumber: string;
    items: ReservableOrderItem[];
  }
): Promise<void> {
  // Reemplazo idempotente: libera reservas activas previas de este pedido antes de reservar.
  await releaseOrderReservations(tx, {
    companyId: params.companyId,
    orderId: params.orderId,
    orderNumber: params.orderNumber,
    nextStatus: 'RELEASED',
  });

  if (params.items.length === 0) {
    return;
  }

  const companyWarehouses = await tx.warehouse.findMany({
    where: {
      deletedAt: null,
      isActive: true,
      branch: { companyId: params.companyId },
    },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    select: { id: true, code: true, isDefault: true },
  });

  const defaultWarehouse = companyWarehouses[0] ?? null;
  const warehouseIdByCode = new Map(
    companyWarehouses.map((wh) => [wh.code.trim().toUpperCase(), wh.id])
  );

  for (const item of params.items) {
    const requestedQty = Math.max(0, Number(item.quantity));
    if (requestedQty <= 0) {
      continue;
    }

    await tx.orderItem.update({
      where: { id: item.id },
      data: { reservedQty: new Prisma.Decimal(requestedQty) },
    });

    const variantStocks = await tx.stock.findMany({
      where: {
        companyId: params.companyId,
        OR: [
          ...(item.variantId ? [{ variantId: item.variantId }] : []),
          { variantSku: item.variantSku },
        ],
      },
      include: {
        warehouse: { select: { id: true, code: true } },
      },
      orderBy: { quantity: 'desc' },
    });

    const availableByWarehouse = new Map<string, number>();
    for (const row of variantStocks) {
      const avail = Math.max(
        0,
        Number(row.quantity) - Number(row.reserved) - Number(row.unavailable)
      );
      availableByWarehouse.set(
        row.warehouseId,
        (availableByWarehouse.get(row.warehouseId) ?? 0) + avail
      );
    }

    const allocations = new Map<string, number>();
    let remaining = requestedQty;

    // 1. Priorizar bodegas indicadas en las notas de origen del ítem
    const preferred = parseOriginPreferences(item.notes);
    for (const pref of preferred) {
      if (remaining <= 0) break;
      const whId = warehouseIdByCode.get(pref.warehouseCode);
      if (!whId) continue;
      const avail = availableByWarehouse.get(whId) ?? 0;
      const take = Math.min(remaining, pref.quantity, avail > 0 ? avail : pref.quantity);
      if (take > 0) {
        allocations.set(whId, (allocations.get(whId) ?? 0) + take);
        availableByWarehouse.set(whId, Math.max(0, avail - take));
        remaining -= take;
      }
    }

    // 2. Completar desde bodegas con stock disponible real
    if (remaining > 0) {
      const orderedWarehouses = Array.from(availableByWarehouse.entries())
        .filter(([, avail]) => avail > 0)
        .sort((a, b) => b[1] - a[1]);

      for (const [whId, avail] of orderedWarehouses) {
        if (remaining <= 0) break;
        const take = Math.min(remaining, avail);
        if (take > 0) {
          allocations.set(whId, (allocations.get(whId) ?? 0) + take);
          availableByWarehouse.set(whId, Math.max(0, avail - take));
          remaining -= take;
        }
      }
    }

    // 3. Fallback a la bodega por defecto (p. ej. stock sin bodega asignada aún)
    if (remaining > 0 && defaultWarehouse) {
      allocations.set(
        defaultWarehouse.id,
        (allocations.get(defaultWarehouse.id) ?? 0) + remaining
      );
      remaining = 0;
    }

    for (const [warehouseId, qtyReserved] of allocations.entries()) {
      if (qtyReserved <= 0) continue;

      await tx.stockReservation.create({
        data: {
          companyId: params.companyId,
          orderItemId: item.id,
          warehouseId,
          createdById: params.actorId,
          variantSku: item.variantSku,
          orderNumber: params.orderNumber,
          qtyReserved: new Prisma.Decimal(qtyReserved),
          status: 'ACTIVE',
        },
      });

      await adjustWarehouseStockReserved(tx, {
        companyId: params.companyId,
        warehouseId,
        variantId: item.variantId,
        variantSku: item.variantSku,
        delta: qtyReserved,
      });
    }
  }
}
