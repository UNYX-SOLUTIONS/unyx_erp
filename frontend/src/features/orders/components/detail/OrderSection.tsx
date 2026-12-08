// frontend/src/features/orders/components/detail/OrderSection.tsx

'use client';

import type { ReactNode } from 'react';
import { CheckCircle2, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { NegotiationSectionStatus } from '../../types/order-negotiation.types';

interface Props {
  icon: ReactNode;
  title: string;
  summary?: string;
  status: NegotiationSectionStatus;
  expanded: boolean;
  onToggle: () => void;
  children: ReactNode;
}

const STATUS_META: Record<
  NegotiationSectionStatus,
  { label: string; className: string }
> = {
  completed: {
    label: 'Completado',
    className:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
  },
  active: {
    label: 'Activo',
    className:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300',
  },
  pending: {
    label: 'Pendiente',
    className:
      'border-gray-200 bg-gray-50 text-gray-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400',
  },
};

export function OrderSection({
  icon,
  title,
  summary,
  status,
  expanded,
  onToggle,
  children,
}: Props) {
  const statusMeta = STATUS_META[status];

  return (
    <section className="overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-gray-100 text-gray-500 dark:bg-slate-800 dark:text-slate-400">
          {icon}
        </span>

        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <span className="shrink-0 text-sm font-semibold text-gray-900 dark:text-slate-100">
            {title}
          </span>
          {summary && (
            <span className="truncate text-xs text-gray-500 dark:text-slate-400">{summary}</span>
          )}
        </button>

        <span
          className={cn(
            'hidden shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium sm:inline-flex',
            statusMeta.className
          )}
        >
          {status === 'completed' && <CheckCircle2 className="h-3 w-3" />}
          {statusMeta.label}
        </span>

        <button
          type="button"
          onClick={onToggle}
          aria-label={expanded ? `Colapsar ${title}` : `Expandir ${title}`}
          aria-expanded={expanded}
          className="rounded p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
        >
          <ChevronDown
            className={cn('h-4 w-4 transition-transform', expanded && 'rotate-180')}
          />
        </button>
      </div>

      {expanded && (
        <div className="border-t border-gray-100 px-4 py-4 dark:border-slate-800">{children}</div>
      )}
    </section>
  );
}
