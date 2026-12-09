// frontend/src/features/orders/components/detail/OrderPaymentsCard.tsx

'use client';

import { useState } from 'react';
import { ChevronDown, ChevronRight, FileText, Plus, ReceiptText } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { OrderDetailDto } from '../../types/order-api.types';
import type { OrderPayment, OrderPaymentStatus } from '../../types/order-payments.types';
import {
  formatPaymentDate,
  getApprovedPaymentsTotal,
  getPaymentsTotal,
  getPendingPaymentsTotal,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../../utils/order-payments';
import { formatOrderMoney } from '../../utils/format';

interface Props {
  order: OrderDetailDto;
  payments: OrderPayment[];
  variant: 'registered' | 'validation' | 'preparation';
  onRegister: () => void;
  onEdit: (payment: OrderPayment) => void;
}

const STATUS_CLASSES: Record<OrderPaymentStatus, string> = {
  REGISTERED:
    'border-gray-200 bg-gray-50 text-gray-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300',
  PENDING_VALIDATION:
    'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
  VALIDATED:
    'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
  REJECTED:
    'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300',
};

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
          muted ? 'text-gray-500 dark:text-slate-400' : 'text-gray-900 dark:text-slate-100'
        )}
      >
        {value}
      </p>
    </div>
  );
}

export function OrderPaymentsCard({
  order,
  payments,
  variant,
  onRegister,
  onEdit,
}: Props) {
  const [expanded, setExpanded] = useState(true);
  const registeredTotal = getPaymentsTotal(payments);
  const approvedTotal = getApprovedPaymentsTotal(payments);
  const pendingTotal = getPendingPaymentsTotal(payments);
  const isValidation = variant === 'validation';
  const isPreparation = variant === 'preparation';
  const usesApprovedTotal = isValidation || isPreparation;
  const appliedTotal = usesApprovedTotal ? approvedTotal : registeredTotal;
  const balance = Math.max(0, Math.round((order.total - appliedTotal) * 100) / 100);
  const approvedWidth = order.total > 0 ? (approvedTotal / order.total) * 100 : 0;
  const pendingWidth = order.total > 0 ? (pendingTotal / order.total) * 100 : 0;
  const pendingCount = payments.filter(
    (payment) => payment.status === 'PENDING_VALIDATION'
  ).length;
  const approvedCount = payments.filter(
    (payment) => payment.status === 'VALIDATED'
  ).length;
  const rejectedCount = payments.filter(
    (payment) => payment.status === 'REJECTED'
  ).length;

  const summary = isPreparation
    ? `${approvedCount} abonos aprobados · Saldo ${formatOrderMoney(balance)}`
    : isValidation
      ? payments.length === 0
        ? 'Sin abonos por validar'
        : pendingCount === payments.length
          ? `${payments.length} ${payments.length === 1 ? 'abono registrado' : 'abonos registrados'}`
          : `${approvedCount} aprobados${
              rejectedCount > 0 ? ` · ${rejectedCount} rechazados` : ''
            }${pendingCount > 0 ? ` · ${pendingCount} pendientes` : ''} · ${formatOrderMoney(
              approvedTotal
            )}`
      : payments.length === 0
        ? 'Sin comprobantes registrados'
        : `${payments.length} ${payments.length === 1 ? 'abono registrado' : 'abonos registrados'}`;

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
            {isPreparation
              ? 'Abonos y saldo del pedido'
              : isValidation
                ? 'Validación de abonos'
                : 'Registro de abonos'}
          </span>
          <span className="truncate text-xs text-gray-500 dark:text-slate-400">{summary}</span>
        </button>
        <button
          type="button"
          onClick={() => setExpanded((current) => !current)}
          aria-label={expanded ? 'Colapsar abonos' : 'Expandir abonos'}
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
            <PaymentStat
              label={usesApprovedTotal ? 'Abonos aprobados' : 'Abonos registrados'}
              value={formatOrderMoney(appliedTotal)}
              muted={appliedTotal === 0}
            />
            <PaymentStat
              label={usesApprovedTotal ? 'Saldo pendiente' : 'Saldo estimado'}
              value={formatOrderMoney(balance)}
            />
          </div>

          <div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
            {usesApprovedTotal ? (
              <div className="flex h-full w-full">
                <span className="bg-emerald-500" style={{ width: `${approvedWidth}%` }} />
                <span className="bg-amber-400" style={{ width: `${pendingWidth}%` }} />
              </div>
            ) : (
              <div
                className="h-full rounded-full bg-blue-600"
                style={{ width: `${order.total > 0 ? Math.min(100, (registeredTotal / order.total) * 100) : 0}%` }}
              />
            )}
          </div>

          {usesApprovedTotal && pendingTotal > 0 && (
            <p className="text-[10px] text-amber-700 dark:text-amber-300">
              {formatOrderMoney(pendingTotal)} pendientes de validación.
            </p>
          )}

          <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
            <div className="flex items-center justify-between border-b border-gray-100 px-3 py-2 dark:border-slate-800">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                Registro de abonos
              </p>
              <button
                type="button"
                onClick={onRegister}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
              >
                <Plus className="h-3 w-3" />
                Registrar abono
              </button>
            </div>

            {payments.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-6 py-8 text-center">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-gray-400 dark:bg-slate-800 dark:text-slate-500">
                  <FileText className="h-4 w-4" />
                </span>
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Aún no se han registrado abonos
                </p>
                <button
                  type="button"
                  onClick={onRegister}
                  className="text-[11px] font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                >
                  Registrar primer abono
                </button>
              </div>
            ) : (
              <ul>
                {payments.map((payment) => (
                  <li key={payment.id}>
                    <button
                      type="button"
                      onClick={() => onEdit(payment)}
                      className="flex w-full items-center gap-3 border-b border-gray-100 px-3 py-2.5 text-left transition-colors last:border-b-0 hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded border border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800">
                        {payment.previewDataUrl ? (
                          <span
                            className="h-full w-full bg-cover bg-center"
                            style={{ backgroundImage: `url("${payment.previewDataUrl}")` }}
                          />
                        ) : (
                          <FileText className="h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />
                        )}
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                            Abono #{String(payment.number).padStart(3, '0')}
                          </span>
                          <span
                            className={cn(
                              'rounded-full border px-1.5 py-0.5 text-[9px] font-medium',
                              STATUS_CLASSES[payment.status]
                            )}
                          >
                            {PAYMENT_STATUS_LABELS[payment.status]}
                          </span>
                        </span>
                        <span className="mt-0.5 block truncate text-[10px] text-gray-500 dark:text-slate-400">
                          {payment.method
                            ? PAYMENT_METHOD_LABELS[payment.method]
                            : 'Método pendiente'}{' '}
                          · {formatPaymentDate(payment.date)}
                        </span>
                        {payment.fileName && (
                          <span className="block truncate text-[10px] text-gray-400 dark:text-slate-500">
                            {payment.fileName}
                          </span>
                        )}
                        {payment.status === 'REJECTED' && payment.rejectionReason && (
                          <span className="mt-0.5 block text-[10px] text-red-600 dark:text-red-400">
                            Motivo: {payment.rejectionReason} · Requiere corrección
                          </span>
                        )}
                      </span>

                      <span className="shrink-0 text-xs font-semibold text-gray-900 dark:text-slate-100">
                        {formatOrderMoney(payment.amount)}
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-gray-300 dark:text-slate-600" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <p className="text-[10px] text-gray-400 dark:text-slate-500">
            {isPreparation
              ? 'Los abonos pendientes de validación se revisarán por Gerencia.'
              : isValidation
                ? 'Los abonos deben ser validados por Gerencia para aprobar el pago del pedido.'
                : 'Los abonos serán validados por Gerencia al solicitar la aprobación de la preparación.'}
          </p>
        </div>
      )}
    </section>
  );
}
