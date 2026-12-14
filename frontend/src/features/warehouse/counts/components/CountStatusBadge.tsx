// frontend/src/features/warehouse/counts/components/CountStatusBadge.tsx

'use client';

import {
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { CountStatus } from '../types/inventory-count.types';

export const COUNT_STATUS_META: Record<
  CountStatus,
  { label: string; className: string; icon: LucideIcon }
> = {
  PENDING: {
    label: 'Pendiente',
    className:
      'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
    icon: Clock,
  },
  IN_PROGRESS: {
    label: 'En conteo',
    className:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300',
    icon: ClipboardList,
  },
  REVIEW: {
    label: 'En revisión',
    className:
      'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300',
    icon: ClipboardCheck,
  },
  COMPLETED: {
    label: 'Completado',
    className:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
    icon: CheckCircle2,
  },
};

export function CountStatusBadge({
  status,
  className,
}: {
  status: CountStatus;
  className?: string;
}) {
  const meta = COUNT_STATUS_META[status];
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium',
        meta.className,
        className
      )}
    >
      <Icon className="h-3 w-3" />
      {meta.label}
    </span>
  );
}
