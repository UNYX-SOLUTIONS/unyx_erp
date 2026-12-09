import type { Metadata } from 'next';
import { PreparationPageContent } from '@/features/warehouse/preparation/components/PreparationPageContent';

export const metadata: Metadata = {
  title: 'Preparación',
};

export default function PreparationPage() {
  return <PreparationPageContent />;
}
