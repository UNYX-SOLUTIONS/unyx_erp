import type { Metadata } from 'next';
import { TaxonomyManager } from '@/features/ai-knowledge-base/categories/components/TaxonomyManager';

export const metadata: Metadata = {
  title: 'Categorías · Base de conocimiento IA',
};

export default function KnowledgeCategoriesPage() {
  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
          Categorías
        </h1>
        <p className="text-sm text-gray-500 dark:text-slate-400">
          Categorías y subcategorías que usa el catálogo de productos.
        </p>
      </div>
      <TaxonomyManager />
    </div>
  );
}
