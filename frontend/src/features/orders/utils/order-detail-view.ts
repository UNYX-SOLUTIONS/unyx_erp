// frontend/src/features/orders/utils/order-detail-view.ts

import type { OrderStatusHistoryDto } from '../types/order-api.types';
import {
  ORDER_PROGRESS_STEPS,
  ORDER_STATUS_META,
  type OrderActivityEvent,
  type OrderProgressStep,
  type OrderStatus,
  type OrderWorkflowStage,
} from '../types/order.types';
import { formatOrderTime } from './format';

export function buildOrderProgressSteps(
  stage: OrderWorkflowStage,
  history: OrderStatusHistoryDto[],
  options?: { paymentCompleted?: boolean }
): OrderProgressStep[] {
  if (stage === 'PAYMENT_PROCESSING') {
    return ORDER_PROGRESS_STEPS.map((step, index) => ({
      id: step.id,
      label: step.label,
      caption: step.kind === 'payment' ? 'En revisión' : step.caption,
      state:
        step.kind === 'payment'
          ? ('active' as const)
          : index < 2
            ? ('done' as const)
            : ('pending' as const),
    }));
  }

  const previousStatus: OrderStatus =
    stage === 'CANCELLED'
      ? history.find((entry) => entry.toStatus === 'CANCELLED')?.fromStatus ?? 'NEGOTIATION'
      : stage;
  const currentIndex = ORDER_PROGRESS_STEPS.findIndex(
    (step) => step.status === previousStatus
  );

  return ORDER_PROGRESS_STEPS.map((step, index) => {
    if (step.kind === 'payment') {
      const paymentCompleted = options?.paymentCompleted === true;
      return {
        id: step.id,
        label: step.label,
        caption: paymentCompleted ? 'Validado' : 'Pendiente',
        state: paymentCompleted ? ('done' as const) : ('pending' as const),
      };
    }

    const isCurrent = index === currentIndex;
    const isDone = stage === 'DELIVERED' ? true : index < currentIndex;

    return {
      id: step.id,
      label: step.label,
      caption: isCurrent && stage === 'CANCELLED' ? 'Cancelado' : step.caption,
      state: isDone ? 'done' : isCurrent ? 'active' : 'pending',
    };
  });
}

export function buildOrderActivity(history: OrderStatusHistoryDto[]): OrderActivityEvent[] {
  return history.map((entry) => {
    const fromLabel = entry.fromStatus ? ORDER_STATUS_META[entry.fromStatus].label : null;
    const toLabel = ORDER_STATUS_META[entry.toStatus].label;
    const fallbackDescription = fromLabel
      ? `${fromLabel} → ${toLabel}`
      : `Pedido creado en ${toLabel}`;
    const generatedPrefix =
      entry.fromStatus && entry.toStatus
        ? `Cambio de ${entry.fromStatus} a ${entry.toStatus}.`
        : null;
    const note = entry.note?.trim() ?? '';
    let comment = '';
    if (entry.fromStatus) {
      comment =
        generatedPrefix && note.startsWith(generatedPrefix)
          ? note.slice(generatedPrefix.length).trim()
          : note;
    }

    return {
      id: entry.id,
      time: formatOrderTime(entry.createdAt),
      description: comment ? `${fallbackDescription} · ${comment}` : fallbackDescription,
      ...(entry.changedByName ? { actor: entry.changedByName } : {}),
      tone:
        entry.toStatus === 'CANCELLED'
          ? 'red'
          : entry.toStatus === 'DELIVERED'
            ? 'green'
            : 'blue',
    };
  });
}
