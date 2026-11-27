import type { Metadata } from 'next';

import { OrderDetailPage } from '@/features/orders/pages/OrderDetailPage';

export const metadata: Metadata = {
  title: 'Detalle de pedido',
};

export default function OrderDetailRoute({ params }: { params: { id: string } }) {
  return <OrderDetailPage orderId={params.id} />;
}
