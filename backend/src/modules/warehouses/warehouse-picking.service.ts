import type { PickingOrderStatus, Prisma } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/api-error';
import { summarizeOrderPayments } from '../orders/orders-service';

const PICKING_ELIGIBLE_ORDER_STATUSES = new Set(['PICKING', 'DISPATCHED']);

export interface PickingOrderItemDto {
  id: string;
  itemId: string;
  productId: string | null;
  productSku: string | null;
  variantId: string | null;
  productName: string;
  variantSku: string;
  imageUrl: string | null;
  authorizedQuantity: number;
  preparedQuantity: number;
  missingQuantity: number;
  unitPrice: number;
  locationId: string | null;
  locationCode: string | null;
}

export interface PickingOrderDto {
  id: string;
  code: string;
  orderNumber: string;
  customerName: string;
  authorizedUnits: number;
  authorizedValue: number;
  deliveryDate: string;
  toBeArranged: boolean;
  authorizedAt: string;
  items: PickingOrderItemDto[];
  status: 'PENDING' | 'ASSIGNED' | 'IN_PROGRESS' | 'IN_TRANSFER' | 'READY';
  preparedUnits: number;
  responsibleId: string | null;
  responsibleName: string | null;
  warehouseId: string | null;
  warehouseCode: string | null;
  warehouseName: string | null;
  warehouseCity: string | null;
  notes: string | null;
  orderStatus?: string | null;
  paymentsCount: number;
  paymentsTotal: number;
  deliveryAddress?: string | null;
  deliveryCity?: string | null;
  deliverySector?: string | null;
  customerPhone?: string | null;
  deliveryTimeWindow?: string | null;
}

const pickingInclude = {
  warehouse: { select: { id: true, code: true, name: true, city: true } },
  assignedTo: { select: { id: true, firstName: true, lastName: true, email: true } },
  order: {
    select: {
      id: true,
      number: true,
      status: true,
      deletedAt: true,
      archivedAt: true,
      deliveryAddress: true,
      deliveryCity: true,
      deliverySector: true,
      customerPhone: true,
      receiverPhone: true,
      preferredTimeFrom: true,
      preferredTimeTo: true,
      payments: {
        where: { deletedAt: null },
        select: { amount: true, status: true },
      },
    },
  },
  items: {
    include: {
      location: { select: { id: true, code: true, zone: true, rack: true, level: true } },
    },
    orderBy: { createdAt: 'asc' as const },
  },
} as const;

type PickingRecord = Prisma.PickingOrderGetPayload<{ include: typeof pickingInclude }>;

const STATUS_MAP: Record<string, PickingOrderDto['status']> = {
  PENDING: 'PENDING',
  ASSIGNED: 'ASSIGNED',
  IN_PROGRESS: 'IN_PROGRESS',
  IN_TRANSFER: 'IN_TRANSFER',
  READY: 'READY',
  COMPLETED: 'READY',
  CANCELLED: 'PENDING',
};

interface PickingOrderResolvedMeta {
  orderStatus: string | null;
  paymentsCount: number;
  paymentsTotal: number;
  deliveryAddress: string | null;
  deliveryCity: string | null;
  deliverySector: string | null;
  customerPhone: string | null;
  deliveryTimeWindow: string | null;
}

function buildDeliveryTimeWindow(
  from: string | null | undefined,
  to: string | null | undefined
): string | null {
  const start = (from ?? '').trim();
  const end = (to ?? '').trim();
  if (start && end) {
    return `${start}-${end}`;
  }
  return null;
}

interface ResolvedWarehouseInfo {
  id: string;
  code: string;
  name: string;
  city: string | null;
}

function expandSkuCandidates(skus: string[]): string[] {
  const expanded = new Set<string>();
  for (const raw of skus) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    expanded.add(trimmed);
    expanded.add(trimmed.toUpperCase());
    expanded.add(trimmed.toLowerCase());
  }
  return Array.from(expanded);
}

async function resolveWarehouseForPickingItems(
  companyId: string,
  params: {
    orderId?: string | null;
    orderNumber?: string | null;
    skus: string[];
  }
): Promise<{
  warehouse: ResolvedWarehouseInfo | null;
  locationBySku: Map<string, { id: string; code: string; warehouseId: string }>;
}> {
  const normalizedSkus = expandSkuCandidates(params.skus);
  const locationBySku = new Map<string, { id: string; code: string; warehouseId: string }>();

  const [variants, defaultWarehouse] = await Promise.all([
    normalizedSkus.length > 0
      ? prisma.productVariant.findMany({
          where: { companyId, deletedAt: null, sku: { in: normalizedSkus } },
          select: { id: true, sku: true },
        })
      : Promise.resolve([]),
    prisma.warehouse.findFirst({
      where: {
        branch: { companyId },
        deletedAt: null,
        isActive: true,
      },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
      select: { id: true, code: true, name: true, city: true },
    }),
  ]);

  const variantIds = variants.map((v) => v.id);
  const skuByVariantId = new Map(variants.map((v) => [v.id, v.sku.trim().toUpperCase()]));

  const [reservations, stocks] = await Promise.all([
    params.orderId || params.orderNumber
      ? prisma.stockReservation.findMany({
          where: {
            companyId,
            status: 'ACTIVE',
            OR: [
              ...(params.orderId ? [{ orderItem: { orderId: params.orderId } }] : []),
              ...(params.orderNumber ? [{ orderNumber: params.orderNumber }] : []),
            ],
          },
          include: {
            warehouse: { select: { id: true, code: true, name: true, city: true } },
            location: { select: { id: true, code: true } },
          },
          orderBy: { qtyReserved: 'desc' },
        })
      : Promise.resolve([]),
    normalizedSkus.length > 0 || variantIds.length > 0
      ? prisma.stock.findMany({
          where: {
            companyId,
            quantity: { gt: 0 },
            OR: [
              ...(normalizedSkus.length > 0 ? [{ variantSku: { in: normalizedSkus } }] : []),
              ...(variantIds.length > 0 ? [{ variantId: { in: variantIds } }] : []),
            ],
          },
          include: {
            warehouse: { select: { id: true, code: true, name: true, city: true } },
            location: { select: { id: true, code: true } },
          },
          orderBy: [{ quantity: 'desc' }, { updatedAt: 'desc' }],
        })
      : Promise.resolve([]),
  ]);

  // 1. Priorizar ubicación desde reservas activas, luego desde stocks con ubicación física
  for (const res of reservations) {
    const skuKey = (res.variantSku ?? '').trim().toUpperCase();
    if (skuKey && res.location && !locationBySku.has(skuKey)) {
      locationBySku.set(skuKey, {
        id: res.location.id,
        code: res.location.code,
        warehouseId: res.warehouseId,
      });
    }
  }
  for (const stock of stocks) {
    const skuKey =
      (stock.variantSku ?? '').trim().toUpperCase() ||
      (stock.variantId ? skuByVariantId.get(stock.variantId) ?? '' : '');
    if (skuKey && stock.location && !locationBySku.has(skuKey)) {
      locationBySku.set(skuKey, {
        id: stock.location.id,
        code: stock.location.code,
        warehouseId: stock.warehouseId,
      });
    }
  }

  // 2. Resolver bodega: primero reserva activa del pedido, luego bodega con más stock del producto, luego bodega por defecto
  if (reservations.length > 0 && reservations[0]?.warehouse) {
    return { warehouse: reservations[0].warehouse, locationBySku };
  }

  if (stocks.length > 0) {
    const qtyByWh = new Map<string, { warehouse: ResolvedWarehouseInfo; total: number }>();
    for (const stock of stocks) {
      if (!stock.warehouse) continue;
      const qty = Math.max(0, Number(stock.quantity));
      const existing = qtyByWh.get(stock.warehouse.id);
      if (existing) {
        existing.total += qty;
      } else {
        qtyByWh.set(stock.warehouse.id, { warehouse: stock.warehouse, total: qty });
      }
    }
    const best = Array.from(qtyByWh.values()).sort((a, b) => b.total - a.total)[0];
    if (best) {
      return { warehouse: best.warehouse, locationBySku };
    }
  }

  return { warehouse: defaultWarehouse, locationBySku };
}

async function hydratePickingDtos(
  companyId: string,
  records: PickingRecord[],
  metaByPickingId?: Map<string, PickingOrderResolvedMeta>
): Promise<PickingOrderDto[]> {
  if (records.length === 0) {
    return [];
  }

  const skuSet = new Set<string>();
  const orderIds = new Set<string>();
  const orderNumbers = new Set<string>();
  for (const record of records) {
    if (record.orderId) orderIds.add(record.orderId);
    if (record.orderNumber) orderNumbers.add(record.orderNumber);
    for (const item of record.items) {
      const sku = (item.variantSku ?? '').trim();
      if (sku) {
        skuSet.add(sku);
      }
    }
  }
  const skus = expandSkuCandidates(Array.from(skuSet));

  const variantMetaBySku = new Map<
    string,
    {
      variantId: string;
      productId: string;
      productSku: string | null;
      imageUrl: string | null;
    }
  >();
  const suggestedLocationByWhSku = new Map<string, { id: string; code: string }>();
  const suggestedLocationBySku = new Map<string, { id: string; code: string }>();
  const warehouseBySku = new Map<string, { warehouse: ResolvedWarehouseInfo; quantity: number }>();
  const warehouseByOrderKey = new Map<string, ResolvedWarehouseInfo>();
  let defaultWarehouse: ResolvedWarehouseInfo | null = null;

  const [variants, defaultWh, activeReservations] = await Promise.all([
    skus.length > 0
      ? prisma.productVariant.findMany({
          where: { companyId, deletedAt: null, sku: { in: skus } },
          select: {
            id: true,
            productId: true,
            sku: true,
            imageUrl: true,
            product: { select: { id: true, sku: true, thumbnailUrl: true, imageUrl: true } },
          },
        })
      : Promise.resolve([]),
    prisma.warehouse.findFirst({
      where: {
        branch: { companyId },
        deletedAt: null,
        isActive: true,
      },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
      select: { id: true, code: true, name: true, city: true },
    }),
    orderIds.size > 0 || orderNumbers.size > 0
      ? prisma.stockReservation.findMany({
          where: {
            companyId,
            status: 'ACTIVE',
            OR: [
              ...(orderIds.size > 0 ? [{ orderItem: { orderId: { in: Array.from(orderIds) } } }] : []),
              ...(orderNumbers.size > 0 ? [{ orderNumber: { in: Array.from(orderNumbers) } }] : []),
            ],
          },
          include: {
            warehouse: { select: { id: true, code: true, name: true, city: true } },
            location: { select: { id: true, code: true } },
            orderItem: { select: { orderId: true } },
          },
          orderBy: { qtyReserved: 'desc' },
        })
      : Promise.resolve([]),
  ]);

  defaultWarehouse = defaultWh;

  const skuByVariantId = new Map<string, string>();
  for (const variant of variants) {
    const key = variant.sku.trim().toUpperCase();
    skuByVariantId.set(variant.id, key);
    variantMetaBySku.set(key, {
      variantId: variant.id,
      productId: variant.product?.id ?? variant.productId,
      productSku: variant.product?.sku ?? null,
      imageUrl:
        variant.imageUrl ?? variant.product?.thumbnailUrl ?? variant.product?.imageUrl ?? null,
    });
  }

  for (const res of activeReservations) {
    if (res.warehouse) {
      if (res.orderItem?.orderId && !warehouseByOrderKey.has(res.orderItem.orderId)) {
        warehouseByOrderKey.set(res.orderItem.orderId, res.warehouse);
      }
      if (res.orderNumber && !warehouseByOrderKey.has(res.orderNumber)) {
        warehouseByOrderKey.set(res.orderNumber, res.warehouse);
      }
    }
    if (res.location && res.variantSku) {
      const skuKey = res.variantSku.trim().toUpperCase();
      const whKey = `${res.warehouseId}:${skuKey}`;
      if (!suggestedLocationByWhSku.has(whKey)) {
        suggestedLocationByWhSku.set(whKey, { id: res.location.id, code: res.location.code });
      }
      if (!suggestedLocationBySku.has(skuKey)) {
        suggestedLocationBySku.set(skuKey, { id: res.location.id, code: res.location.code });
      }
    }
  }

  const variantIds = variants.map((v) => v.id);
  if (skus.length > 0 || variantIds.length > 0) {
    const stocks = await prisma.stock.findMany({
      where: {
        companyId,
        quantity: { gt: 0 },
        OR: [
          ...(skus.length > 0 ? [{ variantSku: { in: skus } }] : []),
          ...(variantIds.length > 0 ? [{ variantId: { in: variantIds } }] : []),
        ],
      },
      include: {
        warehouse: { select: { id: true, code: true, name: true, city: true } },
        location: { select: { id: true, code: true } },
      },
      orderBy: [{ quantity: 'desc' }, { updatedAt: 'desc' }],
    });

    for (const stock of stocks) {
      const skuKey =
        (stock.variantSku ?? '').trim().toUpperCase() ||
        (stock.variantId ? skuByVariantId.get(stock.variantId) ?? '' : '');
      if (!skuKey) continue;

      if (stock.warehouse) {
        const qty = Math.max(0, Number(stock.quantity));
        const currentBest = warehouseBySku.get(skuKey);
        if (!currentBest || qty > currentBest.quantity) {
          warehouseBySku.set(skuKey, { warehouse: stock.warehouse, quantity: qty });
        }
      }

      if (stock.location) {
        const whKey = `${stock.warehouseId}:${skuKey}`;
        if (!suggestedLocationByWhSku.has(whKey)) {
          suggestedLocationByWhSku.set(whKey, {
            id: stock.location.id,
            code: stock.location.code,
          });
        }
        if (!suggestedLocationBySku.has(skuKey)) {
          suggestedLocationBySku.set(skuKey, {
            id: stock.location.id,
            code: stock.location.code,
          });
        }
      }
    }
  }

  const repairs: Array<{ pickingId: string; warehouseId: string }> = [];
  const itemLocationRepairs: Array<{ pickingItemId: string; locationId: string }> = [];

  const dtos = records.map((record) => {
    const assignedName = record.assignedTo
      ? `${record.assignedTo.firstName} ${record.assignedTo.lastName}`.trim() ||
        record.assignedTo.email
      : record.responsibleName;

    let resolvedWarehouse: ResolvedWarehouseInfo | null = record.warehouse ?? null;
    if (!resolvedWarehouse) {
      resolvedWarehouse =
        (record.orderId ? warehouseByOrderKey.get(record.orderId) : undefined) ??
        (record.orderNumber ? warehouseByOrderKey.get(record.orderNumber) : undefined) ??
        null;
    }
    if (!resolvedWarehouse) {
      for (const item of record.items) {
        const skuKey = (item.variantSku ?? '').trim().toUpperCase();
        const match = skuKey ? warehouseBySku.get(skuKey) : undefined;
        if (match) {
          resolvedWarehouse = match.warehouse;
          break;
        }
      }
    }
    if (!resolvedWarehouse) {
      resolvedWarehouse = defaultWarehouse;
    }

    if (!record.warehouseId && resolvedWarehouse) {
      repairs.push({ pickingId: record.id, warehouseId: resolvedWarehouse.id });
    }

    const effectiveWarehouseId = record.warehouseId ?? resolvedWarehouse?.id ?? null;
    const resolvedMeta = metaByPickingId?.get(record.id);
    const effectiveOrderStatus = resolvedMeta?.orderStatus ?? record.order?.status ?? null;
    const isOrderDispatched = effectiveOrderStatus === 'DISPATCHED';

    const items: PickingOrderItemDto[] = record.items.map((item) => {
      const skuKey = (item.variantSku ?? '').trim().toUpperCase();
      const suggested =
        (effectiveWarehouseId
          ? suggestedLocationByWhSku.get(`${effectiveWarehouseId}:${skuKey}`)
          : undefined) ?? suggestedLocationBySku.get(skuKey);

      const variantMeta = skuKey ? variantMetaBySku.get(skuKey) : undefined;
      if (!item.locationId && suggested?.id) {
        itemLocationRepairs.push({ pickingItemId: item.id, locationId: suggested.id });
      }

      return {
        id: item.id,
        itemId: item.orderItemId ?? item.id,
        productId: variantMeta?.productId ?? null,
        productSku: variantMeta?.productSku ?? null,
        variantId: variantMeta?.variantId ?? null,
        productName: item.productName ?? 'Producto',
        variantSku: item.variantSku ?? '',
        imageUrl: variantMeta?.imageUrl ?? null,
        authorizedQuantity: Number(item.qtyToPick),
        preparedQuantity: isOrderDispatched ? Number(item.qtyToPick) : Number(item.qtyPicked),
        missingQuantity: Number(item.qtyMissing),
        unitPrice: Number(item.unitPrice),
        locationId: item.locationId ?? suggested?.id ?? null,
        locationCode: item.location?.code ?? suggested?.code ?? null,
      };
    });

    const sumPrepared = items.reduce((sum, item) => sum + Math.max(0, item.preparedQuantity), 0);
    const fallbackSummary = record.order
      ? summarizeOrderPayments(record.order.payments)
      : null;

    return {
      id: record.id,
      code: record.code ?? `#OP-${record.id.slice(-5)}`,
      orderNumber: record.orderNumber ?? '—',
      customerName: record.customerName ?? '—',
      authorizedUnits: record.authorizedUnits,
      authorizedValue: Number(record.authorizedValue),
      deliveryDate: record.deliveryDate ?? '',
      toBeArranged: record.toBeArranged,
      authorizedAt: record.authorizedAt.toISOString(),
      items,
      status: isOrderDispatched ? 'READY' : STATUS_MAP[record.status] ?? 'PENDING',
      preparedUnits: isOrderDispatched
        ? record.authorizedUnits
        : sumPrepared > 0
          ? Math.trunc(sumPrepared)
          : record.preparedUnits,
      responsibleId: record.assignedToId,
      responsibleName: assignedName ?? null,
      warehouseId: effectiveWarehouseId,
      warehouseCode: resolvedWarehouse?.code ?? null,
      warehouseName: resolvedWarehouse?.name ?? null,
      warehouseCity: resolvedWarehouse?.city ?? null,
      notes: record.notes ?? null,
      orderStatus: effectiveOrderStatus,
      paymentsCount: resolvedMeta?.paymentsCount ?? fallbackSummary?.count ?? 0,
      paymentsTotal: resolvedMeta?.paymentsTotal ?? fallbackSummary?.total ?? 0,
      deliveryAddress:
        resolvedMeta?.deliveryAddress ?? record.order?.deliveryAddress ?? null,
      deliveryCity: resolvedMeta?.deliveryCity ?? record.order?.deliveryCity ?? null,
      deliverySector:
        resolvedMeta?.deliverySector ?? record.order?.deliverySector ?? null,
      customerPhone:
        resolvedMeta?.customerPhone ??
        record.order?.receiverPhone ??
        record.order?.customerPhone ??
        null,
      deliveryTimeWindow:
        resolvedMeta?.deliveryTimeWindow ??
        buildDeliveryTimeWindow(
          record.order?.preferredTimeFrom,
          record.order?.preferredTimeTo
        ),
    };
  });

  if (repairs.length > 0 || itemLocationRepairs.length > 0) {
    await Promise.all([
      ...repairs.map((repair) =>
        prisma.pickingOrder
          .update({
            where: { id: repair.pickingId },
            data: { warehouseId: repair.warehouseId },
          })
          .catch(() => undefined)
      ),
      ...itemLocationRepairs.map((repair) =>
        prisma.pickingItem
          .update({
            where: { id: repair.pickingItemId },
            data: { locationId: repair.locationId },
          })
          .catch(() => undefined)
      ),
    ]);
  }

  return dtos;
}

async function findPickingRecord(companyId: string, idOrCode: string): Promise<PickingRecord | null> {
  const raw = idOrCode.trim();
  const normalizedCode = raw.startsWith('#') ? raw : `#${raw}`;
  const withoutHash = raw.replace(/^#/, '');

  return prisma.pickingOrder.findFirst({
    where: {
      companyId,
      deletedAt: null,
      OR: [
        { id: raw },
        { code: raw },
        { code: normalizedCode },
        { code: withoutHash },
        { orderNumber: raw },
      ],
    },
    include: pickingInclude,
  });
}

async function ensurePickingOrdersForEligibleOrders(actor: AuthUser): Promise<void> {
  const companyId = actor.companyId;
  const candidateOrders = await prisma.order.findMany({
    where: {
      companyId,
      deletedAt: null,
      archivedAt: null,
      status: { in: ['PICKING', 'DISPATCHED'] },
    },
    select: {
      id: true,
      number: true,
      status: true,
      customerName: true,
      total: true,
      preferredDate: true,
      payments: {
        where: { deletedAt: null },
        select: { amount: true, status: true },
      },
      items: {
        orderBy: { sortOrder: 'asc' },
        select: {
          id: true,
          productName: true,
          variantSku: true,
          quantity: true,
          unitPrice: true,
        },
      },
      pickingOrders: {
        where: { deletedAt: null },
        select: { id: true, status: true, authorizedUnits: true },
      },
    },
  });

  const eligibleWithPayments = candidateOrders.filter(
    (order) => summarizeOrderPayments(order.payments).hasRegisteredPayments
  );

  const missingOrders = eligibleWithPayments.filter((order) => order.pickingOrders.length === 0);

  const pickingOrdersToComplete = eligibleWithPayments
    .filter((order) => order.status === 'DISPATCHED')
    .flatMap((order) =>
      order.pickingOrders.filter((po) => po.status !== 'READY' && po.status !== 'COMPLETED')
    );

  if (pickingOrdersToComplete.length > 0) {
    await prisma.$transaction(async (tx) => {
      for (const po of pickingOrdersToComplete) {
        const items = await tx.pickingItem.findMany({
          where: { pickingOrderId: po.id },
          select: { id: true, qtyToPick: true },
        });
        for (const item of items) {
          await tx.pickingItem.update({
            where: { id: item.id },
            data: { qtyPicked: item.qtyToPick },
          });
        }
        await tx.pickingOrder.update({
          where: { id: po.id },
          data: {
            status: 'READY',
            preparedUnits: po.authorizedUnits,
          },
        });
      }
    });
  }

  if (missingOrders.length === 0) {
    return;
  }

  const existingCodesRows = await prisma.pickingOrder.findMany({
    where: { companyId, code: { not: null } },
    select: { code: true },
  });

  const usedCodes = new Set(
    existingCodesRows
      .map((row) => row.code)
      .filter((code): code is string => typeof code === 'string' && code.length > 0)
  );

  for (const order of missingOrders) {
    const suffix = order.number.slice(-3);
    let seq = 1;
    let code = `#OP-${suffix}-${String(seq).padStart(2, '0')}`;
    while (usedCodes.has(code)) {
      seq += 1;
      code = `#OP-${suffix}-${String(seq).padStart(2, '0')}`;
    }
    usedCodes.add(code);

    const authorizedUnits = Math.max(
      0,
      Math.trunc(order.items.reduce((sum, item) => sum + Number(item.quantity), 0))
    );
    const isDispatched = order.status === 'DISPATCHED';

    const resolved = await resolveWarehouseForPickingItems(companyId, {
      orderId: order.id,
      orderNumber: order.number,
      skus: order.items.map((item) => item.variantSku),
    });

    await prisma.pickingOrder.create({
      data: {
        companyId,
        orderId: order.id,
        warehouseId: resolved.warehouse?.id ?? null,
        createdById: actor.id,
        code,
        orderNumber: order.number,
        customerName: order.customerName,
        authorizedUnits,
        authorizedValue: Number(order.total),
        preparedUnits: isDispatched ? authorizedUnits : 0,
        deliveryDate: order.preferredDate ? order.preferredDate.toISOString().slice(0, 10) : '',
        toBeArranged: !order.preferredDate,
        authorizedAt: new Date(),
        status: isDispatched ? 'READY' : 'PENDING',
        items: {
          create: order.items.map((item) => {
            const skuKey = item.variantSku.trim().toUpperCase();
            const suggestedLoc = resolved.locationBySku.get(skuKey);
            return {
              orderItemId: item.id,
              ...(suggestedLoc ? { locationId: suggestedLoc.id } : {}),
              productName: item.productName,
              variantSku: item.variantSku,
              qtyToPick: item.quantity,
              qtyPicked: isDispatched ? item.quantity : 0,
              unitPrice: item.unitPrice,
            };
          }),
        },
      },
    });
  }
}

export async function listPickingOrders(actor: AuthUser): Promise<PickingOrderDto[]> {
  await ensurePickingOrdersForEligibleOrders(actor);

  const rows = await prisma.pickingOrder.findMany({
    where: { companyId: actor.companyId, deletedAt: null },
    orderBy: { authorizedAt: 'desc' },
    include: pickingInclude,
  });

  const unlinkedOrderNumbers = Array.from(
    new Set(
      rows
        .filter((row) => !row.order && row.orderNumber)
        .map((row) => row.orderNumber!.replace(/^#/, '').trim().toUpperCase())
        .filter(Boolean)
    )
  );

  const fallbackOrdersByNumber = new Map<
    string,
    {
      id: string;
      number: string;
      status: string;
      deletedAt: Date | null;
      archivedAt: Date | null;
      deliveryAddress: string | null;
      deliveryCity: string | null;
      deliverySector: string | null;
      customerPhone: string | null;
      receiverPhone: string | null;
      preferredTimeFrom: string | null;
      preferredTimeTo: string | null;
      payments: Array<{ amount: Prisma.Decimal; status: string }>;
    }
  >();

  if (unlinkedOrderNumbers.length > 0) {
    const matchedOrders = await prisma.order.findMany({
      where: {
        companyId: actor.companyId,
        deletedAt: null,
        number: { in: unlinkedOrderNumbers },
      },
      select: {
        id: true,
        number: true,
        status: true,
        deletedAt: true,
        archivedAt: true,
        deliveryAddress: true,
        deliveryCity: true,
        deliverySector: true,
        customerPhone: true,
        receiverPhone: true,
        preferredTimeFrom: true,
        preferredTimeTo: true,
        payments: {
          where: { deletedAt: null },
          select: { amount: true, status: true },
        },
      },
    });
    for (const order of matchedOrders) {
      fallbackOrdersByNumber.set(order.number.toUpperCase(), order);
    }
  }

  const eligibleRows: PickingRecord[] = [];
  const metaByPickingId = new Map<string, PickingOrderResolvedMeta>();

  for (const row of rows) {
    const normalizedNumber = row.orderNumber
      ? row.orderNumber.replace(/^#/, '').trim().toUpperCase()
      : '';
    const parentOrder =
      row.order ?? (normalizedNumber ? fallbackOrdersByNumber.get(normalizedNumber) ?? null : null);

    if (!parentOrder) {
      continue;
    }
    if (parentOrder.deletedAt !== null || parentOrder.archivedAt !== null) {
      continue;
    }
    if (!PICKING_ELIGIBLE_ORDER_STATUSES.has(parentOrder.status)) {
      continue;
    }

    const paymentSummary = summarizeOrderPayments(parentOrder.payments);
    if (!paymentSummary.hasRegisteredPayments) {
      continue;
    }

    eligibleRows.push(row);
    metaByPickingId.set(row.id, {
      orderStatus: parentOrder.status,
      paymentsCount: paymentSummary.count,
      paymentsTotal: paymentSummary.total,
      deliveryAddress: parentOrder.deliveryAddress ?? null,
      deliveryCity: parentOrder.deliveryCity ?? null,
      deliverySector: parentOrder.deliverySector ?? null,
      customerPhone: parentOrder.receiverPhone ?? parentOrder.customerPhone ?? null,
      deliveryTimeWindow: buildDeliveryTimeWindow(
        parentOrder.preferredTimeFrom,
        parentOrder.preferredTimeTo
      ),
    });
  }

  return hydratePickingDtos(actor.companyId, eligibleRows, metaByPickingId);
}

export async function getPickingOrderById(
  actor: AuthUser,
  idOrCode: string
): Promise<PickingOrderDto> {
  const record = await findPickingRecord(actor.companyId, idOrCode);
  if (!record) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      'Orden de picking no encontrada.',
      'PICKING_NOT_FOUND'
    );
  }
  const [dto] = await hydratePickingDtos(actor.companyId, [record]);
  if (!dto) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      'Orden de picking no encontrada.',
      'PICKING_NOT_FOUND'
    );
  }
  return dto;
}

async function syncParentOrderStatusFromPicking(
  companyId: string,
  orderId: string | null,
  actorId: string | null,
  note: string
): Promise<void> {
  if (!orderId) {
    return;
  }

  const [order, pickingOrders] = await Promise.all([
    prisma.order.findFirst({
      where: { id: orderId, companyId, deletedAt: null },
      select: { id: true, status: true },
    }),
    prisma.pickingOrder.findMany({
      where: { companyId, orderId, deletedAt: null },
      select: { id: true, status: true },
    }),
  ]);

  if (!order || pickingOrders.length === 0) {
    return;
  }

  if (
    order.status === 'CANCELLED' ||
    order.status === 'DELIVERED' ||
    order.status === 'IN_TRANSIT'
  ) {
    return;
  }

  const allReady = pickingOrders.every(
    (po) => po.status === 'READY' || po.status === 'COMPLETED'
  );

  let targetStatus: 'PICKING' | 'DISPATCHED' | null = null;
  if (allReady && (order.status === 'RESERVED' || order.status === 'PICKING')) {
    targetStatus = 'DISPATCHED';
  } else if (!allReady && order.status === 'RESERVED') {
    targetStatus = 'PICKING';
  }

  if (!targetStatus || targetStatus === order.status) {
    return;
  }

  const actorUser = actorId
    ? await prisma.user.findUnique({
        where: { id: actorId },
        select: { firstName: true, lastName: true },
      })
    : null;
  const changedByName = actorUser
    ? `${actorUser.firstName} ${actorUser.lastName}`.trim() || null
    : null;

  await prisma.$transaction([
    prisma.order.update({
      where: { id: order.id },
      data: { status: targetStatus },
    }),
    prisma.orderStatusHistory.create({
      data: {
        orderId: order.id,
        fromStatus: order.status,
        toStatus: targetStatus,
        changedById: actorId,
        changedByName,
        note,
      },
    }),
  ]);
}

export async function syncPickingOrders(
  actor: AuthUser,
  orders: Array<{
    code: string;
    orderNumber: string;
    customerName: string;
    authorizedUnits: number;
    authorizedValue: number;
    deliveryDate: string;
    toBeArranged: boolean;
    authorizedAt?: string;
    warehouseId?: string | null;
    warehouseCode?: string | null;
    items: Array<{
      itemId?: string;
      productName: string;
      variantSku: string;
      authorizedQuantity: number;
      unitPrice: number;
    }>;
  }>
): Promise<PickingOrderDto[]> {
  const companyId = actor.companyId;
  const touchedOrderIds = new Set<string>();

  for (const input of orders) {
    const existing = await prisma.pickingOrder.findFirst({
      where: { companyId, code: input.code, deletedAt: null },
      select: { id: true, orderId: true },
    });
    if (existing) {
      if (existing.orderId) touchedOrderIds.add(existing.orderId);
      continue;
    }

    let warehouseId: string | null = input.warehouseId ?? null;
    if (!warehouseId && input.warehouseCode) {
      const wh = await prisma.warehouse.findFirst({
        where: { branch: { companyId }, code: input.warehouseCode, deletedAt: null },
        select: { id: true },
      });
      warehouseId = wh?.id ?? null;
    }

    const order = await prisma.order.findFirst({
      where: { companyId, number: input.orderNumber, deletedAt: null },
      select: { id: true },
    });

    const resolved = await resolveWarehouseForPickingItems(companyId, {
      orderId: order?.id ?? null,
      orderNumber: input.orderNumber,
      skus: input.items.map((item) => item.variantSku),
    });
    if (!warehouseId) {
      warehouseId = resolved.warehouse?.id ?? null;
    }

    await prisma.pickingOrder.create({
      data: {
        companyId,
        orderId: order?.id ?? null,
        warehouseId,
        createdById: actor.id,
        code: input.code,
        orderNumber: input.orderNumber,
        customerName: input.customerName,
        authorizedUnits: input.authorizedUnits,
        authorizedValue: input.authorizedValue,
        deliveryDate: input.deliveryDate,
        toBeArranged: input.toBeArranged,
        authorizedAt: input.authorizedAt ? new Date(input.authorizedAt) : new Date(),
        status: 'PENDING',
        items: {
          create: input.items.map((item) => {
            const skuKey = item.variantSku.trim().toUpperCase();
            const suggestedLoc = resolved.locationBySku.get(skuKey);
            return {
              ...(item.itemId ? { orderItemId: item.itemId } : {}),
              ...(suggestedLoc ? { locationId: suggestedLoc.id } : {}),
              productName: item.productName,
              variantSku: item.variantSku,
              qtyToPick: item.authorizedQuantity,
              unitPrice: item.unitPrice,
            };
          }),
        },
      },
    });

    if (order?.id) {
      touchedOrderIds.add(order.id);
    }
  }

  for (const orderId of touchedOrderIds) {
    await syncParentOrderStatusFromPicking(
      companyId,
      orderId,
      actor.id,
      'Estado actualizado automáticamente desde orden de preparación (picking).'
    );
  }

  return listPickingOrders(actor);
}

export async function assignPickingResponsible(
  actor: AuthUser,
  id: string,
  input: {
    responsibleId?: string | null;
    responsibleName?: string | null;
    status?: PickingOrderStatus;
    preparedUnits?: number;
  }
): Promise<PickingOrderDto> {
  const companyId = actor.companyId;
  const current = await findPickingRecord(companyId, id);
  if (!current) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      'Orden de picking no encontrada.',
      'PICKING_NOT_FOUND'
    );
  }

  const data: Prisma.PickingOrderUpdateInput = {};

  if (input.responsibleId !== undefined) {
    if (input.responsibleId === null) {
      data.assignedTo = { disconnect: true };
      data.responsibleName = null;
    } else {
      const user = await prisma.user.findFirst({
        where: { id: input.responsibleId, companyId, deletedAt: null, isActive: true },
        select: { firstName: true, lastName: true, email: true },
      });
      if (!user) {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          'El usuario asignado no pertenece a la empresa.',
          'PICKING_USER_NOT_FOUND'
        );
      }
      data.assignedTo = { connect: { id: input.responsibleId } };
      data.responsibleName =
        `${user.firstName} ${user.lastName}`.trim() || user.email || input.responsibleName || null;
    }
  } else if (input.responsibleName !== undefined) {
    data.responsibleName = input.responsibleName;
  }

  if (input.status !== undefined) {
    data.status = input.status;
  }
  if (input.preparedUnits !== undefined) {
    data.preparedUnits = input.preparedUnits;
  }

  const updated = await prisma.pickingOrder.update({
    where: { id: current.id },
    data,
    include: pickingInclude,
  });

  if (current.orderId) {
    await syncParentOrderStatusFromPicking(
      companyId,
      current.orderId,
      actor.id,
      input.status === 'READY'
        ? `Preparación finalizada (${current.code ?? current.id}). Listo para despacho.`
        : `Orden de preparación actualizada (${current.code ?? current.id}).`
    );
  }

  const [dto] = await hydratePickingDtos(companyId, [updated]);
  return dto!;
}

export async function updatePickingItem(
  actor: AuthUser,
  orderIdOrCode: string,
  itemId: string,
  input: {
    preparedQuantity?: number;
    missingQuantity?: number;
    locationId?: string | null;
    note?: string;
  }
): Promise<PickingOrderDto> {
  const companyId = actor.companyId;
  const order = await findPickingRecord(companyId, orderIdOrCode);
  if (!order) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      'Orden de picking no encontrada.',
      'PICKING_NOT_FOUND'
    );
  }

  const targetItem = order.items.find(
    (item) => item.id === itemId || item.orderItemId === itemId
  );
  if (!targetItem) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      'Producto no encontrado en la orden de picking.',
      'PICKING_ITEM_NOT_FOUND'
    );
  }

  const requiredQty = Math.max(0, Math.trunc(Number(targetItem.qtyToPick)));

  if (input.preparedQuantity !== undefined && input.preparedQuantity > requiredQty) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      `La cantidad preparada no puede superar la requerida (${requiredQty}).`,
      'PICKING_QTY_EXCEEDED'
    );
  }
  if (input.missingQuantity !== undefined && input.missingQuantity > requiredQty) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      `La cantidad con incidencia no puede superar la requerida (${requiredQty}).`,
      'PICKING_MISSING_EXCEEDED'
    );
  }

  if (input.locationId) {
    const location = await prisma.warehouseLocation.findFirst({
      where: {
        id: input.locationId,
        deletedAt: null,
        warehouse: { branch: { companyId }, deletedAt: null },
      },
      select: { id: true },
    });
    if (!location) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'La ubicación seleccionada no es válida.',
        'PICKING_LOCATION_NOT_FOUND'
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.pickingItem.update({
      where: { id: targetItem.id },
      data: {
        ...(input.preparedQuantity !== undefined ? { qtyPicked: input.preparedQuantity } : {}),
        ...(input.missingQuantity !== undefined ? { qtyMissing: input.missingQuantity } : {}),
        ...(input.locationId !== undefined ? { locationId: input.locationId } : {}),
      },
    });

    const refreshedItems = await tx.pickingItem.findMany({
      where: { pickingOrderId: order.id },
      select: { qtyPicked: true },
    });

    const preparedUnits = Math.trunc(
      refreshedItems.reduce((sum, item) => sum + Math.max(0, Number(item.qtyPicked)), 0)
    );

    const nextNotes = input.note
      ? [
          order.notes?.trim(),
          `[${new Date().toISOString().slice(0, 16).replace('T', ' ')}] ${
            targetItem.variantSku || targetItem.productName || 'Producto'
          }: ${input.note}`,
        ]
          .filter(Boolean)
          .join('\n')
      : undefined;

    await tx.pickingOrder.update({
      where: { id: order.id },
      data: {
        preparedUnits,
        ...(preparedUnits > 0 && (order.status === 'PENDING' || order.status === 'ASSIGNED')
          ? { status: 'IN_PROGRESS' }
          : {}),
        ...(nextNotes !== undefined ? { notes: nextNotes } : {}),
      },
    });
  });

  if (order.orderId) {
    await syncParentOrderStatusFromPicking(
      companyId,
      order.orderId,
      actor.id,
      `Avance de preparación actualizado (${order.code ?? order.id}).`
    );
  }

  return getPickingOrderById(actor, order.id);
}
