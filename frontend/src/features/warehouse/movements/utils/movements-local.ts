// frontend/src/features/warehouse/movements/utils/movements-local.ts

import type { Warehouse } from '@/features/warehouses/types/warehouse-types';
import type {
  InventoryLocalReservation,
  InventoryMovement,
  InventoryProduct,
} from '@/features/warehouse/inventory/types/inventory.types';
import { getVariantAllocations } from '@/features/warehouse/inventory/utils/inventory-local';
import type { MovementImpact, MovementRow } from '../types/movement.types';

export interface ActiveBlockInfo {
  movement: InventoryMovement;
  released: number;
  remaining: number;
}

export function getActiveBlocks(
  movements: InventoryMovement[],
  variantSku: string,
  warehouseId?: string | null
): ActiveBlockInfo[] {
  const releases = movements.filter((movement) => movement.type === 'RELEASE');
  return movements
    .filter(
      (movement) =>
        movement.type === 'BLOCK' &&
        movement.variantSku === variantSku &&
        (!warehouseId || movement.warehouseId === warehouseId)
    )
    .map((movement) => {
      const released = releases
        .filter((release) => release.sourceReference === movement.reference)
        .reduce((sum, release) => sum + release.quantity, 0);
      return { movement, released, remaining: movement.quantity - released };
    })
    .filter((block) => block.remaining > 0)
    .sort(
      (a, b) =>
        new Date(b.movement.createdAt).getTime() -
        new Date(a.movement.createdAt).getTime()
    );
}

export function getBlockedQuantity(
  movements: InventoryMovement[],
  variantSku: string,
  warehouseId?: string | null
): number {
  return getActiveBlocks(movements, variantSku, warehouseId).reduce(
    (sum, block) => sum + block.remaining,
    0
  );
}

interface BuildInput {
  products: InventoryProduct[];
  warehouses: Warehouse[];
  defaultWarehouseId: string | null;
  distributions: Record<string, Record<string, number>>;
  reservations: InventoryLocalReservation[];
  movements: InventoryMovement[];
  reservedBySku: Record<string, number>;
}

function emptyImpact(): MovementImpact {
  return {
    physicalBefore: 0,
    physicalAfter: 0,
    reservedBefore: 0,
    reservedAfter: 0,
    unavailableBefore: 0,
    unavailableAfter: 0,
    availableBefore: 0,
    availableAfter: 0,
  };
}

export function buildMovementRows({
  products,
  warehouses,
  defaultWarehouseId,
  distributions,
  reservations,
  movements,
  reservedBySku,
}: BuildInput): MovementRow[] {
  const warehouseById = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse]));
  const variantBySku = new Map<
    string,
    { product: InventoryProduct; variant: InventoryProduct['variants'][number] }
  >();
  const variantById = new Map<
    string,
    { product: InventoryProduct; variant: InventoryProduct['variants'][number] }
  >();
  for (const product of products) {
    for (const variant of product.variants) {
      variantBySku.set(variant.sku, { product, variant });
      variantById.set(variant.id, { product, variant });
    }
  }

  const rows: Array<Omit<MovementRow, 'code'> & { code?: string }> = [];
  const cumulativeReserved = new Map<string, number>();

  const sortedReservations = [...reservations].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  for (const reservation of sortedReservations) {
    const lookup = variantBySku.get(reservation.variantSku);
    const variant = lookup?.variant ?? null;
    const product = lookup?.product ?? null;
    const allocations = variant
      ? getVariantAllocations(
          variant,
          distributions[variant.id] ?? distributions[variant.sku],
          defaultWarehouseId
        ).sort((a, b) => b.quantity - a.quantity)
      : [];
    const primaryAllocation = allocations[0] ?? null;
    const warehouse = primaryAllocation
      ? warehouseById.get(primaryAllocation.warehouseId) ?? null
      : null;
    const physical = variant?.physicalStock ?? 0;
    const beforeReserved = cumulativeReserved.get(reservation.variantSku) ?? 0;
    const afterReserved = beforeReserved + reservation.reservedQuantity;
    cumulativeReserved.set(reservation.variantSku, afterReserved);

    rows.push({
      id: reservation.id,
      kind: 'RESERVATION',
      occurredAt: reservation.createdAt,
      productName: product?.name ?? reservation.productName,
      productSku: product?.sku ?? '',
      variantId: variant?.id ?? null,
      variantSku: reservation.variantSku,
      variantName: variant?.name ?? '',
      imageUrl: variant?.imageUrl ?? product?.imageUrl ?? null,
      category: product?.line ?? product?.category ?? null,
      warehouseId: warehouse?.id ?? null,
      warehouseCode: warehouse?.code ?? null,
      warehouseName: warehouse?.name ?? null,
      quantity: reservation.reservedQuantity,
      reference: reservation.orderNumber,
      responsible: 'Asesor',
      syncStatus: 'ERP',
      origin: 'Módulo de Pedidos',
      notes: `Reserva generada desde el pedido ${reservation.orderNumber}.`,
      orderNumber: reservation.orderNumber,
      impact: {
        physicalBefore: physical,
        physicalAfter: physical,
        reservedBefore: beforeReserved,
        reservedAfter: afterReserved,
        unavailableBefore: 0,
        unavailableAfter: 0,
        availableBefore: Math.max(0, physical - beforeReserved),
        availableAfter: Math.max(0, physical - afterReserved),
      },
    });
  }

  for (const movement of movements) {
    const lookup =
      variantById.get(movement.variantId) ??
      variantBySku.get(movement.variantSku) ??
      null;
    const variant = lookup?.variant ?? null;
    const product = lookup?.product ?? null;
    const warehouse = movement.warehouseId
      ? warehouseById.get(movement.warehouseId) ?? null
      : null;
    const physical = variant?.physicalStock ?? 0;
    const reserved = variant ? reservedBySku[variant.sku] ?? 0 : 0;
    const kind: MovementRow['kind'] =
      movement.type === 'ADJUSTMENT'
        ? 'ADJUSTMENT'
        : movement.type === 'BLOCK'
          ? 'BLOCK'
          : movement.type === 'RELEASE'
            ? 'RELEASE'
            : movement.type === 'IN' || movement.type === 'INITIAL' || movement.type === 'RETURN'
              ? 'IN'
              : movement.type === 'OUT'
                ? 'OUT'
                : movement.type === 'RESERVATION'
                  ? 'RESERVATION'
                  : movement.type === 'AUTHORIZATION'
                    ? 'AUTHORIZATION'
                    : 'TRANSFER';

    rows.push({
      id: movement.id,
      code: movement.code,
      kind,
      occurredAt: movement.createdAt,
      productName: movement.productName ?? product?.name ?? movement.variantSku,
      productSku: movement.productSku ?? product?.sku ?? '',
      variantId: variant?.id ?? movement.variantId,
      variantSku: movement.variantSku,
      variantName: movement.variantName ?? variant?.name ?? '',
      imageUrl: movement.imageUrl ?? variant?.imageUrl ?? product?.imageUrl ?? null,
      category: movement.category ?? product?.line ?? product?.category ?? null,
      warehouseId: warehouse?.id ?? null,
      warehouseCode: warehouse?.code ?? null,
      warehouseName: warehouse?.name ?? null,
      quantity: movement.quantity,
      reference: movement.reference,
      responsible: movement.responsible,
      syncStatus: movement.syncStatus === 'CONTIFICO' ? 'CONTIFICO' : 'ERP',
      origin: 'Módulo de Bodega',
      notes: movement.notes || movement.reference,
      orderNumber: movement.orderNumber ?? null,
      impact:
        movement.impact ?? {
          ...emptyImpact(),
          physicalBefore: physical,
          physicalAfter: physical,
          reservedBefore: reserved,
          reservedAfter: reserved,
          availableBefore: Math.max(0, physical - reserved),
          availableAfter: Math.max(0, physical - reserved),
        },
    });
  }

  const sorted = rows.sort(
    (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
  );

  return sorted.map((row, index) => ({
    ...row,
    code:
      row.code?.trim() ||
      `MOV-${String(85 + sorted.length - 1 - index).padStart(4, '0')}`,
  }));
}
