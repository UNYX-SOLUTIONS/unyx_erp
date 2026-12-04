// frontend/src/features/orders/components/OrderStatusTabs.tsx

'use client';

import { Archive } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ORDER_TABS, type OrderTabFilter } from '../types/order.types';

interface Props {
  active: OrderTabFilter;
  onChange: (tab: OrderTabFilter) => void;
}

export function OrderStatusTabs({ active, onChange }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {ORDER_TABS.map((tab) => {
        const isActive = active === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => onChange(tab.id)}
            className={cn(
              'inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors',
              isActive
                ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
                : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/60'
            )}
          >
            {tab.icon === 'archive' && <Archive className="h-3.5 w-3.5" />}
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
