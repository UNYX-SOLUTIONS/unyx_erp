// frontend/src/features/warehouse/transfers/components/TransferStatusBadge.tsx

'use client';

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Package,
  PackageCheck,
  Truck,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { TransferStatus } from '../types/transfer.types';

export const TRANSFER_STATUS_META: Record<
  TransferStatus,
  { label: string; className: string; icon: LucideIcon }
> = {
  PENDING: {
    label: 'Pendiente',
    className:
      'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
    icon: Clock,
  },
  PREPARING: {
    label: 'En preparación',
    className:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300',
    icon: Package,
  },
  IN_TRANSIT: {
    label: 'En tránsito',
    className:
      'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300',
    icon: Truck,
  },
  PENDING_RECEIPT: {
    label: 'Pendiente de recepción',
    className:
      'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300',
    icon: PackageCheck,
  },
  COMPLETED: {
    label: 'Completada',
    className:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
    icon: CheckCircle2,
  },
  WITH_DIFFERENCES: {
    label: 'Con diferencias',
    className:
      'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
    icon: AlertTriangle,
  },
};

export function TransferStatusBadge({
  status,
  className,
}: {
  status: TransferStatus;
  className?: string;
}) {
  const meta = TRANSFER_STATUS_META[status];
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
