import type { Metadata } from 'next';
import { TaxonomyManager } from '@/features/ai-knowledge-base/catalogs/components/TaxonomyManager';

export const metadata: Metadata = {
  title: 'Catálogos IA',
};

export default function KnowledgeCatalogsPage() {
  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
          Catálogos
        </h1>
        <p className="text-sm text-gray-500 dark:text-slate-400">
          Taxonomía de productos para la IA y el catálogo comercial.
        </p>
      </div>
      <TaxonomyManager />
    </div>
  );
}
