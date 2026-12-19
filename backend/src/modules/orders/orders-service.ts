import { StatusCodes } from 'http-status-codes';
import {
  OrderDeliveryModality,
  Prisma,
  type Order,
  type OrderItem,
  type OrderStatusHistory,
} from '@prisma/client';
import type { AltosaOrderValidationItem } from '../../integrations/altosa/altosa-order-types';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/api-error';
import { writeAudit } from '../../utils/audit';
import { buildPaginationMeta, getPagination } from '../../utils/pagination';
import {
  validateOrderForCreation,
  validateOrderForReservation,
  type ReservationPriceChange,
  type ValidatedOrderItemSnapshot,
} from './orders-altosa.service';
import {
  computeLineTotals,
  sumOrderTotals,
  type OrderTotalsSnapshot,
} from './orders-calculations';
import { syncOrderStatusToKommo } from './orders-kommo.service';
import { canTransitionOrderStatus, ORDER_STATUS_TRANSITIONS } from './orders-state-machine';
import type {
  CreateOrderInput,
  ListOrdersQuery,
  OrderContactDto,
  OrderDetailDto,
  OrderItemDto,
  OrderListResult,
  OrderStatusHistoryDto,
  OrderSummaryDto,
  UpdateOrderStatusInput,
} from './types/orders.types';

interface CustomerSnapshot {
  id: string | null;
  name: string;
  taxId: string | null;
  email: string | null;
  phone: string | null;
  contactName: string | null;
  contactPhone: string | null;
}

interface ResponsibleSnapshot {
  id: string;
  name: string | null;
}

interface ComputedOrderItemData {
  variantId: string | null;
  altosaProductId: string | null;
  altosaVariantId: string | null;
  productSku: string;
  variantSku: string;
  productName: string;
  variantName: string | null;
  productLine: string | null;
  imageUrl: string | null;
  quantity: Prisma.Decimal;
  unitPrice: Prisma.Decimal;
  discountPercent: Prisma.Decimal;
  discountAmount: Prisma.Decimal;
  taxRate: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  subtotal: Prisma.Decimal;
  total: Prisma.Decimal;
  notes: string | null;
  sortOrder: number;
}

interface ComputedOrderItem {
  data: ComputedOrderItemData;
  gross: Prisma.Decimal;
}

type OrderItemWithVariant = OrderItem & {
  variant?: {
    imageUrl: string | null;
    product?: { thumbnailUrl: string | null; imageUrl: string | null } | null;
  } | null;
};

type OrderSummaryRecord = Order & { _count: { items: number } };
type OrderDetailRecord = Order & {
  items: OrderItemWithVariant[];
  statusHistory: OrderStatusHistory[];
};

function formatOrderNumber(sequence: number): string {
  return `PED-${String(sequence).padStart(4, '0')}`;
}

function parseOrderContacts(value: Prisma.JsonValue | null): OrderContactDto[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return [];
    }
    const record = entry as Record<string, unknown>;
    if (typeof record.id !== 'string' || typeof record.name !== 'string') {
      return [];
    }
    return [
      {
        id: record.id,
        name: record.name,
        phone: typeof record.phone === 'string' ? record.phone : null,
        email: typeof record.email === 'string' ? record.email : null,
        company: typeof record.company === 'string' ? record.company : null,
        isMain: record.isMain === true,
      },
    ];
  });
}

function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function toDateOnly(value: Date | null): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

async function resolveActorName(actor: AuthUser): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { id: actor.id },
    select: { firstName: true, lastName: true },
  });
  if (!user) {
    return null;
  }
  return `${user.firstName} ${user.lastName}`.trim() || null;
}

async function resolveResponsible(
  actor: AuthUser,
  responsibleId: string | undefined,
  actorName: string | null
): Promise<ResponsibleSnapshot> {
  if (!responsibleId) {
    return { id: actor.id, name: actorName };
  }

  const user = await prisma.user.findFirst({
    where: { id: responsibleId, companyId: actor.companyId, deletedAt: null },
    select: { id: true, firstName: true, lastName: true },
  });

  if (!user) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      'Responsable no encontrado',
      'ORDER_RESPONSIBLE_NOT_FOUND'
    );
  }

  return {
    id: user.id,
    name: `${user.firstName} ${user.lastName}`.trim() || null,
  };
}

async function resolveCustomer(
  actor: AuthUser,
  input: CreateOrderInput['customer']
): Promise<CustomerSnapshot> {
  const snapshot: CustomerSnapshot = {
    id: null,
    name: input.name,
    taxId: input.taxId || null,
    email: input.email || null,
    phone: input.phone || null,
    contactName: input.contactName || null,
    contactPhone: input.contactPhone || null,
  };

  if (!input.id) {
    return snapshot;
  }

  const customer = await prisma.customer.findFirst({
    where: { id: input.id, companyId: actor.companyId, deletedAt: null },
    select: { id: true, name: true, taxId: true, email: true, phone: true },
  });

  if (!customer) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Cliente no encontrado', 'ORDER_CUSTOMER_NOT_FOUND');
  }

  return {
    ...snapshot,
    id: customer.id,
    name: customer.name,
    taxId: customer.taxId ?? snapshot.taxId,
    email: customer.email ?? snapshot.email,
    phone: customer.phone ?? snapshot.phone,
  };
}

function computeOrderItem(
  item: ValidatedOrderItemSnapshot,
  sortOrder: number
): ComputedOrderItem {
  const quantity = new Prisma.Decimal(item.quantity);
  const unitPrice = new Prisma.Decimal(item.unitPrice);
  const discountPercent = new Prisma.Decimal(item.discountPercent);
  const taxRate = new Prisma.Decimal(item.taxRate);
  const totals = computeLineTotals({
    quantity,
    unitPrice,
    discountPercent,
    taxRate,
  });

  return {
    data: {
      variantId: item.variantId,
      altosaProductId: item.altosaProductId,
      altosaVariantId: item.altosaVariantId,
      productSku: item.productSku,
      variantSku: item.variantSku,
      productName: item.productName,
      variantName: item.variantName,
      productLine: item.productLine,
      imageUrl: item.imageUrl,
      quantity,
      unitPrice,
      discountPercent,
      discountAmount: totals.discountAmount,
      taxRate,
      taxAmount: totals.taxAmount,
      subtotal: totals.subtotal,
      total: totals.total,
      notes: item.notes,
      sortOrder,
    },
    gross: totals.gross,
  };
}

function toOrderItemDto(item: OrderItemWithVariant): OrderItemDto {
  return {
    id: item.id,
    altosaProductId: item.altosaProductId,
    altosaVariantId: item.altosaVariantId,
    productSku: item.productSku,
    variantSku: item.variantSku,
    productName: item.productName,
    variantName: item.variantName,
    productLine: item.productLine,
    imageUrl:
      item.imageUrl ??
      item.variant?.imageUrl ??
      item.variant?.product?.thumbnailUrl ??
      item.variant?.product?.imageUrl ??
      null,
    quantity: Number(item.quantity),
    unitPrice: Number(item.unitPrice),
    discountPercent: Number(item.discountPercent),
    discountAmount: Number(item.discountAmount),
    taxRate: Number(item.taxRate),
    taxAmount: Number(item.taxAmount),
    subtotal: Number(item.subtotal),
    total: Number(item.total),
    notes: item.notes,
    sortOrder: item.sortOrder,
  };
}

function toOrderStatusHistoryDto(entry: OrderStatusHistory): OrderStatusHistoryDto {
  return {
    id: entry.id,
    fromStatus: entry.fromStatus,
    toStatus: entry.toStatus,
    changedById: entry.changedById,
    changedByName: entry.changedByName,
    note: entry.note,
    metadata: entry.metadata,
    createdAt: entry.createdAt.toISOString(),
  };
}

function toOrderSummaryDto(order: Order, itemCount: number): OrderSummaryDto {
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    channel: order.channel,
    currency: order.currency,
    customerId: order.customerId,
    customerName: order.customerName,
    customerTaxId: order.customerTaxId,
    leadId: order.leadId,
    leadCode: order.leadCode,
    leadName: order.leadName,
    responsibleId: order.responsibleId,
    responsibleName: order.responsibleName,
    itemCount,
    total: Number(order.total),
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    archivedAt: order.archivedAt ? order.archivedAt.toISOString() : null,
  };
}

function toOrderDetailDto(order: OrderDetailRecord): OrderDetailDto {
  return {
    ...toOrderSummaryDto(order, order.items.length),
    customer: {
      id: order.customerId,
      name: order.customerName,
      taxId: order.customerTaxId,
      email: order.customerEmail,
      phone: order.customerPhone,
      contactName: order.contactName,
      contactPhone: order.contactPhone,
    },
    contacts: parseOrderContacts(order.contacts),
    lead: {
      id: order.leadId,
      code: order.leadCode,
      name: order.leadName,
      stage: order.leadStage,
    },
    delivery: {
      modality: order.deliveryModality,
      address: order.deliveryAddress,
      city: order.deliveryCity,
      sector: order.deliverySector,
      contactName: order.receiverName,
      contactPhone: order.receiverPhone,
      preferredDate: toDateOnly(order.preferredDate),
      preferredTimeFrom: order.preferredTimeFrom,
      preferredTimeTo: order.preferredTimeTo,
      notes: order.deliveryNotes,
    },
    items: order.items.map(toOrderItemDto),
    totals: {
      subtotal: Number(order.subtotal),
      discount: Number(order.discountTotal),
      base: Number(order.subtotal.minus(order.discountTotal)),
      tax: Number(order.taxTotal),
      total: Number(order.total),
    },
    statusHistory: order.statusHistory.map(toOrderStatusHistoryDto),
    notes: order.notes,
    kommoSyncedAt: order.kommoSyncedAt ? order.kommoSyncedAt.toISOString() : null,
    createdById: order.createdById,
  };
}

export async function createOrder(
  actor: AuthUser,
  input: CreateOrderInput
): Promise<OrderDetailDto> {
  const [customer, actorName, validation] = await Promise.all([
    resolveCustomer(actor, input.customer),
    resolveActorName(actor),
    validateOrderForCreation(actor.companyId, input),
  ]);
  const responsible = await resolveResponsible(
    actor,
    input.responsibleId || undefined,
    actorName
  );

  const computedItems = validation.items.map((item, index) => computeOrderItem(item, index));
  const totals = sumOrderTotals(
    computedItems.map((item) => ({
      gross: item.gross,
      discountAmount: item.data.discountAmount,
      taxAmount: item.data.taxAmount,
    }))
  );

  const created = await prisma.$transaction(async (tx) => {
    const company = await tx.company.update({
      where: { id: actor.companyId },
      data: { orderSequence: { increment: 1 } },
      select: { orderSequence: true, currency: true },
    });

    const order = await tx.order.create({
      data: {
        companyId: actor.companyId,
        customerId: customer.id,
        number: formatOrderNumber(company.orderSequence),
        status: 'DRAFT',
        channel: input.channel || 'Kommo CRM',
        currency: company.currency,
        leadId: validation.lead.id,
        leadCode: validation.lead.code,
        leadName: validation.lead.name,
        leadStage: validation.lead.stage,
        customerName: customer.name,
        customerTaxId: customer.taxId,
        customerEmail: customer.email,
        customerPhone: customer.phone,
        contactName: customer.contactName,
        contactPhone: customer.contactPhone,
        contacts:
          input.contacts && input.contacts.length > 0
            ? (input.contacts as unknown as Prisma.InputJsonValue)
            : undefined,
        responsibleId: responsible.id,
        responsibleName: responsible.name,
        subtotal: totals.subtotal,
        discountTotal: totals.discountTotal,
        taxTotal: totals.taxTotal,
        total: totals.total,
        notes: input.notes || null,
        deliveryModality: input.delivery?.modality ?? OrderDeliveryModality.TO_BE_ARRANGED,
        deliveryAddress: input.delivery?.address || null,
        deliveryCity: input.delivery?.city || null,
        deliverySector: input.delivery?.sector || null,
        receiverName: input.delivery?.contactName || null,
        receiverPhone: input.delivery?.contactPhone || null,
        preferredDate: input.delivery?.preferredDate
          ? parseDateOnly(input.delivery.preferredDate)
          : null,
        preferredTimeFrom: input.delivery?.preferredTimeFrom || null,
        preferredTimeTo: input.delivery?.preferredTimeTo || null,
        deliveryNotes: input.delivery?.notes || null,
        createdById: actor.id,
      },
      select: { id: true, number: true },
    });

    await tx.orderItem.createMany({
      data: computedItems.map((item) => ({
        ...item.data,
        orderId: order.id,
      })),
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        fromStatus: null,
        toStatus: 'DRAFT',
        changedById: actor.id,
        changedByName: actorName,
        note: 'Pedido creado',
        metadata: {
          source: 'altosa',
          priceAdjusted: validation.priceAdjusted,
          stockValidated: true,
        },
      },
    });

    return order;
  });

  await writeAudit({
    companyId: actor.companyId,
    userId: actor.id,
    action: 'order.create',
    entity: 'Order',
    entityId: created.id,
    newValues: {
      number: created.number,
      status: 'DRAFT',
      leadId: validation.lead.id,
      total: totals.total.toFixed(2),
    },
  });

  return getOrderById(actor, created.id);
}

export async function updateOrderStatus(
  actor: AuthUser,
  idOrNumber: string,
  input: UpdateOrderStatusInput
): Promise<OrderDetailDto> {
  const identifier = idOrNumber.replace(/^#/, '').trim();
  const order = await prisma.order.findFirst({
    where: {
      companyId: actor.companyId,
      deletedAt: null,
      OR: [{ id: identifier }, { number: identifier.toUpperCase() }],
    },
    include: { items: { orderBy: { sortOrder: 'asc' } } },
  });

  if (!order) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Pedido no encontrado', 'ORDER_NOT_FOUND');
  }

  const fromStatus = order.status;
  const toStatus = input.status;

  if (!canTransitionOrderStatus(fromStatus, toStatus)) {
    throw new ApiError(
      StatusCodes.UNPROCESSABLE_ENTITY,
      `No se puede cambiar el pedido de ${fromStatus} a ${toStatus}.`,
      'ORDER_INVALID_TRANSITION',
      {
        fromStatus,
        toStatus,
        allowedTransitions: ORDER_STATUS_TRANSITIONS[fromStatus],
      }
    );
  }

  let currentBySku: Map<string, AltosaOrderValidationItem> | null = null;
  let priceChanges: ReservationPriceChange[] = [];
  let proposedTotals: OrderTotalsSnapshot | null = null;

  if (toStatus === 'RESERVED') {
    const reservation = await validateOrderForReservation(actor.companyId, order.items);
    currentBySku = reservation.currentBySku;
    priceChanges = reservation.priceChanges;
    proposedTotals = reservation.proposedTotals;

    if (priceChanges.length > 0 && !input.acceptPriceChanges) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        'El precio de catálogo cambió. Revisa los cambios antes de reservar el pedido.',
        'ORDER_PRICE_CHANGED',
        {
          items: priceChanges,
          currentTotal: Number(order.total),
          proposedTotal: Number(reservation.proposedTotals.total),
        }
      );
    }
  }

  const actorName = await resolveActorName(actor);
  const note = input.comment
    ? `Cambio de ${fromStatus} a ${toStatus}. ${input.comment}`
    : `Cambio de ${fromStatus} a ${toStatus}`;
  const metadata: Prisma.InputJsonValue | undefined =
    priceChanges.length > 0
      ? ({ priceChanges } as unknown as Prisma.InputJsonValue)
      : undefined;

  await prisma.$transaction(async (tx) => {
    const updated = await tx.order.updateMany({
      where: {
        id: order.id,
        companyId: actor.companyId,
        status: fromStatus,
        deletedAt: null,
      },
      data: { status: toStatus },
    });

    if (updated.count === 0) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        'El pedido cambió de estado mientras se procesaba la solicitud.',
        'ORDER_STATUS_CONFLICT'
      );
    }

    if (currentBySku && proposedTotals) {
      for (const item of order.items) {
        const current = currentBySku.get(item.variantSku);
        if (!current || current.unitPrice === null) {
          continue;
        }

        const totals = computeLineTotals({
          quantity: item.quantity,
          unitPrice: current.unitPrice,
          discountPercent: item.discountPercent,
          taxRate: current.taxRate,
        });

        await tx.orderItem.update({
          where: { id: item.id },
          data: {
            unitPrice: new Prisma.Decimal(current.unitPrice),
            taxRate: new Prisma.Decimal(current.taxRate),
            discountAmount: totals.discountAmount,
            taxAmount: totals.taxAmount,
            subtotal: totals.subtotal,
            total: totals.total,
          },
        });
      }

      await tx.order.update({
        where: { id: order.id },
        data: {
          subtotal: proposedTotals.subtotal,
          discountTotal: proposedTotals.discountTotal,
          taxTotal: proposedTotals.taxTotal,
          total: proposedTotals.total,
        },
      });
    }

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        fromStatus,
        toStatus,
        changedById: actor.id,
        changedByName: actorName,
        note,
        metadata,
      },
    });
  });

  const kommoSync = await syncOrderStatusToKommo({
    orderId: order.id,
    companyId: actor.companyId,
    leadId: order.leadId,
    orderNumber: order.number,
    status: toStatus,
    comment: input.comment || undefined,
  });

  await writeAudit({
    companyId: actor.companyId,
    userId: actor.id,
    action: 'order.status.update',
    entity: 'Order',
    entityId: order.id,
    newValues: {
      fromStatus,
      toStatus,
      priceChanges,
      kommoSynced: kommoSync.synced,
    },
  });

  return getOrderById(actor, order.id);
}

export async function listOrders(
  actor: AuthUser,
  filters: ListOrdersQuery
): Promise<OrderListResult> {
  const { skip, take, page, limit } = getPagination({
    page: filters.page,
    limit: filters.limit,
  });

  const where: Prisma.OrderWhereInput = {
    companyId: actor.companyId,
    deletedAt: null,
    archivedAt: filters.archived === true ? { not: null } : null,
    ...(filters.status?.length ? { status: { in: filters.status } } : {}),
    ...(filters.leadId ? { leadId: filters.leadId } : {}),
    ...(filters.customerId ? { customerId: filters.customerId } : {}),
    ...(filters.from || filters.to
      ? {
          createdAt: {
            ...(filters.from ? { gte: filters.from } : {}),
            ...(filters.to ? { lte: filters.to } : {}),
          },
        }
      : {}),
    ...(filters.search
      ? {
          OR: [
            { number: { contains: filters.search, mode: 'insensitive' } },
            { customerName: { contains: filters.search, mode: 'insensitive' } },
            { leadCode: { contains: filters.search, mode: 'insensitive' } },
            { leadName: { contains: filters.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [total, orders] = await prisma.$transaction([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      include: { _count: { select: { items: true } } },
    }),
  ]);

  return {
    items: orders.map((order: OrderSummaryRecord) =>
      toOrderSummaryDto(order, order._count.items)
    ),
    meta: buildPaginationMeta(total, { skip, take, page, limit }),
  };
}

export async function setOrderArchived(
  actor: AuthUser,
  idOrNumber: string,
  archived: boolean
): Promise<OrderDetailDto> {
  const identifier = idOrNumber.replace(/^#/, '').trim();

  const order = await prisma.order.findFirst({
    where: {
      companyId: actor.companyId,
      deletedAt: null,
      OR: [{ id: identifier }, { number: identifier.toUpperCase() }],
    },
    select: { id: true, number: true, archivedAt: true },
  });

  if (!order) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Pedido no encontrado', 'ORDER_NOT_FOUND');
  }

  const currentlyArchived = order.archivedAt !== null;
  if (currentlyArchived === archived) {
    return getOrderById(actor, order.id);
  }

  const archivedAt = archived ? new Date() : null;
  await prisma.order.update({
    where: { id: order.id },
    data: { archivedAt },
  });

  await writeAudit({
    companyId: actor.companyId,
    userId: actor.id,
    action: archived ? 'order.archive' : 'order.unarchive',
    entity: 'Order',
    entityId: order.id,
    oldValues: { archivedAt: order.archivedAt ? order.archivedAt.toISOString() : null },
    newValues: { archivedAt: archivedAt ? archivedAt.toISOString() : null },
  });

  return getOrderById(actor, order.id);
}

export async function getOrderById(actor: AuthUser, idOrNumber: string): Promise<OrderDetailDto> {
  const identifier = idOrNumber.replace(/^#/, '').trim();

  const order = await prisma.order.findFirst({
    where: {
      companyId: actor.companyId,
      deletedAt: null,
      OR: [{ id: identifier }, { number: identifier.toUpperCase() }],
    },
    include: {
      items: {
        orderBy: { sortOrder: 'asc' },
        include: {
          variant: {
            select: {
              imageUrl: true,
              product: { select: { thumbnailUrl: true, imageUrl: true } },
            },
          },
        },
      },
      statusHistory: { orderBy: { createdAt: 'desc' } },
    },
  });

  if (!order) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Pedido no encontrado', 'ORDER_NOT_FOUND');
  }

  return toOrderDetailDto(order);
}
