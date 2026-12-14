import type { Metadata } from 'next';
import { LocationDetailPage } from '@/features/warehouse/locations/components/LocationDetailPage';

export const metadata: Metadata = {
  title: 'Detalle de ubicación',
};

export default function LocationDetailRoute({
  params,
}: {
  params: { id: string };
}) {
  return <LocationDetailPage locationId={params.id} />;
}
