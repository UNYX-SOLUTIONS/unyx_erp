// frontend/src/features/orders/components/detail/OrderOperationalSection.tsx

'use client';

import {
  ArrowLeftRight,
  ClipboardList,
  FileText,
  Info,
  LockKeyhole,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import { cn } from '@/lib/utils';
import { formatOrderMoney } from '../../utils/format';
import type {
  OrderLogisticsInfo,
  OrderPaymentInfo,
  OrderWarehouseReservation,
} from '../../types/order.types';

interface Props {
  payment: OrderPaymentInfo;
  logistics: OrderLogisticsInfo;
}

const WAREHOUSE_BADGE_CLASSES: Record<OrderWarehouseReservation['badgeTone'], string> = {
  neutral:
    'border-gray-200 bg-gray-100 text-gray-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300',
  amber:
    'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
};

function PaymentCard({ payment }: { payment: OrderPaymentInfo }) {
  return (
    <div className="flex h-full flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-gray-600 dark:text-slate-300">
            Pago
          </h3>
        </div>
        <StatusBadge
          variant="info"
          icon={LockKeyhole}
          className="dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300"
        >
          {payment.statusLabel}
        </StatusBadge>
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-gray-500 dark:text-slate-400">
        {payment.description}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-md border border-gray-100 bg-gray-50/60 p-2.5 dark:border-slate-800 dark:bg-slate-800/30">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-rose-50 text-rose-500 dark:bg-rose-500/10 dark:text-rose-300">
          <FileText className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-gray-900 dark:text-slate-100">
            {payment.receipt.fileName}
          </p>
          <p className="text-[10px] text-gray-500 dark:text-slate-400">
            {payment.receipt.bank} · {formatOrderMoney(payment.receipt.amount)}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            toast('Comprobante de pago', {
              description: 'La previsualización del comprobante se conectará al backend próximamente.',
            })
          }
          className="shrink-0 border-gray-200 text-gray-700 dark:border-slate-700 dark:text-slate-300"
        >
          Ver comprobante
        </Button>
      </div>

      <div className="mt-auto pt-4">
        <p className="text-[10px] font-medium uppercase tracking-wide text-gray-400 dark:text-slate-500">
          {payment.receipt.bank} · {formatOrderMoney(payment.receipt.amount)}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() =>
              toast('Aprobar pago', {
                description: 'La aprobación de pago se conectará al backend próximamente.',
              })
            }
            className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
          >
            <Wallet className="h-3.5 w-3.5" />
            Aprobar pago
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              toast('Rechazar / solicitar corrección', {
                description: 'La gestión de pagos se conectará al backend próximamente.',
              })
            }
            className="border-gray-200 text-gray-700 dark:border-slate-700 dark:text-slate-300"
          >
            Rechazar / solicitar corrección
          </Button>
        </div>
      </div>
    </div>
  );
}

function LogisticsCard({ logistics }: { logistics: OrderLogisticsInfo }) {
  return (
    <div className="flex h-full flex-col rounded-lg border border-gray-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300">
            <ClipboardList className="h-4 w-4" />
          </span>
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-gray-600 dark:text-slate-300">
            Preparación logística
          </h3>
        </div>
        <StatusBadge variant="neutral" dot className="dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {logistics.statusLabel}
        </StatusBadge>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {logistics.warehouses.map((warehouse) => (
          <div
            key={warehouse.id}
            className="rounded-md border border-gray-100 bg-gray-50/60 p-3 dark:border-slate-800 dark:bg-slate-800/30"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-[11px] font-medium text-gray-800 dark:text-slate-200">
                {warehouse.label}{' '}
                <span className="font-normal text-gray-400 dark:text-slate-500">
                  ({warehouse.id})
                </span>
              </span>
              <span
                className={cn(
                  'shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-medium',
                  WAREHOUSE_BADGE_CLASSES[warehouse.badgeTone]
                )}
              >
                {warehouse.badgeLabel}
              </span>
            </div>
            <p className="mt-2 text-[11px] text-gray-600 dark:text-slate-400">
              {warehouse.detail}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-2 rounded-md border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-500/30 dark:bg-amber-500/10">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
          <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
          Transferencia requerida: {logistics.transfer.from} → {logistics.transfer.to}
        </p>
        <p className="mt-1 pl-5 text-[11px] text-amber-800/80 dark:text-amber-200/80">
          {logistics.transfer.itemLabel}
        </p>
        <p className="pl-5 text-[10px] tracking-wide text-amber-700/80 dark:text-amber-300/70">
          {logistics.transfer.reference} · Estado: {logistics.transfer.status}
        </p>
      </div>

      <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-gray-500 dark:text-slate-400">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>{logistics.note}</span>
      </p>

      <Button
        disabled
        variant="outline"
        size="sm"
        className="mt-3 w-full gap-1.5 border-gray-200 text-gray-500 dark:border-slate-700 dark:text-slate-400"
      >
        <LockKeyhole className="h-3.5 w-3.5" />
        Se habilitará al aprobar el pago
      </Button>
    </div>
  );
}

export function OrderOperationalSection({ payment, logistics }: Props) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-600 dark:text-slate-300">
          Gestión operativa del pedido
        </h2>
        <p className="mt-0.5 text-[11px] text-gray-500 dark:text-slate-400">
          Subprocesos posteriores a la confirmación comercial
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <PaymentCard payment={payment} />
        <LogisticsCard logistics={logistics} />
      </div>
    </section>
  );
}
