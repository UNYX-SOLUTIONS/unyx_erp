// frontend/src/features/orders/components/detail/OrderPreparationCard.tsx

'use client';

import { useState } from 'react';
import { ChevronDown, ChevronRight, ClipboardList } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { OrderDetailDto } from '../../types/order-api.types';
import type { PreparationAuthorization } from '../../types/order-payments.types';
import { formatPaymentDate } from '../../utils/order-payments';
import { formatOrderMoney } from '../../utils/format';

interface Props {
  order: OrderDetailDto;
  authorizations: PreparationAuthorization[];
}

function PreparationStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: 'blue' | 'gray';
}) {
  return (
    <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
      <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
        {label}
      </p>
      <p
        className={cn(
          'mt-0.5 text-base font-semibold',
          tone === 'blue'
            ? 'text-blue-700 dark:text-blue-300'
            : 'text-gray-500 dark:text-slate-400'
        )}
      >
        {value}
      </p>
    </div>
  );
}

export function OrderPreparationCard({ order, authorizations }: Props) {
  const [expanded, setExpanded] = useState(true);
  const totalReserved = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const authorizedUnits = authorizations.reduce(
    (sum, authorization) => sum + authorization.authorizedUnits,
    0
  );
  const remaining = Math.max(0, totalReserved - authorizedUnits);
  const progress = totalReserved > 0 ? (authorizedUnits / totalReserved) * 100 : 0;
  const orderSuffix = order.number.slice(-3);

  return (
    <section className="overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-gray-100 text-gray-500 dark:bg-slate-800 dark:text-slate-400">
          <ClipboardList className="h-4 w-4" />
        </span>
        <button
          type="button"
          onClick={() => setExpanded((current) => !current)}
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <span className="text-sm font-semibold text-gray-900 dark:text-slate-100">
            Preparación del pedido
          </span>
          <span className="truncate text-xs text-gray-500 dark:text-slate-400">
            {authorizedUnits} de {totalReserved} uds. autorizadas ·{' '}
            {authorizations.length}{' '}
            {authorizations.length === 1 ? 'orden de preparación' : 'órdenes de preparación'}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setExpanded((current) => !current)}
          aria-label={expanded ? 'Colapsar preparación' : 'Expandir preparación'}
          aria-expanded={expanded}
          className="rounded p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
        >
          <ChevronDown
            className={cn('h-4 w-4 transition-transform', expanded && 'rotate-180')}
          />
        </button>
      </div>

      {expanded && (
        <div className="space-y-3 border-t border-gray-100 p-4 dark:border-slate-800">
          <div className="grid gap-2 sm:grid-cols-4">
            <PreparationStat label="Autorizadas" value={authorizedUnits} tone="blue" />
            <PreparationStat label="Preparadas" value={0} />
            <PreparationStat label="Despachadas" value={0} />
            <PreparationStat label="Entregadas" value={0} />
          </div>

          <div>
            <div className="flex items-center justify-between text-[10px] text-gray-500 dark:text-slate-400">
              <span>
                {authorizedUnits} de {totalReserved} unidades autorizadas
              </span>
              <span className="font-medium text-blue-600 dark:text-blue-400">
                {Math.round(progress)}%
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-blue-600"
                style={{ width: `${Math.min(100, progress)}%` }}
              />
            </div>
            {remaining > 0 && (
              <p className="mt-1 text-[10px] text-amber-700 dark:text-amber-300">
                {remaining} unidades permanecen reservadas, pendientes de autorización.
              </p>
            )}
          </div>

          {authorizations.length === 0 ? (
            <p className="rounded-md border border-dashed border-gray-200 px-3 py-4 text-center text-xs text-gray-500 dark:border-slate-700 dark:text-slate-400">
              Aún no hay órdenes de preparación autorizadas.
            </p>
          ) : (
            <div className="space-y-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                Órdenes de preparación
              </p>
              {authorizations.map((authorization) => (
                <button
                  key={authorization.id}
                  type="button"
                  className="flex w-full items-start gap-3 rounded-md border border-gray-200 px-3 py-2.5 text-left transition-colors hover:bg-gray-50 dark:border-slate-700 dark:hover:bg-slate-800/60"
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300">
                    <ClipboardList className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                        #OP-{orderSuffix}-{String(authorization.number).padStart(2, '0')}
                      </span>
                      <span className="rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[9px] font-medium text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                        Pendiente de preparación
                      </span>
                    </span>
                    <span className="mt-0.5 block text-[10px] text-gray-500 dark:text-slate-400">
                      Fecha prevista de entrega:{' '}
                      {authorization.toBeArranged
                        ? 'Por coordinar'
                        : formatPaymentDate(authorization.deliveryDate)}
                    </span>
                    <span className="block text-[10px] text-gray-500 dark:text-slate-400">
                      Cantidad: {authorization.authorizedUnits} unidades · Valor:{' '}
                      {formatOrderMoney(authorization.authorizedValue)} · Autorizada:{' '}
                      {formatPaymentDate(authorization.authorizedAt.slice(0, 10))}
                    </span>
                    <span className="block text-[10px] text-gray-400 dark:text-slate-500">
                      Progreso: 0 de {authorization.authorizedUnits} uds. preparadas (0%)
                    </span>
                    <span className="block text-[10px] text-gray-400 dark:text-slate-500">
                      Distribución por bodega: por asignar
                    </span>
                  </span>
                  <ChevronRight className="mt-1 h-3.5 w-3.5 shrink-0 text-gray-300 dark:text-slate-600" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
