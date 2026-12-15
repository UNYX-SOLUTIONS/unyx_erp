import type { Metadata } from 'next';
import { WarehouseLocationsPage } from '@/features/warehouse/locations/components/WarehouseLocationsPage';

export const metadata: Metadata = {
  title: 'Bodegas y ubicaciones',
};

export default function LocationsPage() {
  return <WarehouseLocationsPage />;
}
