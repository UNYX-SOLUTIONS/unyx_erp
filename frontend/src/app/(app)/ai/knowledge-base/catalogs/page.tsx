import type { Metadata } from 'next';
import { CatalogsPage } from '@/features/ai-knowledge-base/catalogs/components/CatalogsPage';

export const metadata: Metadata = {
  title: 'Catálogos IA',
};

export default function KnowledgeCatalogsPage() {
  return <CatalogsPage />;
}
