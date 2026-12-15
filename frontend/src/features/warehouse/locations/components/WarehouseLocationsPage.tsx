// frontend/src/features/warehouse/locations/components/WarehouseLocationsPage.tsx

'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { WarehousesPageClient } from '@/features/warehouses/components/WarehousesPageClient';
import { LocationsPageContent } from './LocationsPageContent';

type PageTab = 'bodegas' | 'ubicaciones';

export function WarehouseLocationsPage() {
  const [tab, setTab] = useState<PageTab>('ubicaciones');
  const [initialBodega, setInitialBodega] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    const bodegaParam = params.get('bodega');
    if (tabParam === 'bodegas') {
      setTab('bodegas');
    } else if (bodegaParam) {
      setTab('ubicaciones');
      setInitialBodega(bodegaParam);
    }
  }, []);

  return (
    <div className="mx-auto max-w-[1600px] space-y-4">
      <nav className="flex flex-wrap items-center gap-1.5 text-xs text-gray-400 dark:text-slate-500">
        <Link href="/" className="hover:text-gray-600 dark:hover:text-slate-300">
          Inicio
        </Link>
        <span>›</span>
        <Link
          href="/operations/warehouse/inventory"
          className="hover:text-gray-600 dark:hover:text-slate-300"
        >
          Bodega
        </Link>
        <span>›</span>
        <span className="font-medium text-gray-600 dark:text-slate-300">
          Bodegas y ubicaciones
        </span>
      </nav>

      <div className="flex gap-1 border-b border-gray-200 dark:border-slate-700">
        {(
          [
            ['bodegas', 'Bodegas'],
            ['ubicaciones', 'Ubicaciones'],
          ] as const
        ).map(([value, label]) => {
          const active = tab === value;
          return (
            <button
              key={value}
              type="button"
              onClick={() => setTab(value)}
              className={cn(
                '-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors',
                active
                  ? 'border-blue-600 text-blue-700 dark:border-blue-400 dark:text-blue-300'
                  : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-slate-400 dark:hover:text-slate-200'
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      {tab === 'bodegas' ? (
        <WarehousesPageClient />
      ) : (
        <LocationsPageContent initialWarehouseFilter={initialBodega} />
      )}
    </div>
  );
}
