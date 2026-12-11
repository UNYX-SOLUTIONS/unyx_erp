import type { Metadata } from 'next';
import { TransfersPageContent } from '@/features/warehouse/transfers/components/TransfersPageContent';

export const metadata: Metadata = {
  title: 'Transferencias',
};

export default function TransfersPage() {
  return <TransfersPageContent />;
}
