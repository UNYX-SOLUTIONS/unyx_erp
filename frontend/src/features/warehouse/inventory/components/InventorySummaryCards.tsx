// frontend/src/features/warehouse/inventory/components/InventorySummaryCards.tsx

'use client';

import {
  Ban,
  Boxes,
  CheckCircle2,
  Lock,
  Warehouse,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { InventorySummary } from '../types/inventory.types';

interface Props {
  summary: InventorySummary;
}

const numberFormatter = new Intl.NumberFormat('es-EC');

function SummaryCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  tone: 'blue' | 'gray' | 'amber' | 'red' | 'green';
}) {
  const toneClasses = {
    blue: 'bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300',
    gray: 'bg-gray-100 text-gray-500 dark:bg-slate-800 dark:text-slate-400',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300',
    red: 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-300',
    green:
      'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300',
  } as const;

  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
          {label}
        </p>
        <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-slate-100">
          {numberFormatter.format(value)}
        </p>
      </div>
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-gray-50 text-gray-600 dark:bg-slate-800 dark:text-slate-400"
      >
        <Icon className={cn('h-4 w-4',
          toneClasses[tone]
        )} />
      </span>
    </div>
  );
}

export function InventorySummaryCards({ summary }: Props) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <SummaryCard
        icon={Boxes}
        label="Variantes activas"
        value={summary.activeVariants}
        tone="gray"
      />
      <SummaryCard
        icon={Warehouse}
        label="Stock físico"
        value={summary.physicalStock}
        tone="gray"
      />
      <SummaryCard
        icon={Lock}
        label="Stock reservado"
        value={summary.reservedStock}
        tone="amber"
      />
      <SummaryCard
        icon={Ban}
        label="No disponible"
        value={summary.unavailableStock}
        tone="red"
      />
      <SummaryCard
        icon={CheckCircle2}
        label="Stock disponible"
        value={summary.availableStock}
        tone="green"
      />
    </div>
  );
}
