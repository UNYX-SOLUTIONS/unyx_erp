import { Prisma, type WarehouseTransferStatus, type WarehouseTransferType } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '../../config/database';
import {
  createContificoInventoryMovement,
  ensureVariantContificoProduct,
  formatContificoDate,
  isContificoConfigured,
  resolveContificoPosToken,
  resolveContificoWarehouseId,
  updateContificoInventoryMovement,
} from '../../integrations/contifico/contifico-client';
import { ApiError } from '../../utils/api-error';
import { logger } from '../../config/logger';
import {
  resolveActorFullName,
  resolveOrCreateWarehouseByCode,
} from './warehouses-service';

export interface TransferContificoSyncDto {
  synced: boolean;
  movementId: string | null;
  movementCode: string | null;
  syncedAt: string | null;
  lastError: string | null;
}

export interface WarehouseTransferDto {
  id: string;
  code: string;
  orderNumber: string | null;
  type: WarehouseTransferType;
  status: string;
  sourceWarehouseId: string;
  destWarehouseId: string;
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
  contificoSync: TransferContificoSyncDto;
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

function readCustomFields(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return { ...(value as Record<string, unknown>) };
  }
  return {};
}

function extractContificoSync(customFields: unknown): TransferContificoSyncDto {
  const cf = readCustomFields(customFields);
  const movementId =
    typeof cf.contificoMovementId === 'string' && cf.contificoMovementId.trim()
      ? cf.contificoMovementId.trim()
      : null;
  const movementCode =
    typeof cf.contificoMovementCode === 'string' && cf.contificoMovementCode.trim()
      ? cf.contificoMovementCode.trim()
      : null;
  const syncedAt =
    typeof cf.contificoSyncedAt === 'string' && cf.contificoSyncedAt.trim()
      ? cf.contificoSyncedAt.trim()
      : null;
  const lastError =
    typeof cf.contificoLastError === 'string' && cf.contificoLastError.trim()
      ? cf.contificoLastError.trim()
      : null;

  return {
    synced: Boolean(movementId),
    movementId,
    movementCode,
    syncedAt,
    lastError,
  };
}

function toTransferDto(record: TransferRecord): WarehouseTransferDto {
  return {
    id: record.id,
    code: record.code,
    orderNumber: record.orderNumber,
    type: record.type,
    status: record.status,
    sourceWarehouseId: record.sourceWarehouseId,
    destWarehouseId: record.destWarehouseId,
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
    contificoSync: extractContificoSync(record.customFields),
    createdAt: record.createdAt.toISOString(),
  };
}

async function applyTransferStockDeltaInTx(
  tx: Prisma.TransactionClient,
  companyId: string,
  actorId: string,
  actorName: string,
  transferCode: string,
  sourceWarehouseId: string,
  destWarehouseId: string,
  items: Array<{
    sku: string;
    productName: string;
    variantId?: string | null;
    quantity: number;
  }>,
  direction: 1 | -1,
  note?: string
) {
  const fromWhId = direction === 1 ? sourceWarehouseId : destWarehouseId;
  const toWhId = direction === 1 ? destWarehouseId : sourceWarehouseId;
  if (fromWhId === toWhId) return;

  for (const item of items) {
    const qty = Math.max(0, Math.trunc(Number(item.quantity)));
    if (qty <= 0) continue;

    const variant = await tx.productVariant.findFirst({
      where: { companyId, sku: item.sku, deletedAt: null },
      select: { id: true, productId: true, name: true, stock: true },
    });

    const variantFilter = {
      OR: [
        { variantSku: item.sku },
        ...(variant ? [{ variantId: variant.id }] : []),
      ],
    };

    const allStocks = await tx.stock.findMany({
      where: { companyId, ...variantFilter },
    });
    const totalAllocated = allStocks.reduce(
      (sum, row) => sum + Math.max(0, Math.trunc(Number(row.quantity))),
      0
    );

    if (direction === 1 && totalAllocated === 0 && variant && variant.stock > 0) {
      const sourceRemaining = Math.max(0, variant.stock - qty);
      if (sourceRemaining > 0) {
        await tx.stock.create({
          data: {
            companyId,
            productId: variant.productId,
            variantId: variant.id,
            variantSku: item.sku,
            productName: item.productName || variant.name,
            warehouseId: fromWhId,
            locationId: null,
            updatedById: actorId,
            quantity: sourceRemaining,
            reserved: 0,
            unavailable: 0,
          },
        });
      }
      await tx.stock.create({
        data: {
          companyId,
          productId: variant.productId,
          variantId: variant.id,
          variantSku: item.sku,
          productName: item.productName || variant.name,
          warehouseId: toWhId,
          locationId: null,
          updatedById: actorId,
          quantity: qty,
          reserved: 0,
          unavailable: 0,
        },
      });
    } else {
      const fromRows = allStocks.filter((row) => row.warehouseId === fromWhId);
      const unlocatedFrom = fromRows.find((row) => row.locationId === null) ?? null;
      const orderedFrom = [
        ...(unlocatedFrom ? [unlocatedFrom] : []),
        ...fromRows
          .filter((row) => row.locationId !== null)
          .sort((a, b) => Number(b.quantity) - Number(a.quantity)),
      ];

      let remaining = qty;
      for (const row of orderedFrom) {
        if (remaining <= 0) break;
        const rowQty = Math.max(0, Math.trunc(Number(row.quantity)));
        if (rowQty <= 0) continue;
        const deduct = Math.min(rowQty, remaining);
        const nextRowQty = rowQty - deduct;
        remaining -= deduct;

        const reserved = Math.min(Math.trunc(Number(row.reserved)), nextRowQty);
        const unavailable = Math.min(
          Math.trunc(Number(row.unavailable)),
          Math.max(0, nextRowQty - reserved)
        );
        if (nextRowQty <= 0 && reserved <= 0 && unavailable <= 0) {
          await tx.stock.delete({ where: { id: row.id } });
        } else {
          await tx.stock.update({
            where: { id: row.id },
            data: { quantity: nextRowQty, reserved, unavailable, updatedById: actorId },
          });
        }
      }

      const toUnlocated = allStocks.find(
        (row) => row.warehouseId === toWhId && row.locationId === null
      );
      if (toUnlocated) {
        await tx.stock.update({
          where: { id: toUnlocated.id },
          data: {
            quantity: Math.trunc(Number(toUnlocated.quantity)) + qty,
            updatedById: actorId,
          },
        });
      } else {
        await tx.stock.create({
          data: {
            companyId,
            productId: variant?.productId ?? null,
            variantId: variant?.id ?? null,
            variantSku: item.sku,
            productName: item.productName || variant?.name || item.sku,
            warehouseId: toWhId,
            locationId: null,
            updatedById: actorId,
            quantity: qty,
            reserved: 0,
            unavailable: 0,
          },
        });
      }
    }

    const movCount = await tx.stockMovement.count({ where: { companyId } });
    const movCode = `MOV-${String(movCount + 85).padStart(4, '0')}`;
    await tx.stockMovement.create({
      data: {
        companyId,
        code: movCode,
        productId: variant?.productId ?? null,
        variantId: variant?.id ?? null,
        variantSku: item.sku,
        productName: item.productName || variant?.name || item.sku,
        warehouseId: fromWhId,
        type: 'TRANSFER',
        syncStatus: 'ERP',
        origin: 'Transferencia entre bodegas',
        quantity: qty,
        reference: transferCode,
        notes:
          note ||
          (direction === 1
            ? `Traslado ${transferCode}`
            : `Reversión de traslado ${transferCode} por edición`),
        responsibleName: actorName,
        createdById: actorId,
        impact: {
          transferCode,
          direction: direction === 1 ? 'APPLY' : 'REVERSE',
          sourceWarehouseId: fromWhId,
          destWarehouseId: toWhId,
        } as Prisma.InputJsonValue,
      },
    });
  }
}

async function syncTransferRecordToContifico(
  companyId: string,
  transfer: TransferRecord
): Promise<TransferContificoSyncDto> {
  const cf = readCustomFields(transfer.customFields);
  const existingMovementId =
    typeof cf.contificoMovementId === 'string' && cf.contificoMovementId.trim()
      ? cf.contificoMovementId.trim()
      : null;

  if (!isContificoConfigured()) {
    const lastError = 'CONTIFICO_API_KEY no está configurada en el backend.';
    await prisma.warehouseTransfer.update({
      where: { id: transfer.id },
      data: {
        customFields: {
          ...cf,
          contificoLastError: lastError,
        } as Prisma.InputJsonValue,
      },
    });
    return extractContificoSync({ ...cf, contificoLastError: lastError });
  }

  try {
    const [sourceContificoId, destContificoId, posToken] = await Promise.all([
      resolveContificoWarehouseId(transfer.sourceWarehouse),
      resolveContificoWarehouseId(transfer.destWarehouse),
      resolveContificoPosToken(),
    ]);

    if (!sourceContificoId) {
      throw new Error(
        `La bodega origen (${transfer.sourceWarehouse.code}) no está vinculada en Contífico.`
      );
    }
    if (!destContificoId) {
      throw new Error(
        `La bodega destino (${transfer.destWarehouse.code}) no está vinculada en Contífico.`
      );
    }

    const detalles: Array<{ producto_id: string; cantidad: number; precio: number }> = [];
    const missingSkus: string[] = [];

    for (const item of transfer.items) {
      const qty = Math.max(0, Math.trunc(Number(item.qtySent || item.qtyRequested)));
      if (qty <= 0) continue;

      const localVariant = await prisma.productVariant.findFirst({
        where: { companyId, sku: item.sku, deletedAt: null },
        select: {
          id: true,
          sku: true,
          name: true,
          price: true,
          costPrice: true,
          taxRate: true,
          description: true,
          isActive: true,
          customFields: true,
        },
      });

      const resolved = await ensureVariantContificoProduct(
        localVariant
          ? {
              id: localVariant.id,
              sku: localVariant.sku,
              name: localVariant.name || item.productName,
              price: Number(localVariant.price ?? localVariant.costPrice ?? 0),
              taxRate: Number(localVariant.taxRate ?? 15),
              description: localVariant.description,
              isActive: localVariant.isActive,
              customFields: localVariant.customFields,
            }
          : {
              id: item.variantId ?? item.id,
              sku: item.sku,
              name: item.productName,
            }
      );
      if (!resolved.contificoProductId) {
        missingSkus.push(item.sku);
        continue;
      }

      const unitPrice = Number(localVariant?.price ?? localVariant?.costPrice ?? 0);
      detalles.push({
        producto_id: resolved.contificoProductId,
        cantidad: qty,
        precio: Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice : 0,
      });
    }

    if (detalles.length === 0) {
      throw new Error(
        `Ninguno de los SKUs de la transferencia existe en Contífico (${missingSkus.join(', ')}).`
      );
    }

    const payload = {
      tipo: 'TRA' as const,
      bodega_id: sourceContificoId,
      bodega_destino_id: destContificoId,
      fecha: formatContificoDate(transfer.shipDate || transfer.requestDate || new Date()),
      descripcion: `Transferencia ${transfer.code}${transfer.notes ? ` · ${transfer.notes}` : ''}`,
      generar_asiento: false,
      ...(posToken ? { pos: posToken } : {}),
      detalles,
    };

    const res = existingMovementId
      ? await updateContificoInventoryMovement(existingMovementId, payload)
      : await createContificoInventoryMovement(payload);

    const nextMovementId =
      (typeof res.id === 'string' && res.id.trim()) || existingMovementId;
    const nextMovementCode =
      (typeof res.codigo === 'string' && res.codigo.trim()) ||
      (typeof cf.contificoMovementCode === 'string' ? cf.contificoMovementCode : null);
    const syncedAt = new Date().toISOString();
    const warning =
      missingSkus.length > 0
        ? `Sincronizado parcialmente. SKUs no encontrados en Contífico: ${missingSkus.join(', ')}`
        : null;

    const nextCf = {
      ...cf,
      contificoMovementId: nextMovementId,
      contificoMovementCode: nextMovementCode,
      contificoSyncedAt: syncedAt,
      contificoLastError: warning,
    };

    await prisma.$transaction([
      prisma.warehouseTransfer.update({
        where: { id: transfer.id },
        data: {
          customFields: nextCf as Prisma.InputJsonValue,
        },
      }),
      prisma.stockMovement.updateMany({
        where: { companyId, reference: transfer.code, type: 'TRANSFER' },
        data: {
          syncStatus: 'CONTIFICO',
          referenceId: nextMovementId,
        },
      }),
    ]);

    return extractContificoSync(nextCf);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.warn(
      { err: error, transferCode: transfer.code },
      'Error sincronizando transferencia TRA en Contífico'
    );
    const nextCf = {
      ...cf,
      contificoLastError: message,
    };
    await prisma.warehouseTransfer.update({
      where: { id: transfer.id },
      data: {
        customFields: nextCf as Prisma.InputJsonValue,
      },
    });
    return extractContificoSync(nextCf);
  }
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
    source?: { code: string; city: string; name: string; responsible: string };
    destination?: { code: string; city: string; name: string; responsible: string };
    requestDate?: string;
    shipDate?: string | null;
    estimatedArrivalDate?: string | null;
    arrivalDate?: string | null;
    arrivalTime?: string | null;
    transporter?: Record<string, unknown> | null;
    guide?: Record<string, unknown> | null;
    inboundDocuments?: Array<Record<string, unknown>>;
    notes?: string;
    items?: Array<{
      id?: string;
      productName: string;
      sku: string;
      originLocation: string;
      requested: number;
      sent?: number;
      imageUrl?: string | null;
    }>;
    syncContifico?: boolean;
  }
): Promise<WarehouseTransferDto> {
  const companyId = actor.companyId;
  const current = await findTransferOrThrow(companyId, codeOrId);
  const actorName = await resolveActorFullName(actor.id);
  const currentCf = readCustomFields(current.customFields);
  const stockAlreadyApplied = Boolean(currentCf.stockApplied);

  const [newSourceWh, newDestWh] = await Promise.all([
    patch.source
      ? resolveOrCreateWarehouseByCode(companyId, actor.id, patch.source.code, {
          city: patch.source.city,
          name: patch.source.name,
        })
      : Promise.resolve(null),
    patch.destination
      ? resolveOrCreateWarehouseByCode(companyId, actor.id, patch.destination.code, {
          city: patch.destination.city,
          name: patch.destination.name,
        })
      : Promise.resolve(null),
  ]);

  const targetSourceId = newSourceWh?.id ?? current.sourceWarehouseId;
  const targetDestId = newDestWh?.id ?? current.destWarehouseId;
  if (targetSourceId === targetDestId) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'La bodega de origen y destino deben ser distintas.',
      'SAME_WAREHOUSE_TRANSFER'
    );
  }

  const targetStatus = patch.status ?? current.status;
  const routeOrItemsChanged =
    targetSourceId !== current.sourceWarehouseId ||
    targetDestId !== current.destWarehouseId ||
    patch.items !== undefined;
  const transitioningToApplied =
    !stockAlreadyApplied &&
    (targetStatus === 'IN_TRANSIT' ||
      targetStatus === 'PENDING_RECEIPT' ||
      targetStatus === 'RECEIVED' ||
      targetStatus === 'COMPLETED');

  let updated = await prisma.$transaction(async (tx) => {
    if (stockAlreadyApplied && routeOrItemsChanged) {
      await applyTransferStockDeltaInTx(
        tx,
        companyId,
        actor.id,
        actorName,
        current.code,
        current.sourceWarehouseId,
        current.destWarehouseId,
        current.items.map((item) => ({
          sku: item.sku,
          productName: item.productName,
          variantId: item.variantId,
          quantity: Math.trunc(Number(item.qtySent || item.qtyRequested)),
        })),
        -1
      );
    }

    if (patch.items !== undefined) {
      const skus = Array.from(new Set(patch.items.map((item) => item.sku)));
      const localVariants = await tx.productVariant.findMany({
        where: { companyId, sku: { in: skus }, deletedAt: null },
        select: {
          id: true,
          sku: true,
          imageUrl: true,
          product: { select: { thumbnailUrl: true, imageUrl: true } },
        },
      });
      const variantBySku = new Map(localVariants.map((v) => [v.sku, v]));

      await tx.transferItem.deleteMany({ where: { transferId: current.id } });
      await tx.transferItem.createMany({
        data: patch.items.map((item) => {
          const matched = variantBySku.get(item.sku);
          const qtyRequested = Math.max(1, Math.trunc(Number(item.requested)));
          const qtySent =
            item.sent !== undefined
              ? Math.max(0, Math.trunc(Number(item.sent)))
              : qtyRequested;
          return {
            transferId: current.id,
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
            qtyRequested,
            qtySent,
            qtyReceived: 0,
          };
        }),
      });
    }

    const nextCf = {
      ...currentCf,
      ...(transitioningToApplied || (stockAlreadyApplied && routeOrItemsChanged)
        ? { stockApplied: true }
        : {}),
    };

    const row = await tx.warehouseTransfer.update({
      where: { id: current.id },
      data: {
        sourceWarehouseId: targetSourceId,
        destWarehouseId: targetDestId,
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.requestDate !== undefined ? { requestDate: patch.requestDate } : {}),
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
        customFields: nextCf as Prisma.InputJsonValue,
      },
      include: transferInclude,
    });

    if (transitioningToApplied || (stockAlreadyApplied && routeOrItemsChanged)) {
      await applyTransferStockDeltaInTx(
        tx,
        companyId,
        actor.id,
        actorName,
        row.code,
        row.sourceWarehouseId,
        row.destWarehouseId,
        row.items.map((item) => ({
          sku: item.sku,
          productName: item.productName,
          variantId: item.variantId,
          quantity: Math.trunc(Number(item.qtySent || item.qtyRequested)),
        })),
        1
      );
    }

    return row;
  });

  const shouldSyncContifico =
    patch.syncContifico === true ||
    transitioningToApplied ||
    (stockAlreadyApplied && routeOrItemsChanged) ||
    (Boolean(currentCf.contificoMovementId) &&
      (routeOrItemsChanged || patch.notes !== undefined || patch.shipDate !== undefined));

  if (shouldSyncContifico) {
    await syncTransferRecordToContifico(companyId, updated);
    updated = await findTransferOrThrow(companyId, updated.id);
  }

  return toTransferDto(updated);
}

export async function manualSyncTransferToContifico(
  actor: AuthUser,
  codeOrId: string
): Promise<WarehouseTransferDto> {
  const companyId = actor.companyId;
  const current = await findTransferOrThrow(companyId, codeOrId);
  await syncTransferRecordToContifico(companyId, current);
  const refreshed = await findTransferOrThrow(companyId, current.id);
  return toTransferDto(refreshed);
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
    const currentCf = readCustomFields(current.customFields);
    const stockAlreadyApplied = Boolean(currentCf.stockApplied);

    if (!stockAlreadyApplied) {
      const actorName = await resolveActorFullName(actor.id);
      await applyTransferStockDeltaInTx(
        tx,
        actor.companyId,
        actor.id,
        actorName,
        current.code,
        current.sourceWarehouseId,
        current.destWarehouseId,
        reception.items
          .map((entry) => {
            const item = itemById.get(entry.itemId);
            if (!item || entry.good <= 0) return null;
            return {
              sku: item.sku,
              productName: item.productName,
              variantId: item.variantId,
              quantity: Math.trunc(Number(entry.good)),
            };
          })
          .filter((entry): entry is NonNullable<typeof entry> => entry !== null),
        1,
        `Recepción de transferencia ${current.code}`
      );
    }

    await tx.warehouseTransfer.update({
      where: { id: current.id },
      data: {
        status: hasPending ? 'WITH_DIFFERENCES' : 'COMPLETED',
        inboundGuide: docNumber,
        reception: reception as unknown as Prisma.InputJsonValue,
        incidents: nextIncidents as Prisma.InputJsonValue,
        inboundDocuments: inboundDocuments as Prisma.InputJsonValue,
        customFields: {
          ...currentCf,
          stockApplied: true,
        } as Prisma.InputJsonValue,
      },
    });
  });

  const afterTx = await findTransferOrThrow(actor.companyId, current.id);
  if (isContificoConfigured()) {
    await syncTransferRecordToContifico(actor.companyId, afterTx);
  }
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
