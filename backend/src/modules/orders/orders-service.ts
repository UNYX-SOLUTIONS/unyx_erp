import { StatusCodes } from 'http-status-codes';
import {
  OrderDeliveryModality,
  OrderPaymentStatus,
  Prisma,
  type Order,
  type OrderItem,
  type OrderPayment,
  type OrderStatus,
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
  validateOrderItemsForUpdate,
  type ReservationPriceChange,
  type ValidatedOrderItemSnapshot,
} from './orders-altosa.service';
import {
  computeLineTotals,
  sumOrderTotals,
  type OrderTotalsSnapshot,
} from './orders-calculations';
import { syncOrderStatusToKommo } from './orders-kommo.service';
import {
  releaseOrderReservations,
  reserveOrderStock,
} from './orders-reservations.service';
import { canTransitionOrderStatus, ORDER_STATUS_TRANSITIONS } from './orders-state-machine';
import type {
  CreateOrderInput,
  ListOrdersQuery,
  OrderContactDto,
  OrderDetailDto,
  OrderItemDto,
  OrderListResult,
  OrderPaymentMethodDto,
  OrderPaymentRecordDto,
  OrderPaymentsSummaryDto,
  OrderPickingSummaryDto,
  OrderStatusHistoryDto,
  OrderSummaryDto,
  OrderTrackingSummaryDto,
  UpdateOrderItemsInput,
  UpdateOrderPaymentsInput,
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
  id: string | null;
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

const orderPickingInclude = {
  where: { deletedAt: null },
  orderBy: { authorizedAt: 'asc' as const },
  select: {
    id: true,
    code: true,
    status: true,
    authorizedUnits: true,
    preparedUnits: true,
    deliveryDate: true,
    toBeArranged: true,
    authorizedAt: true,
    responsibleName: true,
    warehouse: { select: { code: true } },
    assignedTo: { select: { firstName: true, lastName: true, email: true } },
    items: { select: { qtyPicked: true } },
  },
};

const orderPaymentsInclude = {
  where: { deletedAt: null },
  orderBy: [{ number: 'asc' as const }, { createdAt: 'asc' as const }],
};

type PickingSummaryRow = Prisma.PickingOrderGetPayload<typeof orderPickingInclude>;

type OrderSummaryRecord = Order & {
  _count: { items: number };
  pickingOrders: PickingSummaryRow[];
  payments: OrderPayment[];
};
type OrderDetailRecord = Order & {
  items: OrderItemWithVariant[];
  statusHistory: OrderStatusHistory[];
  pickingOrders: PickingSummaryRow[];
  payments: OrderPayment[];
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
  if (!actor.id) {
    return null;
  }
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
    return { id: actor.id || null, name: actorName };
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

function buildOrderTrackingSummary(
  pickingRows: PickingSummaryRow[]
): OrderTrackingSummaryDto {
  const statusMap: Record<string, OrderPickingSummaryDto['status']> = {
    PENDING: 'PENDING',
    ASSIGNED: 'ASSIGNED',
    IN_PROGRESS: 'IN_PROGRESS',
    IN_TRANSFER: 'IN_TRANSFER',
    READY: 'READY',
    COMPLETED: 'READY',
    CANCELLED: 'PENDING',
  };

  const pickingOrders: OrderPickingSummaryDto[] = pickingRows.map((po) => {
    const itemsPrepared = po.items.reduce(
      (sum, item) => sum + Math.max(0, Number(item.qtyPicked)),
      0
    );
    const preparedUnits =
      itemsPrepared > 0 ? Math.trunc(itemsPrepared) : Math.max(0, po.preparedUnits);
    const responsibleName = po.assignedTo
      ? `${po.assignedTo.firstName} ${po.assignedTo.lastName}`.trim() || po.assignedTo.email
      : po.responsibleName ?? null;

    return {
      id: po.id,
      code: po.code ?? `#OP-${po.id.slice(-5)}`,
      status: statusMap[po.status] ?? 'PENDING',
      authorizedUnits: Math.max(0, po.authorizedUnits),
      preparedUnits,
      deliveryDate: po.deliveryDate ?? '',
      toBeArranged: po.toBeArranged,
      authorizedAt: po.authorizedAt.toISOString(),
      responsibleName,
      warehouseCode: po.warehouse?.code ?? null,
    };
  });

  const authorizedUnits = pickingOrders.reduce((sum, po) => sum + po.authorizedUnits, 0);
  const preparedUnits = pickingOrders.reduce((sum, po) => sum + po.preparedUnits, 0);
  const progressPercent =
    authorizedUnits > 0
      ? Math.min(100, Math.round((preparedUnits / authorizedUnits) * 100))
      : 0;

  let pickingStatus: OrderTrackingSummaryDto['pickingStatus'] = 'NONE';
  if (pickingOrders.length > 0) {
    if (pickingOrders.every((po) => po.status === 'READY')) {
      pickingStatus = 'READY';
    } else if (pickingOrders.some((po) => po.status === 'IN_TRANSFER')) {
      pickingStatus = 'IN_TRANSFER';
    } else if (
      pickingOrders.some((po) => po.status === 'IN_PROGRESS') ||
      preparedUnits > 0
    ) {
      pickingStatus = 'IN_PROGRESS';
    } else if (pickingOrders.some((po) => po.status === 'ASSIGNED')) {
      pickingStatus = 'ASSIGNED';
    } else {
      pickingStatus = 'PENDING';
    }
  }

  return {
    pickingOrdersCount: pickingOrders.length,
    authorizedUnits,
    preparedUnits,
    progressPercent,
    pickingStatus,
    pickingOrders,
  };
}

const VALID_PAYMENT_METHODS = new Set<OrderPaymentMethodDto>([
  'TRANSFERENCIA',
  'DEPOSITO',
  'EFECTIVO',
  'TARJETA',
  'CHEQUE',
  '',
]);

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function parseOptionalDate(value: string | null | undefined): Date | null {
  if (!value) {
    return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function toOrderPaymentDto(payment: OrderPayment): OrderPaymentRecordDto {
  const methodRaw = payment.method.trim();
  const method: OrderPaymentMethodDto = VALID_PAYMENT_METHODS.has(
    methodRaw as OrderPaymentMethodDto
  )
    ? (methodRaw as OrderPaymentMethodDto)
    : '';

  return {
    id: payment.id,
    number: payment.number,
    amount: roundMoney(Number(payment.amount)),
    date: payment.paymentDate,
    method,
    reference: payment.reference,
    notes: payment.notes,
    fileName: payment.fileName,
    fileSize: payment.fileSize,
    fileType: payment.fileType,
    status: payment.status,
    rejectionReason: payment.rejectionReason,
    rejectedAt: payment.rejectedAt ? payment.rejectedAt.toISOString() : null,
    rejectedBy: payment.rejectedBy,
    correctionReason: payment.correctionReason,
    createdAt: payment.createdAt.toISOString(),
  };
}

export function summarizeOrderPayments(
  payments: Array<{ amount: number | Prisma.Decimal; status: string }>
): OrderPaymentsSummaryDto {
  const registered = payments.filter((p) => Number(p.amount) > 0 && p.status !== 'REJECTED');
  const approved = payments.filter((p) => Number(p.amount) > 0 && p.status === 'VALIDATED');
  const total = roundMoney(registered.reduce((sum, p) => sum + Number(p.amount), 0));
  const approvedTotal = roundMoney(approved.reduce((sum, p) => sum + Number(p.amount), 0));

  return {
    count: registered.length,
    total,
    approvedCount: approved.length,
    approvedTotal,
    hasRegisteredPayments: registered.length > 0,
  };
}

function toOrderSummaryDto(
  order: Order,
  itemCount: number,
  pickingOrders: PickingSummaryRow[] = [],
  payments: OrderPayment[] = []
): OrderSummaryDto {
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
    tracking: buildOrderTrackingSummary(pickingOrders),
    paymentsSummary: summarizeOrderPayments(payments),
  };
}

function toOrderDetailDto(order: OrderDetailRecord): OrderDetailDto {
  return {
    ...toOrderSummaryDto(order, order.items.length, order.pickingOrders, order.payments),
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
    payments: order.payments.map(toOrderPaymentDto),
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
        status: 'NEGOTIATION',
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
        createdById: actor.id || null,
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
        toStatus: 'NEGOTIATION',
        changedById: actor.id || null,
        changedByName: actorName,
        note: 'Pedido creado en Cotización',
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
    userId: actor.id || undefined,
    action: 'order.create',
    entity: 'Order',
    entityId: created.id,
    newValues: {
      number: created.number,
      status: 'NEGOTIATION',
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

    if (toStatus === 'RESERVED') {
      await reserveOrderStock(tx, {
        companyId: actor.companyId,
        actorId: actor.id || null,
        orderId: order.id,
        orderNumber: order.number,
        items: order.items,
      });
    } else if (toStatus === 'CANCELLED' || toStatus === 'NEGOTIATION') {
      await releaseOrderReservations(tx, {
        companyId: actor.companyId,
        orderId: order.id,
        orderNumber: order.number,
        nextStatus: 'RELEASED',
      });
    } else if (toStatus === 'DISPATCHED' || toStatus === 'DELIVERED') {
      await releaseOrderReservations(tx, {
        companyId: actor.companyId,
        orderId: order.id,
        orderNumber: order.number,
        nextStatus: 'CONSUMED',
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
      include: {
        _count: { select: { items: true } },
        pickingOrders: orderPickingInclude,
        payments: orderPaymentsInclude,
      },
    }),
  ]);

  return {
    items: orders.map((order: OrderSummaryRecord) =>
      toOrderSummaryDto(order, order._count.items, order.pickingOrders, order.payments)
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

export async function updateOrderPayments(
  actor: AuthUser,
  idOrNumber: string,
  input: UpdateOrderPaymentsInput
): Promise<OrderDetailDto> {
  const identifier = idOrNumber.replace(/^#/, '').trim();

  const order = await prisma.order.findFirst({
    where: {
      companyId: actor.companyId,
      deletedAt: null,
      OR: [{ id: identifier }, { number: identifier.toUpperCase() }],
    },
    select: {
      id: true,
      number: true,
      status: true,
      archivedAt: true,
    },
  });

  if (!order) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Pedido no encontrado', 'ORDER_NOT_FOUND');
  }

  if (order.archivedAt) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'No se pueden modificar los abonos de un pedido archivado',
      'ORDER_ARCHIVED'
    );
  }

  if (order.status === 'CANCELLED') {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'No se pueden modificar los abonos de un pedido cancelado',
      'ORDER_CANCELLED'
    );
  }

  const savedPayments = await prisma.$transaction(async (tx) => {
    const existingRows = await tx.orderPayment.findMany({
      where: { companyId: actor.companyId, orderId: order.id },
      select: { id: true },
    });
    const existingIds = new Set(existingRows.map((row) => row.id));
    const incomingIds = input.payments.map((payment) => payment.id);

    await tx.orderPayment.deleteMany({
      where: {
        companyId: actor.companyId,
        orderId: order.id,
        ...(incomingIds.length > 0 ? { id: { notIn: incomingIds } } : {}),
      },
    });

    for (const payment of input.payments) {
      const paymentData = {
        number: payment.number,
        amount: new Prisma.Decimal(roundMoney(payment.amount)),
        paymentDate: payment.date,
        method: payment.method,
        reference: payment.reference,
        notes: payment.notes,
        fileName: payment.fileName ?? null,
        fileSize: payment.fileSize ?? null,
        fileType: payment.fileType ?? null,
        status: payment.status as OrderPaymentStatus,
        rejectionReason: payment.rejectionReason ?? null,
        rejectedAt: parseOptionalDate(payment.rejectedAt),
        rejectedBy: payment.rejectedBy ?? null,
        correctionReason: payment.correctionReason ?? null,
      };

      if (existingIds.has(payment.id)) {
        await tx.orderPayment.update({
          where: { id: payment.id },
          data: paymentData,
        });
      } else {
        const collision = await tx.orderPayment.findUnique({
          where: { id: payment.id },
          select: { id: true },
        });
        await tx.orderPayment.create({
          data: {
            ...(collision ? {} : { id: payment.id }),
            companyId: actor.companyId,
            orderId: order.id,
            createdById: actor.id,
            ...paymentData,
            createdAt: parseOptionalDate(payment.createdAt) ?? new Date(),
          },
        });
      }
    }

    return tx.orderPayment.findMany({
      where: { companyId: actor.companyId, orderId: order.id, deletedAt: null },
      select: { amount: true, status: true },
    });
  });

  const summary = summarizeOrderPayments(savedPayments);

  await writeAudit({
    companyId: actor.companyId,
    userId: actor.id,
    action: 'order.payments.update',
    entity: 'Order',
    entityId: order.id,
    newValues: {
      paymentsCount: savedPayments.length,
      registeredCount: summary.count,
      registeredTotal: summary.total,
      approvedTotal: summary.approvedTotal,
    },
  });

  return getOrderById(actor, order.id);
}

const EDITABLE_ITEM_STATUSES = new Set<OrderStatus>(['NEGOTIATION', 'RESERVED']);

export async function updateOrderItems(
  actor: AuthUser,
  idOrNumber: string,
  input: UpdateOrderItemsInput
): Promise<OrderDetailDto> {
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
          _count: { select: { pickingItems: true } },
        },
      },
    },
  });

  if (!order) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Pedido no encontrado', 'ORDER_NOT_FOUND');
  }

  if (order.archivedAt !== null) {
    throw new ApiError(
      StatusCodes.UNPROCESSABLE_ENTITY,
      'No se pueden modificar los productos de un pedido archivado.',
      'ORDER_ARCHIVED'
    );
  }

  if (!EDITABLE_ITEM_STATUSES.has(order.status)) {
    throw new ApiError(
      StatusCodes.UNPROCESSABLE_ENTITY,
      'Solo se pueden editar productos en pedidos en cotización o reservados.',
      'ORDER_ITEMS_LOCKED',
      { status: order.status }
    );
  }

  const validation = await validateOrderItemsForUpdate(actor.companyId, input.items);
  const computedItems = validation.items.map((item, index) => computeOrderItem(item, index));
  const totals = sumOrderTotals(
    computedItems.map((item) => ({
      gross: item.gross,
      discountAmount: item.data.discountAmount,
      taxAmount: item.data.taxAmount,
    }))
  );

  const existingBySku = new Map(
    order.items.map((item) => [item.variantSku.toLowerCase(), item])
  );
  const incomingBySku = new Map(
    computedItems.map((item) => [item.data.variantSku.toLowerCase(), item])
  );

  // Evitar eliminar o reducir debajo de unidades ya autorizadas/en preparación.
  for (const existing of order.items) {
    const skuKey = existing.variantSku.toLowerCase();
    const authorized = Number(existing.authorizedQty);
    const hasPicking = existing._count.pickingItems > 0;
    const incoming = incomingBySku.get(skuKey);

    if (!incoming && (authorized > 0 || hasPicking)) {
      throw new ApiError(
        StatusCodes.UNPROCESSABLE_ENTITY,
        `No puedes quitar ${existing.productName} (${existing.variantSku}) porque ya tiene unidades autorizadas para preparación.`,
        'ORDER_ITEM_IN_PREPARATION'
      );
    }

    if (incoming && authorized > 0 && Number(incoming.data.quantity) < authorized) {
      throw new ApiError(
        StatusCodes.UNPROCESSABLE_ENTITY,
        `La cantidad de ${existing.productName} (${existing.variantSku}) no puede ser menor a las ${authorized} unidades ya autorizadas.`,
        'ORDER_ITEM_BELOW_AUTHORIZED'
      );
    }
  }

  const actorName = await resolveActorName(actor);
  let addedCount = 0;
  let updatedCount = 0;
  let removedCount = 0;

  await prisma.$transaction(async (tx) => {
    const idsToDelete: string[] = [];
    for (const existing of order.items) {
      const skuKey = existing.variantSku.toLowerCase();
      if (!incomingBySku.has(skuKey)) {
        idsToDelete.push(existing.id);
      }
    }

    if (idsToDelete.length > 0) {
      removedCount = idsToDelete.length;
      await tx.orderItem.deleteMany({
        where: { id: { in: idsToDelete }, orderId: order.id },
      });
    }

    for (const item of computedItems) {
      const skuKey = item.data.variantSku.toLowerCase();
      const existing = existingBySku.get(skuKey);

      if (existing) {
        if (
          Number(existing.quantity) !== Number(item.data.quantity) ||
          (existing.notes ?? null) !== (item.data.notes ?? null)
        ) {
          updatedCount += 1;
        }
        await tx.orderItem.update({
          where: { id: existing.id },
          data: item.data,
        });
      } else {
        addedCount += 1;
        await tx.orderItem.create({
          data: {
            ...item.data,
            orderId: order.id,
          },
        });
      }
    }

    await tx.order.update({
      where: { id: order.id },
      data: {
        subtotal: totals.subtotal,
        discountTotal: totals.discountTotal,
        taxTotal: totals.taxTotal,
        total: totals.total,
      },
    });

    if (order.status === 'RESERVED') {
      const updatedItems = await tx.orderItem.findMany({
        where: { orderId: order.id },
        orderBy: { sortOrder: 'asc' },
        select: {
          id: true,
          variantId: true,
          variantSku: true,
          productName: true,
          quantity: true,
          notes: true,
        },
      });
      await reserveOrderStock(tx, {
        companyId: actor.companyId,
        actorId: actor.id || null,
        orderId: order.id,
        orderNumber: order.number,
        items: updatedItems,
      });
    }

    const summaryParts: string[] = [];
    if (addedCount > 0) summaryParts.push(`${addedCount} agregado${addedCount === 1 ? '' : 's'}`);
    if (updatedCount > 0) summaryParts.push(`${updatedCount} actualizado${updatedCount === 1 ? '' : 's'}`);
    if (removedCount > 0) summaryParts.push(`${removedCount} quitado${removedCount === 1 ? '' : 's'}`);

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        fromStatus: order.status,
        toStatus: order.status,
        changedById: actor.id || null,
        changedByName: actorName,
        note:
          summaryParts.length > 0
            ? `Productos actualizados (${summaryParts.join(', ')}).`
            : 'Productos del pedido actualizados.',
        metadata: {
          addedCount,
          updatedCount,
          removedCount,
          previousTotal: Number(order.total),
          newTotal: Number(totals.total),
        },
      },
    });
  });

  await writeAudit({
    companyId: actor.companyId,
    userId: actor.id,
    action: 'order.items.update',
    entity: 'Order',
    entityId: order.id,
    oldValues: {
      itemCount: order.items.length,
      total: Number(order.total).toFixed(2),
    },
    newValues: {
      itemCount: computedItems.length,
      addedCount,
      updatedCount,
      removedCount,
      total: totals.total.toFixed(2),
    },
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
      pickingOrders: orderPickingInclude,
      payments: orderPaymentsInclude,
    },
  });

  if (!order) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Pedido no encontrado', 'ORDER_NOT_FOUND');
  }

  return toOrderDetailDto(order);
}
