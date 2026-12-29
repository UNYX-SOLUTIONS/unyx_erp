// frontend/src/features/warehouse/preparation/utils/preparation-local.ts

import type { OrderReservedWorkflowState } from '@/features/orders/types/order-payments.types';
import type { Warehouse } from '@/features/warehouses/types/warehouse-types';
import type {
  PreparationLocalState,
  PreparationOrder,
} from '../types/preparation.types';

const ORDER_WORKFLOW_PREFIX = 'unyx:order-reserved-workflow:';
const PREPARATION_STATE_KEY = 'unyx:preparation-orders';

export function readPreparationLocalState(): PreparationLocalState {
  if (typeof window === 'undefined') {
    return {};
  }
  try {
    const raw = window.sessionStorage.getItem(PREPARATION_STATE_KEY);
    return raw ? (JSON.parse(raw) as PreparationLocalState) : {};
  } catch {
    return {};
  }
}

export function writePreparationLocalState(state: PreparationLocalState): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.setItem(PREPARATION_STATE_KEY, JSON.stringify(state));
  } catch {
    // Estado local best-effort.
  }
}

function resolveWarehouse(
  warehouses: Warehouse[],
  city: string,
  defaultWarehouse: Warehouse | null
): Warehouse | null {
  if (city) {
    const match = warehouses.find(
      (warehouse) =>
        warehouse.city?.toLowerCase() === city.toLowerCase() ||
        warehouse.name.toLowerCase().includes(city.toLowerCase())
    );
    if (match) {
      return match;
    }
  }
  return defaultWarehouse;
}

export function readPreparationOrders(
  warehouses: Warehouse[],
  defaultWarehouse: Warehouse | null
): PreparationOrder[] {
  if (typeof window === 'undefined') {
    return [];
  }
  const localState = readPreparationLocalState();
  const orders: PreparationOrder[] = [];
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
      if (!state.preparation || !Array.isArray(state.authorizations)) {
        continue;
      }
      const registeredPayments = (state.payments ?? []).filter(
        (payment) => payment.amount > 0 && payment.status !== 'REJECTED'
      );
      if (registeredPayments.length === 0) {
        continue;
      }
      const paymentsTotal =
        Math.round(
          registeredPayments.reduce((sum, payment) => sum + payment.amount, 0) * 100
        ) / 100;
      const orderNumber =
        state.orderNumber || key.slice(ORDER_WORKFLOW_PREFIX.length);
      const customerName = state.customerName || '—';
      const orderSuffix = orderNumber.slice(-3);

      for (const authorization of state.authorizations) {
        const id = `${orderNumber}-${authorization.number}`;
        const local = localState[id];
        const warehouse = resolveWarehouse(
          warehouses,
          authorization.deliveryCity,
          defaultWarehouse
        );
        orders.push({
          id,
          code: `#OP-${orderSuffix}-${String(authorization.number).padStart(2, '0')}`,
          orderNumber,
          customerName,
          authorizedUnits: authorization.authorizedUnits,
          authorizedValue: authorization.authorizedValue,
          deliveryDate: authorization.deliveryDate,
          toBeArranged: authorization.toBeArranged,
          authorizedAt: authorization.authorizedAt,
          items: authorization.items.map((item) => ({
            itemId: item.itemId,
            productName: item.productName,
            variantSku: item.variantSku,
            authorizedQuantity: item.authorizedQuantity,
            unitPrice: item.unitPrice,
          })),
          status: local?.status ?? 'PENDING',
          preparedUnits: local?.preparedUnits ?? 0,
          responsibleId: local?.responsibleId ?? null,
          responsibleName: local?.responsibleName ?? null,
          warehouseId: warehouse?.id ?? null,
          warehouseCode: warehouse?.code ?? null,
          paymentsCount: registeredPayments.length,
          paymentsTotal,
        });
      }
    }
  } catch {
    return orders;
  }

  return orders.sort(
    (a, b) => new Date(b.authorizedAt).getTime() - new Date(a.authorizedAt).getTime()
  );
}
