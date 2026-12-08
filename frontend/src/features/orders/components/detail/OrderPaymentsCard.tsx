// frontend/src/features/orders/components/detail/OrderPaymentsCard.tsx

'use client';

import { useState } from 'react';
import { ChevronDown, Plus, ReceiptText } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import type { OrderDetailDto } from '../../types/order-api.types';
import { formatOrderMoney } from '../../utils/format';

interface Props {
  order: OrderDetailDto;
}

function PaymentStat({
  label,
  value,
  muted,
}: {
  label: string;
  value: string;
  muted?: boolean;
}) {
  return (
    <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
      <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
        {label}
      </p>
      <p
        className={cn(
          'mt-0.5 text-base font-semibold',
          muted ? 'text-gray-400 dark:text-slate-500' : 'text-gray-900 dark:text-slate-100'
        )}
      >
        {value}
      </p>
    </div>
  );
}

export function OrderPaymentsCard({ order }: Props) {
  const [expanded, setExpanded] = useState(true);

  const notifyPending = () => {
    toast('Registro de abonos', {
      description: 'Se conectará con el módulo de pagos en un siguiente bloque.',
    });
  };

  return (
    <section className="overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-gray-100 text-gray-500 dark:bg-slate-800 dark:text-slate-400">
          <ReceiptText className="h-4 w-4" />
        </span>
        <button
          type="button"
          onClick={() => setExpanded((current) => !current)}
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <span className="text-sm font-semibold text-gray-900 dark:text-slate-100">
            Registro de abonos
          </span>
          <span className="truncate text-xs text-gray-500 dark:text-slate-400">
            Sin comprobantes registrados
          </span>
        </button>
        <button
          type="button"
          onClick={() => setExpanded((current) => !current)}
          aria-label={expanded ? 'Colapsar registro de abonos' : 'Expandir registro de abonos'}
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
          <div className="grid gap-2 sm:grid-cols-3">
            <PaymentStat label="Total del pedido" value={formatOrderMoney(order.total)} />
            <PaymentStat label="Abonos registrados" value={formatOrderMoney(0)} muted />
            <PaymentStat label="Saldo estimado" value={formatOrderMoney(order.total)} />
          </div>

          <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
            <div className="flex items-center justify-between border-b border-gray-100 px-3 py-2 dark:border-slate-800">
              <p className="text-xs font-semibold text-gray-800 dark:text-slate-200">
                Registro de abonos
              </p>
              <button
                type="button"
                onClick={notifyPending}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
              >
                <Plus className="h-3 w-3" />
                Registrar abono
              </button>
            </div>
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-8 text-center">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-gray-400 dark:bg-slate-800 dark:text-slate-500">
                <ReceiptText className="h-4 w-4" />
              </span>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Aún no se han registrado abonos
              </p>
              <button
                type="button"
                onClick={notifyPending}
                className="text-[11px] font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
              >
                Registrar primer abono
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
