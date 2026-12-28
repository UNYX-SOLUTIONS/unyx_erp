import type { Metadata } from 'next';
import { PreparationDetailPage } from '@/features/warehouse/preparation/components/PreparationDetailPage';

export const metadata: Metadata = {
  title: 'Detalle de preparación',
};

export default function PickingDetailRoute({
  params,
}: {
  params: { id: string };
}) {
  return <PreparationDetailPage orderId={decodeURIComponent(params.id)} />;
}
