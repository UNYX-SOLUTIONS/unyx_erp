// frontend/src/features/orders/utils/order-detail-view.ts

import type { OrderStatusHistoryDto } from '../types/order-api.types';
import {
  ORDER_PROGRESS_STEPS,
  ORDER_STATUS_META,
  type OrderActivityEvent,
  type OrderProgressStep,
  type OrderStatus,
} from '../types/order.types';
import { formatOrderTime } from './format';

export function buildOrderProgressSteps(
  status: OrderStatus,
  history: OrderStatusHistoryDto[]
): OrderProgressStep[] {
  const previousStatus =
    status === 'CANCELLED'
      ? history.find((entry) => entry.toStatus === 'CANCELLED')?.fromStatus ?? 'DRAFT'
      : status;
  const currentIndex = ORDER_PROGRESS_STEPS.findIndex(
    (step) => step.status === previousStatus
  );

  return ORDER_PROGRESS_STEPS.map((step, index) => {
    if (step.kind === 'payment') {
      return {
        id: step.id,
        label: step.label,
        caption: 'Pendiente',
        state: 'pending' as const,
      };
    }

    const isCurrent = index === currentIndex;
    const isDone = status === 'DELIVERED' ? true : index < currentIndex;

    return {
      id: step.id,
      label: step.label,
      caption: isCurrent && status === 'CANCELLED' ? 'Cancelado' : step.caption,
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
