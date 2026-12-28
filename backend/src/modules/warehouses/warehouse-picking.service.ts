import type { PickingOrderStatus, Prisma } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/api-error';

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
  status: 'PENDING' | 'IN_PROGRESS' | 'IN_TRANSFER' | 'READY';
  preparedUnits: number;
  responsibleId: string | null;
  responsibleName: string | null;
  warehouseId: string | null;
  warehouseCode: string | null;
  warehouseName: string | null;
  warehouseCity: string | null;
  notes: string | null;
}

const pickingInclude = {
  warehouse: { select: { id: true, code: true, name: true, city: true } },
  assignedTo: { select: { id: true, firstName: true, lastName: true, email: true } },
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
  IN_PROGRESS: 'IN_PROGRESS',
  IN_TRANSFER: 'IN_TRANSFER',
  READY: 'READY',
  COMPLETED: 'READY',
  CANCELLED: 'PENDING',
};

async function hydratePickingDtos(
  companyId: string,
  records: PickingRecord[]
): Promise<PickingOrderDto[]> {
  if (records.length === 0) {
    return [];
  }

  const skuSet = new Set<string>();
  for (const record of records) {
    for (const item of record.items) {
      const sku = (item.variantSku ?? '').trim();
      if (sku) {
        skuSet.add(sku);
      }
    }
  }
  const skus = Array.from(skuSet);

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

  if (skus.length > 0) {
    const [variants, stocks] = await Promise.all([
      prisma.productVariant.findMany({
        where: { companyId, deletedAt: null, sku: { in: skus } },
        select: {
          id: true,
          productId: true,
          sku: true,
          imageUrl: true,
          product: { select: { id: true, sku: true, thumbnailUrl: true, imageUrl: true } },
        },
      }),
      prisma.stock.findMany({
        where: {
          companyId,
          variantSku: { in: skus },
          locationId: { not: null },
          quantity: { gt: 0 },
        },
        include: {
          location: { select: { id: true, code: true } },
        },
        orderBy: [{ quantity: 'desc' }, { updatedAt: 'desc' }],
      }),
    ]);

    for (const variant of variants) {
      const key = variant.sku.trim().toUpperCase();
      variantMetaBySku.set(key, {
        variantId: variant.id,
        productId: variant.product?.id ?? variant.productId,
        productSku: variant.product?.sku ?? null,
        imageUrl:
          variant.imageUrl ?? variant.product?.thumbnailUrl ?? variant.product?.imageUrl ?? null,
      });
    }

    for (const stock of stocks) {
      if (!stock.location || !stock.variantSku) continue;
      const skuKey = stock.variantSku.trim().toUpperCase();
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

  return records.map((record) => {
    const assignedName = record.assignedTo
      ? `${record.assignedTo.firstName} ${record.assignedTo.lastName}`.trim() ||
        record.assignedTo.email
      : record.responsibleName;

    const items: PickingOrderItemDto[] = record.items.map((item) => {
      const skuKey = (item.variantSku ?? '').trim().toUpperCase();
      const suggested =
        (record.warehouseId
          ? suggestedLocationByWhSku.get(`${record.warehouseId}:${skuKey}`)
          : undefined) ?? suggestedLocationBySku.get(skuKey);

      const variantMeta = skuKey ? variantMetaBySku.get(skuKey) : undefined;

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
        preparedQuantity: Number(item.qtyPicked),
        missingQuantity: Number(item.qtyMissing),
        unitPrice: Number(item.unitPrice),
        locationId: item.locationId ?? suggested?.id ?? null,
        locationCode: item.location?.code ?? suggested?.code ?? null,
      };
    });

    const sumPrepared = items.reduce((sum, item) => sum + Math.max(0, item.preparedQuantity), 0);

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
      status: STATUS_MAP[record.status] ?? 'PENDING',
      preparedUnits: sumPrepared > 0 ? Math.trunc(sumPrepared) : record.preparedUnits,
      responsibleId: record.assignedToId,
      responsibleName: assignedName ?? null,
      warehouseId: record.warehouseId,
      warehouseCode: record.warehouse?.code ?? null,
      warehouseName: record.warehouse?.name ?? null,
      warehouseCity: record.warehouse?.city ?? null,
      notes: record.notes ?? null,
    };
  });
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

export async function listPickingOrders(actor: AuthUser): Promise<PickingOrderDto[]> {
  const rows = await prisma.pickingOrder.findMany({
    where: { companyId: actor.companyId, deletedAt: null },
    orderBy: { authorizedAt: 'desc' },
    include: pickingInclude,
  });
  return hydratePickingDtos(actor.companyId, rows);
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

  for (const input of orders) {
    const existing = await prisma.pickingOrder.findFirst({
      where: { companyId, code: input.code, deletedAt: null },
      select: { id: true },
    });
    if (existing) continue;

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
          create: input.items.map((item) => ({
            productName: item.productName,
            variantSku: item.variantSku,
            qtyToPick: item.authorizedQuantity,
            unitPrice: item.unitPrice,
          })),
        },
      },
    });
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
        ...(preparedUnits > 0 && order.status === 'PENDING' ? { status: 'IN_PROGRESS' } : {}),
        ...(nextNotes !== undefined ? { notes: nextNotes } : {}),
      },
    });
  });

  return getPickingOrderById(actor, order.id);
}
