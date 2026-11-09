import type { Metadata } from 'next';
import { Library } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Catálogos IA',
};

export default function KnowledgeCatalogsPage() {
  return (
    <div className="mx-auto max-w-[1600px]">
      <div className="rounded-lg border border-gray-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <Library className="mx-auto h-10 w-10 text-gray-400 dark:text-slate-500" />
        <h1 className="mt-3 text-lg font-semibold text-gray-900 dark:text-slate-100">
          Catálogos
        </h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
          Próximamente: catálogos comerciales y documentos de referencia.
        </p>
      </div>
    </div>
  );
}
