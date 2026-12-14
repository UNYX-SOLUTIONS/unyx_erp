import type { Metadata } from 'next';
import { CountsPageContent } from '@/features/warehouse/counts/components/CountsPageContent';

export const metadata: Metadata = {
  title: 'Conteos',
};

export default function CountsPage() {
  return <CountsPageContent />;
}
