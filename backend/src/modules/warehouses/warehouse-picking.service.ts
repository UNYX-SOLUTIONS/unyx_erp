import type { PickingOrderStatus, Prisma } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/api-error';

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
  items: Array<{
    itemId: string;
    productName: string;
    variantSku: string;
    authorizedQuantity: number;
    unitPrice: number;
  }>;
  status: 'PENDING' | 'IN_PROGRESS' | 'IN_TRANSFER' | 'READY';
  preparedUnits: number;
  responsibleId: string | null;
  responsibleName: string | null;
  warehouseId: string | null;
  warehouseCode: string | null;
}

const pickingInclude = {
  warehouse: { select: { id: true, code: true } },
  assignedTo: { select: { id: true, firstName: true, lastName: true, email: true } },
  items: true,
} as const;

type PickingRecord = Prisma.PickingOrderGetPayload<{ include: typeof pickingInclude }>;

function toPickingDto(record: PickingRecord): PickingOrderDto {
  const assignedName = record.assignedTo
    ? `${record.assignedTo.firstName} ${record.assignedTo.lastName}`.trim() || record.assignedTo.email
    : record.responsibleName;

  const statusMap: Record<string, PickingOrderDto['status']> = {
    PENDING: 'PENDING',
    IN_PROGRESS: 'IN_PROGRESS',
    IN_TRANSFER: 'IN_TRANSFER',
    READY: 'READY',
    COMPLETED: 'READY',
    CANCELLED: 'PENDING',
  };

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
    items: record.items.map((item) => ({
      itemId: item.orderItemId ?? item.id,
      productName: item.productName ?? 'Producto',
      variantSku: item.variantSku ?? '',
      authorizedQuantity: Number(item.qtyToPick),
      unitPrice: Number(item.unitPrice),
    })),
    status: statusMap[record.status] ?? 'PENDING',
    preparedUnits: record.preparedUnits,
    responsibleId: record.assignedToId,
    responsibleName: assignedName ?? null,
    warehouseId: record.warehouseId,
    warehouseCode: record.warehouse?.code ?? null,
  };
}

export async function listPickingOrders(actor: AuthUser): Promise<PickingOrderDto[]> {
  const rows = await prisma.pickingOrder.findMany({
    where: { companyId: actor.companyId, deletedAt: null },
    orderBy: { authorizedAt: 'desc' },
    include: pickingInclude,
  });
  return rows.map(toPickingDto);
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
        where: { companyId, code: input.warehouseCode, deletedAt: null },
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
            companyId,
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
    responsibleId: string | null;
    responsibleName?: string | null;
    status?: PickingOrderStatus;
    preparedUnits?: number;
  }
): Promise<PickingOrderDto> {
  const companyId = actor.companyId;
  const current = await prisma.pickingOrder.findFirst({
    where: { id, companyId, deletedAt: null },
    select: { id: true },
  });
  if (!current) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Orden de picking no encontrada.', 'PICKING_NOT_FOUND');
  }

  let resolvedName: string | null = input.responsibleName ?? null;
  if (input.responsibleId) {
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
    resolvedName = `${user.firstName} ${user.lastName}`.trim() || user.email;
  } else if (input.responsibleId === null) {
    resolvedName = null;
  }

  const updated = await prisma.pickingOrder.update({
    where: { id },
    data: {
      assignedToId: input.responsibleId,
      responsibleName: resolvedName,
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.preparedUnits !== undefined ? { preparedUnits: input.preparedUnits } : {}),
    },
    include: pickingInclude,
  });

  return toPickingDto(updated);
}
