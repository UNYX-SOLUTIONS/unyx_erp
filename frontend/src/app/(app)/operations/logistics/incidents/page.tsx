import type { Metadata } from 'next';
import { IncidentsPageContent } from '@/features/logistics/components/incidents/IncidentsPageContent';

export const metadata: Metadata = {
  title: 'Incidencias',
};

export default function IncidentsPage() {
  return <IncidentsPageContent />;
}
