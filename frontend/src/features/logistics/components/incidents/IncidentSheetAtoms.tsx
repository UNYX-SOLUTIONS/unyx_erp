'use client';

import type { ReactNode } from 'react';
import { Info, Package } from 'lucide-react';
import { cn } from '@/lib/utils';

export function IncidentSectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
      {children}
    </p>
  );
}

export function IncidentInfoNote({
  children,
  tone = 'neutral',
  icon,
}: {
  children: ReactNode;
  tone?: 'neutral' | 'warning' | 'danger' | 'success' | 'info';
  icon?: ReactNode;
}) {
  const toneClass =
    tone === 'warning'
      ? 'border-amber-200 bg-amber-50/70 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200'
      : tone === 'danger'
        ? 'border-red-200 bg-red-50/60 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300'
        : tone === 'success'
          ? 'border-emerald-200 bg-emerald-50/60 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
          : tone === 'info'
            ? 'border-blue-200 bg-blue-50/60 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300'
            : 'border-gray-200 bg-gray-50/70 text-gray-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300';
  return (
    <div
      className={cn(
        'flex items-start gap-2.5 rounded-md border px-3.5 py-2.5 text-sm leading-relaxed',
        toneClass
      )}
    >
      {icon ?? <Info className="mt-0.5 h-3 w-3 shrink-0" />}
      <span>{children}</span>
    </div>
  );
}

export function IncidentSummaryGrid({
  items,
}: {
  items: Array<{ label: string; value: string }>;
}) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-lg border border-gray-200 bg-gray-50/60 p-3 dark:border-slate-700 dark:bg-slate-800/40">
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <p className="text-xs text-gray-400 dark:text-slate-500">
            {item.label}
          </p>
          <p className="mt-0.5 break-words text-sm font-semibold text-gray-800 dark:text-slate-200">
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
}

const MINI_STAT_TONES: Record<string, string> = {
  default:
    'border-gray-200 text-gray-900 dark:border-slate-700 dark:text-slate-100',
  danger:
    'border-red-200 bg-red-50/60 text-red-600 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300',
  success:
    'border-emerald-200 bg-emerald-50/60 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
  warning:
    'border-amber-200 bg-amber-50/60 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
  blue: 'border-blue-200 bg-blue-50/60 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300',
};

export function IncidentMiniStat({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: string;
  tone?: 'default' | 'danger' | 'success' | 'warning' | 'blue';
}) {
  return (
    <div
      className={cn(
        'rounded-md border px-2.5 py-2',
        MINI_STAT_TONES[tone]
      )}
    >
      <p className="text-xs leading-tight opacity-80">{label}</p>
      <p className="mt-1 text-sm font-semibold leading-tight">{value}</p>
    </div>
  );
}

export function IncidentProductAvatar() {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-gray-200 bg-gray-50 text-gray-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
      <Package className="h-4 w-4" />
    </span>
  );
}

export function IncidentQuantityInput({
  value,
  max,
  onChange,
  ariaLabel,
}: {
  value: number;
  max: number;
  onChange: (value: number) => void;
  ariaLabel: string;
}) {
  return (
    <input
      type="number"
      min={0}
      max={max}
      value={value}
      aria-label={ariaLabel}
      onChange={(event) =>
        onChange(
          Math.max(
            0,
            Math.min(max, Math.trunc(Number(event.target.value) || 0))
          )
        )
      }
      className="h-9 w-20 shrink-0 rounded-md border border-gray-200 bg-white px-2 text-center text-sm text-gray-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
    />
  );
}
