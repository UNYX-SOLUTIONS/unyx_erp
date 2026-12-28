// frontend/src/features/logistics/components/control-center/ControlCenterKpis.tsx

'use client';

import type { ControlCenterKpiCounts } from '../../types/logistics.types';

const KPI_ITEMS: Array<{ key: keyof ControlCenterKpiCounts; label: string }> = [
  { key: 'toSchedule', label: 'Por programar' },
  { key: 'scheduled', label: 'Programados' },
  { key: 'toPick', label: 'Por recoger' },
  { key: 'inRoute', label: 'En ruta' },
  { key: 'delayed', label: 'Atrasados' },
  { key: 'delivered', label: 'Entregados' },
  { key: 'incident', label: 'Incidencias' },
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
          className="rounded-lg border border-gray-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900"
        >
          <p className="text-[10px] font-medium text-gray-500 dark:text-slate-400">
            {item.label}
          </p>
          <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-slate-100">
            {counts[item.key]}
          </p>
        </div>
      ))}
    </div>
  );
}
