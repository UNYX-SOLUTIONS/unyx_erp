import type { Metadata } from 'next';
import { CountDetailPage } from '@/features/warehouse/counts/components/CountDetailPage';

export const metadata: Metadata = {
  title: 'Detalle de conteo',
};

export default function CountDetailRoute({
  params,
}: {
  params: { id: string };
}) {
  return <CountDetailPage countId={params.id} />;
}
