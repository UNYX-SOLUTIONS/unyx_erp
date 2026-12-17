import type { Metadata } from 'next';
import { HrPageContent } from '@/features/organization/components/HrPageContent';

export const metadata: Metadata = {
  title: 'RRHH y Ramas',
};

export default function HrPage() {
  return <HrPageContent />;
}
