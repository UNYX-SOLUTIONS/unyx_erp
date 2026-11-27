// frontend/src/features/orders/components/detail/OrderProgressPanel.tsx

'use client';

import { useState } from 'react';
import { ArrowRight, Check, Clock3 } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type {
  OrderActivityEvent,
  OrderActivityTone,
  OrderProgressStep,
} from '../../types/order.types';

interface Props {
  steps: OrderProgressStep[];
  activity: OrderActivityEvent[];
}

const ACTIVITY_DOT_CLASSES: Record<OrderActivityTone, string> = {
  blue: 'bg-blue-500',
  green: 'bg-green-500',
  gray: 'bg-gray-400 dark:bg-slate-500',
  amber: 'bg-amber-500',
  red: 'bg-red-500',
};

export function OrderProgressPanel({ steps, activity }: Props) {
  const [showHistory, setShowHistory] = useState(false);

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-gray-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
        <div className="overflow-x-auto pb-1">
          <ol className="flex min-w-[640px] items-start">
            {steps.map((step, index) => {
              const isLast = index === steps.length - 1;

              return (
                <li
                  key={step.id}
                  className="relative flex flex-1 flex-col items-center px-1 text-center"
                >
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute left-1/2 top-3 h-[2px] w-full',
                        step.state === 'done'
                          ? 'bg-blue-600'
                          : 'bg-gray-200 dark:bg-slate-700'
                      )}
                    />
                  )}
                  <span
                    className={cn(
                      'relative z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 text-[10px] font-semibold',
                      step.state === 'done' &&
                        'border-blue-600 bg-blue-600 text-white dark:border-blue-500 dark:bg-blue-500',
                      step.state === 'active' &&
                        'border-blue-600 bg-white text-blue-600 dark:border-blue-400 dark:bg-slate-900 dark:text-blue-400',
                      step.state === 'pending' &&
                        'border-gray-300 bg-white text-gray-400 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-500'
                    )}
                  >
                    {step.state === 'done' ? (
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    ) : step.state === 'active' ? (
                      <span className="h-2 w-2 rounded-full bg-blue-600 dark:bg-blue-400" />
                    ) : (
                      index + 1
                    )}
                  </span>
                  <span
                    className={cn(
                      'mt-2 text-[11px] font-semibold',
                      step.state === 'pending'
                        ? 'text-gray-500 dark:text-slate-400'
                        : step.state === 'active'
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-gray-900 dark:text-slate-100'
                    )}
                  >
                    {step.label}
                  </span>
                  <span
                    className={cn(
                      'text-[10px]',
                      step.state === 'active'
                        ? 'text-blue-600/80 dark:text-blue-300'
                        : 'text-gray-400 dark:text-slate-500'
                    )}
                  >
                    {step.caption}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-gray-200 bg-white px-4 py-2.5 dark:border-slate-700 dark:bg-slate-900">
        <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
          <Clock3 className="h-3.5 w-3.5" />
          Actividad reciente:
        </span>

        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-gray-600 dark:text-slate-400">
          {activity.length === 0 && (
            <span className="text-gray-400 dark:text-slate-500">Sin actividad registrada.</span>
          )}
          {activity.slice(0, 4).map((event) => (
            <span key={event.id} className="inline-flex min-w-0 items-center gap-1.5">
              <span
                className={cn(
                  'h-1.5 w-1.5 shrink-0 rounded-full',
                  ACTIVITY_DOT_CLASSES[event.tone]
                )}
              />
              <span className="truncate">
                <span className="font-medium text-gray-700 dark:text-slate-300">
                  {event.time}
                </span>{' '}
                · {event.description}
                {event.actor && (
                  <span className="text-gray-400 dark:text-slate-500"> — {event.actor}</span>
                )}
              </span>
            </span>
          ))}
        </div>

        {activity.length > 4 && (
          <button
            type="button"
            onClick={() => setShowHistory(true)}
            className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
          >
            Ver actividad completa
            <ArrowRight className="h-3 w-3" />
          </button>
        )}
      </div>

      <Dialog open={showHistory} onOpenChange={setShowHistory}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Actividad del pedido</DialogTitle>
            <DialogDescription>
              Cambios de estado y comentarios registrados.
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-80 space-y-3 overflow-auto">
            {activity.map((event) => (
              <li key={event.id} className="flex gap-2.5">
                <span
                  className={cn(
                    'mt-1 h-1.5 w-1.5 shrink-0 rounded-full',
                    ACTIVITY_DOT_CLASSES[event.tone]
                  )}
                />
                <div className="min-w-0">
                  <p className="text-xs text-gray-700 dark:text-slate-300">
                    <span className="font-medium">{event.time}</span> · {event.description}
                  </p>
                  {event.actor && (
                    <p className="text-[11px] text-gray-400 dark:text-slate-500">
                      {event.actor}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}
