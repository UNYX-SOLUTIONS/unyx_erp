import type { Metadata } from 'next';
import { InventoryPageContent } from '@/features/warehouse/inventory/components/InventoryPageContent';

export const metadata: Metadata = {
  title: 'Inventario',
};

export default function InventoryPage() {
  return <InventoryPageContent />;
}
