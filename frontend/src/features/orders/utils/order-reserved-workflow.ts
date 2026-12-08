// frontend/src/features/orders/utils/order-reserved-workflow.ts

import type { OrderReservedWorkflowState } from '../types/order-payments.types';

const STORAGE_PREFIX = 'unyx:order-reserved-workflow:';

export function emptyReservedWorkflow(): OrderReservedWorkflowState {
  return {
    stage: 'RESERVED',
    payments: [],
    preparation: null,
  };
}

export function readReservedWorkflow(orderNumber: string): OrderReservedWorkflowState {
  if (typeof window === 'undefined') {
    return emptyReservedWorkflow();
  }
  try {
    const raw = window.sessionStorage.getItem(`${STORAGE_PREFIX}${orderNumber}`);
    if (!raw) {
      return emptyReservedWorkflow();
    }
    const parsed = JSON.parse(raw) as Partial<OrderReservedWorkflowState>;
    return {
      stage: parsed.stage === 'PAYMENT_PROCESSING' ? 'PAYMENT_PROCESSING' : 'RESERVED',
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      preparation: parsed.preparation ?? null,
    };
  } catch {
    return emptyReservedWorkflow();
  }
}

export function writeReservedWorkflow(
  orderNumber: string,
  state: OrderReservedWorkflowState
): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.setItem(
      `${STORAGE_PREFIX}${orderNumber}`,
      JSON.stringify(state)
    );
  } catch {
    // El flujo visual no debe romperse si el navegador no permite guardar.
  }
}
