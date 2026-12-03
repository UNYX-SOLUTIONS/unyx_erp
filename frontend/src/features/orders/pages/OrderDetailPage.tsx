// frontend/src/features/orders/pages/OrderDetailPage.tsx

'use client';

import Link from 'next/link';
import { ArrowLeft, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useOrder } from '../hooks/useOrders';
import { getOrderErrorMessage } from '../utils/errors';
import { OrderCommercialDetail } from '../components/detail/OrderCommercialDetail';
import { OrderDetailHeader } from '../components/detail/OrderDetailHeader';
import { OrderProgressPanel } from '../components/detail/OrderProgressPanel';
import { OrderStatusActions } from '../components/detail/OrderStatusActions';
import { buildOrderActivity, buildOrderProgressSteps } from '../utils/order-detail-view';

interface Props {
  orderId: string;
}

function DetailSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-16 animate-pulse rounded-lg bg-white dark:bg-slate-900" />
      <div className="h-24 animate-pulse rounded-lg bg-white dark:bg-slate-900" />
      <div className="h-72 animate-pulse rounded-lg bg-white dark:bg-slate-900" />
    </div>
  );
}

export function OrderDetailPage({ orderId }: Props) {
  const orderQuery = useOrder(orderId);

  if (orderQuery.isLoading) {
    return <DetailSkeleton />;
  }

  if (orderQuery.isError || !orderQuery.data) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-gray-200 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
        <p className="text-sm text-gray-600 dark:text-slate-300">
          {getOrderErrorMessage(orderQuery.error, 'No se pudo cargar el pedido.')}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button variant="outline" onClick={() => void orderQuery.refetch()} className="gap-2">
            <RotateCw className="h-4 w-4" />
            Reintentar
          </Button>
          <Button asChild variant="ghost" className="gap-2">
            <Link href="/operations/orders">
              <ArrowLeft className="h-4 w-4" />
              Volver a pedidos
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  const order = orderQuery.data;
  const steps = buildOrderProgressSteps(order.status, order.statusHistory);
  const activity = buildOrderActivity(order.statusHistory);

  return (
    <div className="space-y-4">
      <OrderDetailHeader order={order} />
      <OrderStatusActions order={order} />
      <OrderProgressPanel steps={steps} activity={activity} />
      <OrderCommercialDetail order={order} />
    </div>
  );
}
