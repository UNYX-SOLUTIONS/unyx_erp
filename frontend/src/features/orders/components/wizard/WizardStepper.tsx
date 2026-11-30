// frontend/src/features/orders/components/wizard/WizardStepper.tsx

'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export const NEW_ORDER_STEPS = [
  { id: 1, label: 'Lead' },
  { id: 2, label: 'Contactos' },
  { id: 3, label: 'Productos' },
] as const;

export type NewOrderStepId = (typeof NEW_ORDER_STEPS)[number]['id'];

interface Props {
  currentStep: NewOrderStepId;
  maxReachedStep: NewOrderStepId;
  onStepClick?: (step: NewOrderStepId) => void;
}

export function WizardStepper({ currentStep, maxReachedStep, onStepClick }: Props) {
  return (
    <nav
      aria-label="Progreso del pedido"
      className="rounded-lg border border-gray-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900 sm:p-5"
    >
      <ol className="flex items-center justify-between">
        {NEW_ORDER_STEPS.map((step, index) => {
          const isCompleted = step.id < currentStep;
          const isActive = step.id === currentStep;
          const isClickable = Boolean(onStepClick) && step.id < currentStep;
          const isLast = index === NEW_ORDER_STEPS.length - 1;

          return (
            <li key={step.id} className={cn('flex items-center', !isLast && 'flex-1')}>
              <button
                type="button"
                onClick={() => isClickable && onStepClick?.(step.id)}
                disabled={!isClickable}
                aria-current={isActive ? 'step' : undefined}
                className={cn(
                  'group flex items-center gap-2 rounded-md px-1 py-1 text-left transition-colors sm:px-2',
                  isClickable ? 'cursor-pointer' : 'cursor-default'
                )}
              >
                <span
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold transition-all',
                    (isCompleted || isActive) &&
                      'border-blue-600 bg-blue-600 text-white shadow-sm shadow-blue-600/20',
                    isActive && 'ring-4 ring-blue-500/15',
                    !isCompleted &&
                      !isActive &&
                      'border-gray-300 bg-white text-gray-400 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-500'
                  )}
                >
                  {isCompleted ? <Check className="h-4 w-4" /> : step.id}
                </span>
                <span
                  className={cn(
                    'hidden whitespace-nowrap text-sm font-medium transition-colors sm:inline',
                    isActive || isCompleted
                      ? 'text-gray-900 dark:text-slate-100'
                      : 'text-gray-400 dark:text-slate-500'
                  )}
                >
                  {step.label}
                </span>
              </button>

              {!isLast && (
                <div
                  aria-hidden="true"
                  className={cn(
                    'mx-2 h-0.5 flex-1 rounded-full transition-colors sm:mx-4',
                    step.id < maxReachedStep
                      ? 'bg-blue-600'
                      : 'bg-gray-200 dark:bg-slate-700'
                  )}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
