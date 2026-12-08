// frontend/src/features/orders/components/detail/sections/OrderEconomicSection.tsx

'use client';

import { Wallet } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type {
  NegotiationSectionStatus,
  OrderNegotiationValues,
} from '../../../types/order-negotiation.types';
import {
  ADVANCE_TYPE_LABELS,
  getAdvanceBreakdown,
  PAYMENT_METHOD_LABELS,
  PAYMENT_MODALITY_LABELS,
} from '../../../utils/order-negotiation';
import { formatOrderMoney } from '../../../utils/format';
import { FieldGrid, FieldLabel, fieldSelectClass } from '../OrderFormField';
import { OrderSection } from '../OrderSection';

interface Props {
  form: UseFormReturn<OrderNegotiationValues>;
  orderTotal: number;
  status: NegotiationSectionStatus;
  disabled: boolean;
  expanded: boolean;
  onToggle: () => void;
}

export function OrderEconomicSection({
  form,
  orderTotal,
  status,
  disabled,
  expanded,
  onToggle,
}: Props) {
  const economic = form.watch('economic');
  const { advanceAmount, balanceAmount } = getAdvanceBreakdown(orderTotal, economic);

  const summary =
    economic.paymentModality && economic.paymentMethod
      ? `${PAYMENT_MODALITY_LABELS[economic.paymentModality]} · ${PAYMENT_METHOD_LABELS[economic.paymentMethod]}`
      : 'Forma de pago pendiente';

  return (
    <OrderSection
      icon={<Wallet className="h-4 w-4" />}
      title="Condiciones económicas"
      summary={summary}
      status={status}
      expanded={expanded}
      onToggle={onToggle}
    >
      <div className="space-y-3">
        <FieldGrid>
          <div className="space-y-1">
            <FieldLabel htmlFor="economic-modality" required>
              Modalidad de pago acordada
            </FieldLabel>
            <select
              id="economic-modality"
              className={cn(fieldSelectClass, 'bg-white')}
              disabled={disabled}
              {...form.register('economic.paymentModality')}
            >
              <option value="">Seleccionar modalidad</option>
              {Object.entries(PAYMENT_MODALITY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <FieldLabel htmlFor="economic-method" required>
              Método de pago
            </FieldLabel>
            <select
              id="economic-method"
              className={cn(fieldSelectClass, 'bg-white')}
              disabled={disabled}
              {...form.register('economic.paymentMethod')}
            >
              <option value="">Seleccionar método</option>
              {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <FieldLabel htmlFor="economic-advance-type" required>
              Tipo de anticipo
            </FieldLabel>
            <select
              id="economic-advance-type"
              className={cn(fieldSelectClass, 'bg-white')}
              disabled={disabled}
              {...form.register('economic.advanceType')}
            >
              {Object.entries(ADVANCE_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <FieldLabel htmlFor="economic-advance-value" required>
              Anticipo acordado
            </FieldLabel>
            <div className="relative">
              <Input
                id="economic-advance-value"
                type="number"
                min={0}
                step={0.01}
                value={
                  Number.isFinite(economic.advanceValue) ? economic.advanceValue : ''
                }
                disabled={disabled}
                className="pr-8"
                {...form.register('economic.advanceValue', { valueAsNumber: true })}
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400">
                {economic.advanceType === 'PERCENTAGE' ? '%' : 'USD'}
              </span>
            </div>
          </div>

          <div className="space-y-1">
            <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
              Valor calculado del anticipo
            </p>
            <div className="flex h-9 items-center rounded-md border border-gray-200 bg-gray-50 px-2.5 text-sm font-medium text-gray-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
              {formatOrderMoney(advanceAmount)}
            </div>
          </div>

          <div className="space-y-1">
            <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
              Saldo contra entrega
            </p>
            <div className="flex h-9 items-center rounded-md border border-gray-200 bg-gray-50 px-2.5 text-sm font-medium text-gray-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
              {formatOrderMoney(balanceAmount)}
            </div>
          </div>

          <div className="space-y-1 sm:col-span-2">
            <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
              Descuento (sujeto a permisos)
            </p>
            <div className="flex h-9 items-center justify-between rounded-md border border-gray-200 bg-gray-50 px-2.5 text-sm dark:border-slate-700 dark:bg-slate-800/60">
              <span className="text-gray-500 dark:text-slate-400">0%</span>
              <span className="text-[10px] uppercase tracking-wide text-gray-400 dark:text-slate-500">
                Solo usuarios autorizados
              </span>
            </div>
          </div>

          <div className="space-y-1 sm:col-span-2">
            <FieldLabel htmlFor="economic-notes">Observaciones</FieldLabel>
            <Textarea
              id="economic-notes"
              value={economic.notes}
              disabled={disabled}
              placeholder="Notas comerciales internas"
              maxLength={1000}
              rows={2}
              {...form.register('economic.notes')}
            />
          </div>
        </FieldGrid>

        <p className="text-[10px] text-gray-400 dark:text-slate-500">
          Calculado sobre el total del pedido: {formatOrderMoney(orderTotal)}.
        </p>
      </div>
    </OrderSection>
  );
}
