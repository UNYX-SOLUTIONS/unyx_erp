// frontend/src/features/orders/utils/order-reserved-workflow.ts

import type { OrderReservedWorkflowState } from '../types/order-payments.types';

const STORAGE_PREFIX = 'unyx:order-reserved-workflow:';

export function emptyReservedWorkflow(): OrderReservedWorkflowState {
  return {
    stage: 'RESERVED',
    orderNumber: '',
    customerName: '',
    payments: [],
    preparation: null,
    authorizations: [],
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
      stage:
        parsed.stage === 'PREPARATION'
          ? 'PREPARATION'
          : parsed.stage === 'PAYMENT_PROCESSING'
            ? 'PAYMENT_PROCESSING'
            : 'RESERVED',
      orderNumber:
        typeof parsed.orderNumber === 'string' ? parsed.orderNumber : '',
      customerName:
        typeof parsed.customerName === 'string' ? parsed.customerName : '',
      payments: Array.isArray(parsed.payments)
        ? parsed.payments.map((payment) => ({
            ...payment,
            status: payment.status ?? 'REGISTERED',
            rejectionReason: payment.rejectionReason ?? null,
            rejectedAt: payment.rejectedAt ?? null,
            rejectedBy: payment.rejectedBy ?? null,
            correctionReason: payment.correctionReason ?? null,
          }))
        : [],
      preparation: parsed.preparation ?? null,
      authorizations: Array.isArray(parsed.authorizations) ? parsed.authorizations : [],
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
