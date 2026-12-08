// frontend/src/features/orders/components/detail/OrderProgressPanel.tsx

'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { OrderProgressStep } from '../../types/order.types';

interface Props {
  steps: OrderProgressStep[];
}

export function OrderProgressPanel({ steps }: Props) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
      <div className="overflow-x-auto pb-1">
        <ol className="flex min-w-[760px] items-start">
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
                      'border-blue-600 bg-white text-blue-600 ring-4 ring-blue-100 dark:border-blue-400 dark:bg-slate-900 dark:text-blue-400 dark:ring-blue-500/20',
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
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
