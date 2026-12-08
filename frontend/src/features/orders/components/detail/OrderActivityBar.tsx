// frontend/src/features/orders/components/detail/OrderActivityBar.tsx

'use client';

import { useState } from 'react';
import { ArrowRight, Clock3 } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { OrderActivityEvent, OrderActivityTone } from '../../types/order.types';

interface Props {
  activity: OrderActivityEvent[];
}

const ACTIVITY_DOT_CLASSES: Record<OrderActivityTone, string> = {
  blue: 'bg-blue-500',
  green: 'bg-green-500',
  gray: 'bg-gray-400 dark:bg-slate-500',
  amber: 'bg-amber-500',
  red: 'bg-red-500',
};

export function OrderActivityBar({ activity }: Props) {
  const [showHistory, setShowHistory] = useState(false);
  const latest = activity[0];

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-gray-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
        <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
          <Clock3 className="h-3.5 w-3.5" />
          Actividad
        </span>

        <div className="min-w-0 flex-1 text-[11px] text-gray-600 dark:text-slate-400">
          {latest ? (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <span
                className={cn(
                  'h-1.5 w-1.5 shrink-0 rounded-full',
                  ACTIVITY_DOT_CLASSES[latest.tone]
                )}
              />
              <span className="truncate">
                <span className="font-medium text-gray-700 dark:text-slate-300">
                  {latest.time}
                </span>{' '}
                · {latest.description}
                {latest.actor && (
                  <span className="text-gray-400 dark:text-slate-500"> — {latest.actor}</span>
                )}
              </span>
            </span>
          ) : (
            <span className="text-gray-400 dark:text-slate-500">Sin actividad registrada.</span>
          )}
        </div>

        {activity.length > 0 && (
          <button
            type="button"
            onClick={() => setShowHistory(true)}
            className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
          >
            Ver historial completo
            <ArrowRight className="h-3 w-3" />
          </button>
        )}
      </div>

      <Dialog open={showHistory} onOpenChange={setShowHistory}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Historial del pedido</DialogTitle>
            <DialogDescription>Cambios de estado y comentarios registrados.</DialogDescription>
          </DialogHeader>
          <ul className="max-h-80 space-y-3 overflow-auto">
            {activity.map((event) => (
              <li key={event.id} className="flex gap-2 text-xs">
                <span
                  className={cn(
                    'mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full',
                    ACTIVITY_DOT_CLASSES[event.tone]
                  )}
                />
                <div>
                  <p className="text-gray-700 dark:text-slate-300">{event.description}</p>
                  <p className="mt-0.5 text-[10px] text-gray-400 dark:text-slate-500">
                    {event.time}
                    {event.actor ? ` · ${event.actor}` : ''}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
