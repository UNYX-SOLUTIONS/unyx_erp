// frontend/src/features/orders/components/detail/OrderStatusActions.tsx

'use client';

import { useState, type ComponentType } from 'react';
import type { AxiosError } from 'axios';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Loader2,
  PackageCheck,
  Play,
  Send,
  Truck,
  Undo2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { usePermission } from '@/hooks/usePermission';
import { useUpdateOrderStatus } from '../../hooks/useOrders';
import type {
  OrderDetailDto,
  OrderPriceChangedDetails,
  UpdateOrderStatusPayload,
} from '../../types/order-api.types';
import { ORDER_STATUS_META, type OrderStatus } from '../../types/order.types';
import { getOrderErrorMessage } from '../../utils/errors';
import { formatOrderMoney } from '../../utils/format';
import type { ApiErrorBody } from '@/types/api-types';

interface Props {
  order: OrderDetailDto;
}

interface StatusAction {
  to: OrderStatus;
  label: string;
  description: string;
  variant: 'default' | 'outline';
  destructive?: boolean;
  requireComment?: boolean;
  icon: ComponentType<{ className?: string }>;
}

const CANCEL_ACTION: StatusAction = {
  to: 'CANCELLED',
  label: 'Cancelar pedido',
  description:
    'El pedido quedará cancelado y no podrá continuar su flujo. La acción queda registrada en el historial.',
  variant: 'outline',
  destructive: true,
  requireComment: true,
  icon: Ban,
};

const STATUS_ACTIONS: Partial<Record<OrderStatus, StatusAction[]>> = {
  DRAFT: [
    {
      to: 'NEGOTIATION',
      label: 'Enviar a negociación',
      description: 'El pedido pasará a negociación comercial para revisar condiciones con el cliente.',
      variant: 'default',
      icon: Send,
    },
    CANCEL_ACTION,
  ],
  NEGOTIATION: [
    {
      to: 'RESERVED',
      label: 'Reservar pedido',
      description:
        'Se revalidarán precio y stock contra el catálogo antes de reservar. Si hubo cambios de precio podrás revisarlos.',
      variant: 'default',
      icon: PackageCheck,
    },
    {
      to: 'DRAFT',
      label: 'Volver a borrador',
      description: 'El pedido regresará a borrador para seguir editando la selección comercial.',
      variant: 'outline',
      icon: Undo2,
    },
    CANCEL_ACTION,
  ],
  RESERVED: [
    {
      to: 'PICKING',
      label: 'Iniciar preparación',
      description: 'El pedido pasa a preparación (picking) en bodega.',
      variant: 'default',
      icon: Play,
    },
    CANCEL_ACTION,
  ],
  PICKING: [
    {
      to: 'DISPATCHED',
      label: 'Marcar despachado',
      description: 'Confirma que el pedido salió de bodega y queda en despacho.',
      variant: 'default',
      icon: Truck,
    },
    CANCEL_ACTION,
  ],
  DISPATCHED: [
    {
      to: 'IN_TRANSIT',
      label: 'Marcar en ruta',
      description: 'El pedido inicia el traslado hacia el cliente.',
      variant: 'default',
      icon: Truck,
    },
  ],
  IN_TRANSIT: [
    {
      to: 'DELIVERED',
      label: 'Confirmar entrega',
      description: 'Marca el pedido como entregado. Verifica que la entrega se haya completado.',
      variant: 'default',
      icon: CheckCircle2,
    },
  ],
};

function extractPriceChange(error: unknown): OrderPriceChangedDetails | null {
  const axiosError = error as AxiosError<ApiErrorBody>;
  if (axiosError.response?.status !== 409) {
    return null;
  }
  const body = axiosError.response.data;
  if (body?.code !== 'ORDER_PRICE_CHANGED') {
    return null;
  }
  const details = body.details as Partial<OrderPriceChangedDetails> | undefined;
  if (!details || !Array.isArray(details.items)) {
    return null;
  }
  return details as OrderPriceChangedDetails;
}

export function OrderStatusActions({ order }: Props) {
  const { can } = usePermission();
  const mutation = useUpdateOrderStatus(order.id);
  const [action, setAction] = useState<StatusAction | null>(null);
  const [dialog, setDialog] = useState<'confirm' | 'price' | null>(null);
  const [comment, setComment] = useState('');
  const [priceChange, setPriceChange] = useState<OrderPriceChangedDetails | null>(null);

  const actions = STATUS_ACTIONS[order.status] ?? [];
  const canUpdate = can('orders.update');
  const isTerminal = order.status === 'DELIVERED' || order.status === 'CANCELLED';

  if (order.archivedAt) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        Este pedido está archivado. Restáuralo desde el listado para volver a operarlo.
      </div>
    );
  }

  if (!canUpdate || (actions.length === 0 && !isTerminal)) {
    return null;
  }

  if (actions.length === 0) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
        {order.status === 'DELIVERED'
          ? 'Este pedido fue entregado; su ciclo operativo está cerrado.'
          : 'Este pedido fue cancelado; su ciclo operativo está cerrado.'}
      </div>
    );
  }

  const resetDialogs = () => {
    setDialog(null);
    setAction(null);
    setComment('');
    setPriceChange(null);
  };

  const submit = (target: StatusAction, acceptPriceChanges = false) => {
    const payload: UpdateOrderStatusPayload = {
      status: target.to,
      ...(comment.trim() ? { comment: comment.trim() } : {}),
      ...(acceptPriceChanges ? { acceptPriceChanges: true } : {}),
    };

    mutation.mutate(payload, {
      onSuccess: () => {
        toast.success(`Pedido actualizado a ${ORDER_STATUS_META[target.to].label}.`);
        resetDialogs();
      },
      onError: (error) => {
        const changed = target.to === 'RESERVED' ? extractPriceChange(error) : null;
        if (changed) {
          setPriceChange(changed);
          setDialog('price');
          return;
        }
        toast.error(getOrderErrorMessage(error, 'No se pudo actualizar el pedido.'));
      },
    });
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
            Acciones disponibles
          </p>
          <p className="mt-0.5 text-xs text-gray-600 dark:text-slate-300">
            Estado actual: {ORDER_STATUS_META[order.status].label}. Las acciones quedan auditadas en
            el historial del pedido.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {actions.map((item) => {
            const Icon = item.icon;
            return (
              <Button
                key={item.to}
                type="button"
                variant={item.variant}
                size="sm"
                disabled={mutation.isPending}
                onClick={() => {
                  setAction(item);
                  setComment('');
                  setPriceChange(null);
                  setDialog('confirm');
                }}
                className={
                  item.destructive
                    ? 'gap-1.5 border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 dark:border-red-500/40 dark:text-red-400 dark:hover:bg-red-500/10'
                    : 'gap-1.5'
                }
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Button>
            );
          })}
        </div>
      </div>

      <Dialog
        open={dialog === 'confirm'}
        onOpenChange={(open) => {
          if (!open && !mutation.isPending) {
            resetDialogs();
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{action?.label ?? 'Actualizar pedido'}</DialogTitle>
            <DialogDescription>{action?.description}</DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <label
              htmlFor="order-status-comment"
              className="text-xs font-medium text-gray-700 dark:text-slate-300"
            >
              Comentario {action?.requireComment ? '' : '(opcional)'}
            </label>
            <Textarea
              id="order-status-comment"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder={
                action?.requireComment
                  ? 'Indica el motivo de la cancelación'
                  : 'Agrega una nota para el historial (opcional)'
              }
              maxLength={1000}
              disabled={mutation.isPending}
            />
            {action?.requireComment && !comment.trim() && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400">
                El motivo es obligatorio para cancelar el pedido.
              </p>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={resetDialogs}
              disabled={mutation.isPending}
            >
              Volver
            </Button>
            <Button
              type="button"
              variant={action?.destructive ? 'destructive' : 'default'}
              disabled={
                mutation.isPending || Boolean(action?.requireComment && !comment.trim())
              }
              onClick={() => action && submit(action)}
              className="gap-1.5"
            >
              {mutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {action?.label ?? 'Confirmar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog === 'price'}
        onOpenChange={(open) => {
          if (!open && !mutation.isPending) {
            resetDialogs();
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              El precio del catálogo cambió
            </DialogTitle>
            <DialogDescription>
              Antes de reservar debes revisar y aceptar los nuevos precios. Los ítems y totales del
              pedido se actualizarán con los valores vigentes.
            </DialogDescription>
          </DialogHeader>

          {priceChange && (
            <div className="space-y-3">
              <div className="max-h-64 overflow-auto rounded-md border border-gray-200 dark:border-slate-700">
                <table className="w-full text-xs">
                  <thead className="bg-gray-50 text-[10px] uppercase tracking-wide text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">SKU</th>
                      <th className="px-3 py-2 text-right font-medium">Precio anterior</th>
                      <th className="px-3 py-2 text-right font-medium">Precio nuevo</th>
                      <th className="px-3 py-2 text-right font-medium">IVA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {priceChange.items.map((item) => (
                      <tr
                        key={item.itemId}
                        className="border-t border-gray-100 dark:border-slate-800"
                      >
                        <td className="px-3 py-2 font-medium text-gray-800 dark:text-slate-200">
                          {item.sku}
                        </td>
                        <td className="px-3 py-2 text-right text-gray-500 dark:text-slate-400">
                          {formatOrderMoney(item.previousUnitPrice)}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-gray-900 dark:text-slate-100">
                          {formatOrderMoney(item.unitPrice)}
                        </td>
                        <td className="px-3 py-2 text-right text-gray-500 dark:text-slate-400">
                          {item.previousTaxRate}% → {item.taxRate}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between rounded-md bg-gray-50 px-3 py-2 text-xs dark:bg-slate-800/60">
                <span className="text-gray-500 dark:text-slate-400">Total actual</span>
                <span className="font-medium text-gray-700 dark:text-slate-300">
                  {formatOrderMoney(priceChange.currentTotal)}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-md bg-amber-50 px-3 py-2 text-xs dark:bg-amber-500/10">
                <span className="text-amber-700 dark:text-amber-400">Total propuesto</span>
                <span className="font-semibold text-amber-800 dark:text-amber-300">
                  {formatOrderMoney(priceChange.proposedTotal)}
                </span>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={resetDialogs}
              disabled={mutation.isPending}
            >
              No, volver
            </Button>
            <Button
              type="button"
              disabled={mutation.isPending || !action}
              onClick={() => action && submit(action, true)}
              className="gap-1.5"
            >
              {mutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Aceptar cambios y reservar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
