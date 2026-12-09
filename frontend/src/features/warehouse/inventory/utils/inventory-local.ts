// frontend/src/features/warehouse/inventory/utils/inventory-local.ts

import type { OrderReservedWorkflowState } from '@/features/orders/types/order-payments.types';
import type {
  InventoryLocalReservation,
  InventoryMovement,
  InventoryVariant,
  WarehouseAllocation,
} from '../types/inventory.types';

const DISTRIBUTION_PREFIX = 'unyx:inventory-distribution:';
const MOVEMENTS_KEY = 'unyx:inventory-movements';
const ORDER_WORKFLOW_PREFIX = 'unyx:order-reserved-workflow:';

export function readDistributions(): Record<string, Record<string, number>> {
  if (typeof window === 'undefined') {
    return {};
  }
  const result: Record<string, Record<string, number>> = {};
  try {
    for (let index = 0; index < window.sessionStorage.length; index += 1) {
      const key = window.sessionStorage.key(index);
      if (!key?.startsWith(DISTRIBUTION_PREFIX)) {
        continue;
      }
      const variantId = key.slice(DISTRIBUTION_PREFIX.length);
      const raw = window.sessionStorage.getItem(key);
      if (!raw) {
        continue;
      }
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const allocations: Record<string, number> = {};
      for (const [warehouseId, quantity] of Object.entries(parsed)) {
        const numeric = Number(quantity);
        if (Number.isFinite(numeric) && numeric > 0) {
          allocations[warehouseId] = Math.trunc(numeric);
        }
      }
      result[variantId] = allocations;
    }
  } catch {
    return result;
  }
  return result;
}

export function writeDistribution(
  variantId: string,
  allocations: Record<string, number>
): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.setItem(
      `${DISTRIBUTION_PREFIX}${variantId}`,
      JSON.stringify(allocations)
    );
  } catch {
    // La distribución es local; si el navegador no puede guardar, la UI sigue viva.
  }
}

export function readMovements(): InventoryMovement[] {
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    const raw = window.sessionStorage.getItem(MOVEMENTS_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as InventoryMovement[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendMovement(movement: InventoryMovement): InventoryMovement[] {
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    const current = readMovements();
    const next = [movement, ...current].slice(0, 200);
    window.sessionStorage.setItem(MOVEMENTS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return readMovements();
  }
}

export function readLocalReservations(): InventoryLocalReservation[] {
  if (typeof window === 'undefined') {
    return [];
  }
  const reservations: InventoryLocalReservation[] = [];
  try {
    for (let index = 0; index < window.sessionStorage.length; index += 1) {
      const key = window.sessionStorage.key(index);
      if (!key?.startsWith(ORDER_WORKFLOW_PREFIX)) {
        continue;
      }
      const raw = window.sessionStorage.getItem(key);
      if (!raw) {
        continue;
      }
      const state = JSON.parse(raw) as Partial<OrderReservedWorkflowState>;
      if (!state.preparation) {
        continue;
      }
      const orderNumber =
        state.orderNumber || key.slice(ORDER_WORKFLOW_PREFIX.length);
      const customerName = state.customerName || '—';
      const authorizedBySku: Record<string, number> = {};
      const authorizedAtBySku: Record<string, string> = {};
      for (const authorization of state.authorizations ?? []) {
        for (const item of authorization.items) {
          authorizedBySku[item.variantSku] =
            (authorizedBySku[item.variantSku] ?? 0) + item.authorizedQuantity;
          if (!authorizedAtBySku[item.variantSku]) {
            authorizedAtBySku[item.variantSku] = authorization.authorizedAt;
          }
        }
      }

      for (const item of state.preparation.items) {
        if (item.reservedQuantity <= 0) {
          continue;
        }
        reservations.push({
          id: `${orderNumber}-${item.itemId}`,
          orderNumber,
          customerName,
          variantSku: item.variantSku,
          productName: item.productName,
          reservedQuantity: item.reservedQuantity,
          authorizedQuantity: authorizedBySku[item.variantSku] ?? 0,
          status:
            state.stage === 'PREPARATION'
              ? 'PREPARATION'
              : 'PAYMENT_PROCESSING',
          createdAt: state.preparation.submittedAt,
          authorizedAt: authorizedAtBySku[item.variantSku] ?? null,
        });
      }
    }
  } catch {
    return reservations;
  }
  return reservations;
}

export function getVariantAllocations(
  variant: InventoryVariant,
  saved: Record<string, number> | undefined,
  defaultWarehouseId: string | null
): WarehouseAllocation[] {
  if (saved && Object.keys(saved).length > 0) {
    return Object.entries(saved)
      .filter(([, quantity]) => quantity > 0)
      .map(([warehouseId, quantity]) => ({ warehouseId, quantity }));
  }
  if (variant.physicalStock > 0 && defaultWarehouseId) {
    return [{ warehouseId: defaultWarehouseId, quantity: variant.physicalStock }];
  }
  return [];
}

export function getWarehouseCodes(
  allocations: WarehouseAllocation[],
  warehouseCodeById: Map<string, string>
): string[] {
  return Array.from(
    new Set(
      allocations
        .filter((allocation) => allocation.quantity > 0)
        .map((allocation) => warehouseCodeById.get(allocation.warehouseId))
        .filter((code): code is string => Boolean(code))
    )
  );
}

export function allocateReservedProportionally(
  reservedTotal: number,
  allocations: WarehouseAllocation[]
): number[] {
  if (reservedTotal <= 0 || allocations.length === 0) {
    return allocations.map(() => 0);
  }
  const totalPhysical = allocations.reduce(
    (sum, allocation) => sum + allocation.quantity,
    0
  );
  if (totalPhysical <= 0) {
    return allocations.map(() => 0);
  }
  const values = allocations.map((allocation) =>
    Math.floor((reservedTotal * allocation.quantity) / totalPhysical)
  );
  let remainder = reservedTotal - values.reduce((sum, value) => sum + value, 0);
  let index = 0;
  while (remainder > 0 && allocations.length > 0) {
    values[index % values.length] += 1;
    remainder -= 1;
    index += 1;
  }
  return values;
}
