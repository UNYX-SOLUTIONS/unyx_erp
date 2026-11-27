// frontend/src/features/orders/pages/OrderDetailPage.tsx

'use client';

import { getOrderDetail } from '../data/order-detail.mock';
import { OrderCommercialDetail } from '../components/detail/OrderCommercialDetail';
import { OrderDetailHeader } from '../components/detail/OrderDetailHeader';
import { OrderIncidentsCard } from '../components/detail/OrderIncidentsCard';
import { OrderOperationalSection } from '../components/detail/OrderOperationalSection';
import { OrderProgressPanel } from '../components/detail/OrderProgressPanel';

interface Props {
  orderId: string;
}

export function OrderDetailPage({ orderId }: Props) {
  const order = getOrderDetail(orderId);

  return (
    <div className="space-y-4">
      <OrderDetailHeader order={order} />
      <OrderProgressPanel steps={order.progress} activity={order.activity} />
      <OrderCommercialDetail order={order} />
      <OrderOperationalSection payment={order.payment} logistics={order.logistics} />
      <OrderIncidentsCard incidents={order.incidents} />
    </div>
  );
}
