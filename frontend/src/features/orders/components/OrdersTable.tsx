// frontend/src/features/orders/components/OrdersTable.tsx

'use client';

import { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Ban,
  Eye,
  ExternalLink,
  Link2,
  MoreHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { kommoLeadUrl } from '@/config/integrations';
import { useControlCenterStore } from '@/features/logistics/stores/control-center-store';
import type { Dispatch } from '@/features/logistics/types/logistics.types';
import { cn } from '@/lib/utils';
import { usePermission } from '@/hooks/usePermission';
import { useArchiveOrder } from '../hooks/useOrders';
import type { OrderSummaryDto } from '../types/order-api.types';
import type { OrderStatus } from '../types/order.types';
import { getOrderErrorMessage } from '../utils/errors';
import { formatOrderListDate, formatOrderMoney } from '../utils/format';
import { resolveOrderTracking } from '../utils/order-tracking';
import { OrderArchiveDialog } from './OrderArchiveDialog';
import { OrderCancelDialog } from './OrderCancelDialog';
import { OrderStatusBadge } from './OrderStatusBadge';
import { OrderWorkflowStatusBadge } from './detail/OrderWorkflowStatusBadge';

interface Props {
  orders: OrderSummaryDto[];
  isLoading?: boolean;
  onView: (order: OrderSummaryDto) => void;
  emptyMessage?: string;
}

const CANCELLABLE_STATUSES: OrderStatus[] = ['DRAFT', 'NEGOTIATION', 'RESERVED', 'PICKING'];

const AVATAR_TONES = [
  'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300',
  'bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300',
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '—';
  }
  return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase();
}

function getAvatarTone(name: string): string {
  const code = name.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return AVATAR_TONES[code % AVATAR_TONES.length] ?? AVATAR_TONES[0];
}

function ResponsibleCell({ name }: { name: string | null }) {
  if (!name) {
    return <span className="text-sm text-gray-400 dark:text-slate-500">—</span>;
  }

  return (
    <div className="flex items-center gap-2">
      <span
        className={cn(
          'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold',
          getAvatarTone(name)
        )}
      >
        {getInitials(name)}
      </span>
      <span className="truncate text-sm text-gray-700 dark:text-slate-300">{name}</span>
    </div>
  );
}

function OrderListStatus({
  order,
  dispatches,
}: {
  order: OrderSummaryDto;
  dispatches: Dispatch[];
}) {
  const tracking = resolveOrderTracking(order, dispatches);

  return (
    <div className="min-w-[155px]">
      <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
        {tracking.group}
      </p>
      {tracking.stage === 'PAYMENT_PROCESSING' ? (
        <div className="mt-1">
          <OrderWorkflowStatusBadge stage={tracking.stage} />
        </div>
      ) : (
        <OrderStatusBadge
          status={tracking.status}
          detail={tracking.detail}
          className="mt-1"
        />
      )}
      {tracking.progressPercent !== undefined && (
        <div className="mt-1.5 space-y-0.5">
          <div className="flex items-center gap-1.5">
            <div className="h-1 w-full max-w-[96px] overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
              <div
                className={cn(
                  'h-full rounded-full transition-all',
                  tracking.progressPercent >= 100 ? 'bg-emerald-500' : 'bg-blue-500'
                )}
                style={{ width: `${Math.min(100, Math.max(0, tracking.progressPercent))}%` }}
              />
            </div>
            <span className="text-[10px] font-medium text-gray-500 dark:text-slate-400">
              {tracking.progressPercent}%
            </span>
          </div>
          {tracking.progressCaption && (
            <p className="text-[10px] text-gray-400 dark:text-slate-500">
              {tracking.progressCaption}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function OrdersTable({ orders, isLoading, onView, emptyMessage }: Props) {
  const { can } = usePermission();
  const dispatches = useControlCenterStore((state) => state.dispatches);
  const archiveMutation = useArchiveOrder();
  const [archiveTarget, setArchiveTarget] = useState<OrderSummaryDto | null>(null);
  const [cancelTarget, setCancelTarget] = useState<OrderSummaryDto | null>(null);
  const canUpdate = can('orders.update');

  const handleCopyLink = (order: OrderSummaryDto) => {
    const link = `${window.location.origin}/operations/orders/${encodeURIComponent(order.number)}`;
    void navigator.clipboard
      .writeText(link)
      .then(() => toast.success('Enlace del pedido copiado.'))
      .catch(() => toast.error('No se pudo copiar el enlace.'));
  };

  const handleOpenLead = (order: OrderSummaryDto) => {
    window.open(kommoLeadUrl(order.leadId), '_blank', 'noopener,noreferrer');
  };

  const handleUnarchive = (order: OrderSummaryDto) => {
    archiveMutation.mutate(
      { idOrNumber: order.id, archived: false },
      {
        onSuccess: () => toast.success(`Pedido ${order.number} restaurado.`),
        onError: (error) =>
          toast.error(getOrderErrorMessage(error, 'No se pudo restaurar el pedido.')),
      }
    );
  };

  return (
    <>
      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <table className="w-full min-w-[820px]">
        <thead className="border-b border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800/50">
          <tr>
            <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Pedido
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Cliente
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Responsable
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Fecha
            </th>
            <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Total
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Estado
            </th>
            <th className="w-12 px-4 py-3" />
          </tr>
        </thead>
        <tbody>
          {isLoading &&
            Array.from({ length: 5 }).map((_, index) => (
              <tr
                key={`loading-${index}`}
                className="border-b border-gray-100 dark:border-slate-800"
              >
                <td colSpan={7} className="px-4 py-3">
                  <div className="h-4 animate-pulse rounded bg-gray-100 dark:bg-slate-800" />
                </td>
              </tr>
            ))}

          {!isLoading && orders.length === 0 && (
            <tr>
              <td colSpan={7} className="px-4 py-12 text-center">
                <p className="text-sm text-gray-500 dark:text-slate-400">
                  {emptyMessage ?? 'No hay pedidos para los filtros seleccionados.'}
                </p>
              </td>
            </tr>
          )}

          {!isLoading &&
            orders.map((order) => (
              <tr
                key={order.id}
                className="cursor-pointer border-b border-gray-100 transition-colors hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                onClick={() => onView(order)}
              >
                <td className="whitespace-nowrap px-4 py-3">
                  <span className="text-sm font-medium text-blue-600 dark:text-blue-400">
                    #{order.number}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-col">
                    <span className="text-sm text-gray-900 dark:text-slate-100">
                      {order.customerName}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-slate-400">
                      {order.customerTaxId || order.leadCode || '—'}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <ResponsibleCell name={order.responsibleName} />
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <span className="text-sm text-gray-700 dark:text-slate-300">
                    {formatOrderListDate(order.createdAt)}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  <span className="text-sm font-medium text-gray-900 dark:text-slate-100">
                    {formatOrderMoney(order.total)}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <OrderListStatus order={order} dispatches={dispatches} />
                </td>
                <td className="px-4 py-3 text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label={`Acciones de ${order.number}`}
                        onClick={(event) => event.stopPropagation()}
                        className="rounded-md p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="end"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <DropdownMenuLabel>Acciones del pedido</DropdownMenuLabel>
                      <DropdownMenuItem onClick={() => onView(order)}>
                        <Eye className="mr-2 h-4 w-4" />
                        Ver detalle
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleOpenLead(order)}>
                        <ExternalLink className="mr-2 h-4 w-4" />
                        Abrir lead en Kommo
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleCopyLink(order)}>
                        <Link2 className="mr-2 h-4 w-4" />
                        Copiar enlace
                      </DropdownMenuItem>
                      {canUpdate && (
                        <>
                          <DropdownMenuSeparator />
                          {order.archivedAt ? (
                            <DropdownMenuItem
                              onClick={() => handleUnarchive(order)}
                              disabled={archiveMutation.isPending}
                            >
                              <ArchiveRestore className="mr-2 h-4 w-4" />
                              Desarchivar pedido
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem
                              onClick={() => setArchiveTarget(order)}
                              disabled={archiveMutation.isPending}
                            >
                              <Archive className="mr-2 h-4 w-4" />
                              Archivar pedido
                            </DropdownMenuItem>
                          )}
                          {!order.archivedAt && CANCELLABLE_STATUSES.includes(order.status) && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => setCancelTarget(order)}
                                className="text-red-600 focus:text-red-600 dark:text-red-400 dark:focus:text-red-400"
                              >
                                <Ban className="mr-2 h-4 w-4" />
                                Cancelar pedido
                              </DropdownMenuItem>
                            </>
                          )}
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
              </tr>
            ))}
        </tbody>
        </table>
      </div>

      <OrderArchiveDialog
        order={archiveTarget}
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setArchiveTarget(null);
          }
        }}
      />

      <OrderCancelDialog
        order={cancelTarget}
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setCancelTarget(null);
          }
        }}
      />
    </>
  );
}
