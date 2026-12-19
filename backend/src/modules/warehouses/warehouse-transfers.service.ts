import { Prisma, type WarehouseTransferStatus, type WarehouseTransferType } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/api-error';
import {
  resolveActorFullName,
  resolveOrCreateWarehouseByCode,
} from './warehouses-service';

export interface WarehouseTransferDto {
  id: string;
  code: string;
  orderNumber: string | null;
  type: WarehouseTransferType;
  status: string;
  source: { code: string; city: string; name: string; responsible: string };
  destination: { code: string; city: string; name: string; responsible: string };
  requestDate: string;
  shipDate: string | null;
  estimatedArrivalDate: string | null;
  arrivalDate: string | null;
  arrivalTime: string | null;
  transporter: Record<string, unknown> | null;
  guide: Record<string, unknown> | null;
  inboundDocuments: Array<Record<string, unknown>>;
  reception: Record<string, unknown> | null;
  incidents: Array<Record<string, unknown>>;
  items: Array<{
    id: string;
    productName: string;
    sku: string;
    originLocation: string;
    requested: number;
    sent: number;
    received: number;
    imageUrl: string | null;
  }>;
  notes: string;
  createdAt: string;
}

const transferInclude = {
  sourceWarehouse: {
    select: {
      id: true,
      code: true,
      name: true,
      city: true,
      responsibleUser: { select: { firstName: true, lastName: true } },
    },
  },
  destWarehouse: {
    select: {
      id: true,
      code: true,
      name: true,
      city: true,
      responsibleUser: { select: { firstName: true, lastName: true } },
    },
  },
  items: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      variant: {
        select: {
          imageUrl: true,
          product: { select: { thumbnailUrl: true, imageUrl: true } },
        },
      },
    },
  },
} as const;

type TransferRecord = Prisma.WarehouseTransferGetPayload<{ include: typeof transferInclude }>;

function warehouseSummary(wh: TransferRecord['sourceWarehouse']) {
  const responsible = wh.responsibleUser
    ? `${wh.responsibleUser.firstName} ${wh.responsibleUser.lastName}`.trim()
    : 'Sin asignar';
  return {
    code: wh.code,
    city: wh.city ?? wh.name,
    name: wh.name,
    responsible,
  };
}

function toTransferDto(record: TransferRecord): WarehouseTransferDto {
  return {
    id: record.id,
    code: record.code,
    orderNumber: record.orderNumber,
    type: record.type,
    status: record.status,
    source: warehouseSummary(record.sourceWarehouse),
    destination: warehouseSummary(record.destWarehouse),
    requestDate: record.requestDate ?? record.createdAt.toISOString().slice(0, 10),
    shipDate: record.shipDate,
    estimatedArrivalDate: record.estimatedArrivalDate,
    arrivalDate: record.arrivalDate,
    arrivalTime: record.arrivalTime,
    transporter: (record.transporter as Record<string, unknown> | null) ?? null,
    guide: (record.guide as Record<string, unknown> | null) ?? null,
    inboundDocuments: Array.isArray(record.inboundDocuments)
      ? (record.inboundDocuments as Array<Record<string, unknown>>)
      : [],
    reception: (record.reception as Record<string, unknown> | null) ?? null,
    incidents: Array.isArray(record.incidents)
      ? (record.incidents as Array<Record<string, unknown>>)
      : [],
    items: record.items.map((item) => ({
      id: item.id,
      productName: item.productName,
      sku: item.sku,
      originLocation: item.originLocation ?? '',
      requested: Math.trunc(Number(item.qtyRequested || item.qtySent)),
      sent: Math.trunc(Number(item.qtySent)),
      received: Math.trunc(Number(item.qtyReceived)),
      imageUrl:
        item.imageUrl ??
        item.variant?.imageUrl ??
        item.variant?.product?.thumbnailUrl ??
        item.variant?.product?.imageUrl ??
        null,
    })),
    notes: record.notes ?? '',
    createdAt: record.createdAt.toISOString(),
  };
}

export async function listTransfers(actor: AuthUser): Promise<WarehouseTransferDto[]> {
  const rows = await prisma.warehouseTransfer.findMany({
    where: { companyId: actor.companyId, deletedAt: null },
    orderBy: { createdAt: 'desc' },
    include: transferInclude,
  });
  return rows.map(toTransferDto);
}

export async function createTransfer(
  actor: AuthUser,
  input: {
    source: { code: string; city: string; name: string; responsible: string };
    destination: { code: string; city: string; name: string; responsible: string };
    requestDate: string;
    estimatedArrivalDate?: string | null;
    notes: string;
    orderNumber?: string | null;
    type?: WarehouseTransferType;
    items: Array<{
      productName: string;
      sku: string;
      originLocation: string;
      requested: number;
      imageUrl?: string | null;
    }>;
  }
): Promise<WarehouseTransferDto> {
  const companyId = actor.companyId;
  const [sourceWh, destWh] = await Promise.all([
    resolveOrCreateWarehouseByCode(companyId, actor.id, input.source.code, {
      city: input.source.city,
      name: input.source.name,
    }),
    resolveOrCreateWarehouseByCode(companyId, actor.id, input.destination.code, {
      city: input.destination.city,
      name: input.destination.name,
    }),
  ]);

  const count = await prisma.warehouseTransfer.count({ where: { companyId } });
  const code = `TRF-${String(count + 1).padStart(4, '0')}`;

  const order = input.orderNumber
    ? await prisma.order.findFirst({
        where: { companyId, number: input.orderNumber, deletedAt: null },
        select: { id: true },
      })
    : null;

  const skus = Array.from(new Set(input.items.map((item) => item.sku)));
  const localVariants = await prisma.productVariant.findMany({
    where: { companyId, sku: { in: skus }, deletedAt: null },
    select: {
      id: true,
      sku: true,
      imageUrl: true,
      product: { select: { thumbnailUrl: true, imageUrl: true } },
    },
  });
  const variantBySku = new Map(localVariants.map((v) => [v.sku, v]));

  const created = await prisma.warehouseTransfer.create({
    data: {
      companyId,
      sourceWarehouseId: sourceWh.id,
      destWarehouseId: destWh.id,
      orderId: order?.id ?? null,
      createdById: actor.id,
      responsibleUserId: actor.id,
      code,
      type: input.type ?? 'INTERNAL',
      orderNumber: input.orderNumber ?? null,
      status: 'PENDING',
      requestDate: input.requestDate,
      estimatedArrivalDate: input.estimatedArrivalDate ?? null,
      notes: input.notes,
      inboundDocuments: [] as Prisma.InputJsonValue,
      incidents: [] as Prisma.InputJsonValue,
      items: {
        create: input.items.map((item) => {
          const matched = variantBySku.get(item.sku);
          return {
            variantId: matched?.id ?? null,
            productName: item.productName,
            sku: item.sku,
            originLocation: item.originLocation || null,
            imageUrl:
              item.imageUrl ??
              matched?.imageUrl ??
              matched?.product?.thumbnailUrl ??
              matched?.product?.imageUrl ??
              null,
            qtyRequested: item.requested,
            qtySent: item.requested,
            qtyReceived: 0,
          };
        }),
      },
    },
    include: transferInclude,
  });

  return toTransferDto(created);
}

async function findTransferOrThrow(companyId: string, codeOrId: string) {
  const row = await prisma.warehouseTransfer.findFirst({
    where: {
      companyId,
      deletedAt: null,
      OR: [{ id: codeOrId }, { code: codeOrId }],
    },
    include: transferInclude,
  });
  if (!row) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Transferencia no encontrada.', 'TRANSFER_NOT_FOUND');
  }
  return row;
}

export async function updateTransfer(
  actor: AuthUser,
  codeOrId: string,
  patch: {
    status?: WarehouseTransferStatus;
    shipDate?: string | null;
    estimatedArrivalDate?: string | null;
    arrivalDate?: string | null;
    arrivalTime?: string | null;
    transporter?: Record<string, unknown> | null;
    guide?: Record<string, unknown> | null;
    inboundDocuments?: Array<Record<string, unknown>>;
    notes?: string;
  }
): Promise<WarehouseTransferDto> {
  const current = await findTransferOrThrow(actor.companyId, codeOrId);

  const updated = await prisma.warehouseTransfer.update({
    where: { id: current.id },
    data: {
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.shipDate !== undefined ? { shipDate: patch.shipDate } : {}),
      ...(patch.estimatedArrivalDate !== undefined
        ? { estimatedArrivalDate: patch.estimatedArrivalDate }
        : {}),
      ...(patch.arrivalDate !== undefined ? { arrivalDate: patch.arrivalDate } : {}),
      ...(patch.arrivalTime !== undefined ? { arrivalTime: patch.arrivalTime } : {}),
      ...(patch.transporter !== undefined
        ? {
            transporter:
              patch.transporter === null
                ? Prisma.JsonNull
                : (patch.transporter as Prisma.InputJsonValue),
          }
        : {}),
      ...(patch.guide !== undefined
        ? {
            guide:
              patch.guide === null ? Prisma.JsonNull : (patch.guide as Prisma.InputJsonValue),
            outboundGuide:
              patch.guide && typeof patch.guide.number === 'string'
                ? patch.guide.number
                : current.outboundGuide,
          }
        : {}),
      ...(patch.inboundDocuments !== undefined
        ? { inboundDocuments: patch.inboundDocuments as Prisma.InputJsonValue }
        : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
    },
    include: transferInclude,
  });

  return toTransferDto(updated);
}

export async function registerReception(
  actor: AuthUser,
  codeOrId: string,
  reception: {
    receivedAt: string;
    notes: string;
    items: Array<{
      itemId: string;
      received: number;
      good: number;
      damaged: number;
      missing: number;
      locations: Array<{ code: string; quantity: number }>;
      description: string;
      evidenceName?: string | null;
    }>;
  }
): Promise<WarehouseTransferDto> {
  const current = await findTransferOrThrow(actor.companyId, codeOrId);
  const existingIncidents = Array.isArray(current.incidents)
    ? (current.incidents as Array<Record<string, unknown>>)
    : [];
  const nextIncidents = [...existingIncidents];
  let seq = existingIncidents.length;

  const itemById = new Map(current.items.map((i) => [i.id, i]));
  const totalGood = reception.items.reduce((sum, entry) => sum + entry.good, 0);

  await prisma.$transaction(async (tx) => {
    for (const entry of reception.items) {
      const item = itemById.get(entry.itemId);
      if (!item) continue;
      await tx.transferItem.update({
        where: { id: item.id },
        data: { qtyReceived: entry.good },
      });

      if (entry.damaged > 0) {
        seq += 1;
        nextIncidents.push({
          id: `INC-${String(seq).padStart(4, '0')}`,
          type: 'DAMAGED',
          itemId: item.id,
          productName: item.productName,
          sku: item.sku,
          imageUrl: item.imageUrl,
          affected: entry.damaged,
          location: entry.locations[0]?.code ?? null,
          description: entry.description || 'Producto recibido con daños físicos.',
          evidenceName: entry.evidenceName ?? null,
          status: 'PENDING',
          createdAt: reception.receivedAt,
          resolution: null,
        });
      }

      if (entry.missing > 0) {
        seq += 1;
        nextIncidents.push({
          id: `INC-${String(seq).padStart(4, '0')}`,
          type: 'MISSING',
          itemId: item.id,
          productName: item.productName,
          sku: item.sku,
          imageUrl: item.imageUrl,
          affected: entry.missing,
          location: null,
          description: entry.description || 'Unidades faltantes al momento de la recepción.',
          evidenceName: entry.evidenceName ?? null,
          status: 'PENDING',
          createdAt: reception.receivedAt,
          resolution: null,
        });
      }
    }

    const existingDocs = Array.isArray(current.inboundDocuments)
      ? (current.inboundDocuments as Array<Record<string, unknown>>)
      : [];
    const docNumber = `ING-${current.code.replace('TRF-', '')}`;
    const inboundDocuments = [
      ...existingDocs,
      {
        number: docNumber,
        date: reception.receivedAt.slice(0, 10),
        status: 'RECEIVED',
        kind: 'INITIAL',
        units: totalGood,
      },
    ];

    const hasPending = nextIncidents.some((inc) => inc.status === 'PENDING');

    await tx.warehouseTransfer.update({
      where: { id: current.id },
      data: {
        status: hasPending ? 'WITH_DIFFERENCES' : 'COMPLETED',
        inboundGuide: docNumber,
        reception: reception as unknown as Prisma.InputJsonValue,
        incidents: nextIncidents as Prisma.InputJsonValue,
        inboundDocuments: inboundDocuments as Prisma.InputJsonValue,
      },
    });
  });

  const refreshed = await findTransferOrThrow(actor.companyId, current.id);
  return toTransferDto(refreshed);
}

export async function resolveIncident(
  actor: AuthUser,
  codeOrId: string,
  incidentId: string,
  resolution: {
    type: 'RECOVER' | 'WRITE_OFF' | 'RECEIVE_LATER' | 'CANCEL';
    quantity: number;
    destinationLocation?: string | null;
    receivedAt?: string | null;
    justification: string;
    evidenceName?: string | null;
  }
): Promise<WarehouseTransferDto> {
  const current = await findTransferOrThrow(actor.companyId, codeOrId);
  const actorName = await resolveActorFullName(actor.id);
  const now = new Date().toISOString();

  const existingIncidents = Array.isArray(current.incidents)
    ? (current.incidents as Array<Record<string, unknown>>)
    : [];

  let targetItemId: string | null = null;
  const incidents = existingIncidents.map((inc) => {
    if (inc.id !== incidentId) return inc;
    targetItemId = typeof inc.itemId === 'string' ? inc.itemId : null;
    return {
      ...inc,
      status: 'RESOLVED',
      resolution: {
        ...resolution,
        destinationLocation: resolution.destinationLocation ?? null,
        receivedAt: resolution.receivedAt ?? null,
        evidenceName: resolution.evidenceName ?? null,
        resolvedAt: now,
        resolvedBy: actorName,
      },
    };
  });

  const existingDocs = Array.isArray(current.inboundDocuments)
    ? (current.inboundDocuments as Array<Record<string, unknown>>)
    : [];
  const nextDocs = [...existingDocs];

  await prisma.$transaction(async (tx) => {
    if (
      targetItemId &&
      (resolution.type === 'RECOVER' || resolution.type === 'RECEIVE_LATER') &&
      resolution.quantity > 0
    ) {
      const item = current.items.find((i) => i.id === targetItemId);
      if (item) {
        const nextReceived = Math.min(
          Number(item.qtySent),
          Number(item.qtyReceived) + resolution.quantity
        );
        await tx.transferItem.update({
          where: { id: item.id },
          data: { qtyReceived: nextReceived },
        });
      }

      if (resolution.type === 'RECEIVE_LATER') {
        nextDocs.push({
          number: `ING-${current.code.replace('TRF-', '')}-C`,
          date: resolution.receivedAt ?? now.slice(0, 10),
          status: 'RECEIVED',
          kind: 'COMPLEMENTARY',
          units: resolution.quantity,
        });
      }
    }

    const stillPending = incidents.some((inc) => inc.status === 'PENDING');
    await tx.warehouseTransfer.update({
      where: { id: current.id },
      data: {
        status: stillPending ? 'WITH_DIFFERENCES' : 'COMPLETED',
        incidents: incidents as Prisma.InputJsonValue,
        inboundDocuments: nextDocs as Prisma.InputJsonValue,
      },
    });
  });

  const refreshed = await findTransferOrThrow(actor.companyId, current.id);
  return toTransferDto(refreshed);
}
