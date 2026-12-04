import type { Metadata } from 'next';
import { WarehousesPageClient } from '@/features/warehouses/components/WarehousesPageClient';

export const metadata: Metadata = {
  title: 'Ubicaciones',
};

export default function LocationsPage() {
  return <WarehousesPageClient />;
}
