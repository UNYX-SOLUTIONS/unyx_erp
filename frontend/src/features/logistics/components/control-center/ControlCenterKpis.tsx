'use client';

import type { ControlCenterKpiCounts } from '../../types/logistics.types';

const KPI_ITEMS: Array<{
  key: keyof ControlCenterKpiCounts;
  label: string;
  toneClass: string;
}> = [
  {
    key: 'toSchedule',
    label: 'Por programar',
    toneClass: 'text-gray-900 dark:text-slate-100',
  },
  {
    key: 'scheduled',
    label: 'Programados',
    toneClass: 'text-blue-600 dark:text-blue-400',
  },
  {
    key: 'toPick',
    label: 'Por recoger',
    toneClass: 'text-indigo-600 dark:text-indigo-400',
  },
  {
    key: 'inRoute',
    label: 'En ruta',
    toneClass: 'text-sky-600 dark:text-sky-400',
  },
  {
    key: 'delayed',
    label: 'Atrasados',
    toneClass: 'text-amber-600 dark:text-amber-400',
  },
  {
    key: 'delivered',
    label: 'Entregados',
    toneClass: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    key: 'incident',
    label: 'Incidencias',
    toneClass: 'text-red-600 dark:text-red-400',
  },
];

export function ControlCenterKpis({
  counts,
}: {
  counts: ControlCenterKpiCounts;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
      {KPI_ITEMS.map((item) => (
        <div
          key={item.key}
          className="rounded-lg border border-gray-200 bg-white px-4 py-3.5 dark:border-slate-700 dark:bg-slate-900"
        >
          <p className="text-sm font-medium text-gray-500 dark:text-slate-400">
            {item.label}
          </p>
          <p className={`mt-1 text-2xl font-semibold ${item.toneClass}`}>
            {counts[item.key]}
          </p>
        </div>
      ))}
    </div>
  );
}
