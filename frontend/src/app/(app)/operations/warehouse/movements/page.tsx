import type { Metadata } from 'next';
import { MovementsPageContent } from '@/features/warehouse/movements/components/MovementsPageContent';

export const metadata: Metadata = {
  title: 'Movimientos',
};

export default function MovementsPage() {
  return <MovementsPageContent />;
}
