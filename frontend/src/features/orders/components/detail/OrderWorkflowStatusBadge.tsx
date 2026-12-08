// frontend/src/features/orders/components/detail/OrderWorkflowStatusBadge.tsx

'use client';

import { OrderStatusBadge } from '../OrderStatusBadge';
import type { OrderWorkflowStage } from '../../types/order.types';

interface Props {
  stage: OrderWorkflowStage;
}

export function OrderWorkflowStatusBadge({ stage }: Props) {
  if (stage === 'PAYMENT_PROCESSING') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
        <span className="h-1.5 w-1.5 rounded-full bg-blue-600 dark:bg-blue-400" />
        Procesando pago
      </span>
    );
  }

  return <OrderStatusBadge status={stage} dot />;
}
