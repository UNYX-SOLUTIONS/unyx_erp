import type { Metadata } from 'next';
import { TransferDetailPage } from '@/features/warehouse/transfers/components/TransferDetailPage';

export const metadata: Metadata = {
  title: 'Detalle de transferencia',
};

export default function TransferDetailRoute({
  params,
}: {
  params: { id: string };
}) {
  return <TransferDetailPage transferId={params.id} />;
}
