// frontend/src/features/orders/utils/order-tracking.ts

import type { Dispatch } from '@/features/logistics/types/logistics.types';
import type { OrderSummaryDto } from '../types/order-api.types';
import {
  ORDER_STATUS_META,
  type OrderStatus,
  type OrderStatusGroup,
  type OrderWorkflowStage,
} from '../types/order.types';
import { readReservedWorkflow } from './order-reserved-workflow';

export interface ResolvedOrderTracking {
  stage: OrderWorkflowStage;
  status: OrderStatus;
  group: OrderStatusGroup;
  label: string;
  detail?: string;
  progressPercent?: number;
  progressCaption?: string;
  matchedDispatch: Dispatch | null;
}

const STAGE_RANK: Record<OrderWorkflowStage, number> = {
  NEGOTIATION: 0,
  RESERVED: 1,
  PAYMENT_PROCESSING: 2,
  PICKING: 3,
  DISPATCHED: 4,
  IN_TRANSIT: 5,
  DELIVERED: 6,
  CANCELLED: -1,
};

function normalizeOrderKey(value: string | null | undefined): string {
  return (value ?? '').replace(/^#/, '').trim().toUpperCase();
}

function findMatchingDispatch(
  orderNumber: string,
  dispatches: Dispatch[]
): Dispatch | null {
  const target = normalizeOrderKey(orderNumber);
  if (!target) return null;

  return (
    dispatches.find((dispatch) => {
      const num = normalizeOrderKey(dispatch.orderNumber);
      const code = normalizeOrderKey(dispatch.orderCode);
      return num === target || code === target;
    }) ?? null
  );
}

function pickHigherStage(
  current: OrderWorkflowStage,
  candidate: OrderWorkflowStage
): OrderWorkflowStage {
  if (current === 'CANCELLED') {
    return current;
  }
  return STAGE_RANK[candidate] > STAGE_RANK[current] ? candidate : current;
}

export function resolveOrderTracking(
  order: OrderSummaryDto,
  dispatches: Dispatch[] = []
): ResolvedOrderTracking {
  const tracking = order.tracking;
  const matchedDispatch = findMatchingDispatch(order.number, dispatches);

  let stage: OrderWorkflowStage = order.status;

  if (order.status !== 'CANCELLED') {
    // 1. Avance desde órdenes de picking reales en PostgreSQL
    if (tracking && tracking.pickingOrdersCount > 0) {
      if (tracking.pickingStatus === 'READY') {
        stage = pickHigherStage(stage, 'DISPATCHED');
      } else {
        stage = pickHigherStage(stage, 'PICKING');
      }
    }

    // 2. Avance desde logística / despachos
    if (matchedDispatch) {
      if (matchedDispatch.status === 'DELIVERED') {
        stage = pickHigherStage(stage, 'DELIVERED');
      } else if (
        matchedDispatch.status === 'IN_ROUTE' ||
        matchedDispatch.status === 'INCIDENT'
      ) {
        stage = pickHigherStage(stage, 'IN_TRANSIT');
      } else {
        stage = pickHigherStage(stage, 'DISPATCHED');
      }
    }

    // 3. Flujo local (solo si aún está en RESERVED)
    if (order.status === 'RESERVED') {
      const local = readReservedWorkflow(order.number);
      if (local.stage === 'PREPARATION') {
        stage = pickHigherStage(stage, 'PICKING');
      } else if (local.stage === 'PAYMENT_PROCESSING') {
        stage = pickHigherStage(stage, 'PAYMENT_PROCESSING');
      }
    }
  }

  if (stage === 'PAYMENT_PROCESSING') {
    return {
      stage,
      status: 'RESERVED',
      group: 'COMERCIAL',
      label: 'Procesando pago',
      progressPercent: 38,
      progressCaption: 'Validando pago',
      matchedDispatch,
    };
  }

  const meta = ORDER_STATUS_META[stage];
  let detail: string | undefined;
  let progressPercent: number | undefined;
  let progressCaption: string | undefined;

  if (stage === 'PICKING') {
    const authUnits = tracking?.authorizedUnits ?? 0;
    const prepUnits = tracking?.preparedUnits ?? 0;
    if (authUnits > 0) {
      progressPercent = tracking?.progressPercent ?? Math.round((prepUnits / authUnits) * 100);
      progressCaption = `${prepUnits}/${authUnits} uds.`;
    } else {
      progressPercent = 0;
      progressCaption = 'Pendiente de inicio';
    }
    if (tracking?.pickingStatus === 'IN_TRANSFER') {
      detail = 'En transferencia';
    } else if (tracking?.pickingStatus === 'ASSIGNED') {
      detail = 'Asignado';
    }
  } else if (stage === 'DISPATCHED') {
    progressPercent = 75;
    if (matchedDispatch?.zone) {
      detail = matchedDispatch.zone;
    } else if (tracking && tracking.preparedUnits > 0) {
      progressCaption = `${tracking.preparedUnits}/${tracking.authorizedUnits} uds. listas`;
    } else {
      progressCaption = 'Listo para salida';
    }
  } else if (stage === 'IN_TRANSIT') {
    progressPercent = 88;
    if (matchedDispatch?.status === 'INCIDENT') {
      detail = 'Incidencia en ruta';
      progressCaption = 'Atención requerida';
    } else if (matchedDispatch?.teamName || matchedDispatch?.zone) {
      detail = matchedDispatch.teamName || matchedDispatch.zone;
      progressCaption = 'En camino';
    } else {
      progressCaption = 'En camino';
    }
  } else if (stage === 'DELIVERED') {
    progressPercent = 100;
    progressCaption = 'Completado';
  }

  return {
    stage,
    status: stage,
    group: meta.group,
    label: meta.label,
    ...(detail ? { detail } : {}),
    ...(progressPercent !== undefined ? { progressPercent } : {}),
    ...(progressCaption ? { progressCaption } : {}),
    matchedDispatch,
  };
}
