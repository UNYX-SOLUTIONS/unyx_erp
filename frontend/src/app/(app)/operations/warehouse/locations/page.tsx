import type { Metadata } from 'next';
import { LocationsPageContent } from '@/features/warehouse/locations/components/LocationsPageContent';

export const metadata: Metadata = {
  title: 'Ubicaciones de bodega',
};

export default function LocationsPage() {
  return <LocationsPageContent />;
}
