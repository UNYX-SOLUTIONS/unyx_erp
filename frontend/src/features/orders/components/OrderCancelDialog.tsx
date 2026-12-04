// frontend/src/features/orders/components/OrderCancelDialog.tsx

'use client';

import { useState } from 'react';
import { Ban, Loader2 } from 'lucide-react';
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
import { useUpdateOrderStatus } from '../hooks/useOrders';
import type { OrderSummaryDto } from '../types/order-api.types';
import { ORDER_STATUS_META } from '../types/order.types';
import { getOrderErrorMessage } from '../utils/errors';
import { formatOrderMoney } from '../utils/format';
import { OrderStatusBadge } from './OrderStatusBadge';

interface Props {
  order: OrderSummaryDto | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function OrderCancelDialog({ order, open, onOpenChange }: Props) {
  const [comment, setComment] = useState('');
  const cancelMutation = useUpdateOrderStatus(order?.id ?? '');

  if (!order) {
    return null;
  }

  const handleCancel = () => {
    cancelMutation.mutate(
      { status: 'CANCELLED', comment: comment.trim() },
      {
        onSuccess: () => {
          toast.success(`Pedido ${order.number} cancelado.`);
          setComment('');
          onOpenChange(false);
        },
        onError: (error) => {
          toast.error(getOrderErrorMessage(error, 'No se pudo cancelar el pedido.'));
        },
      }
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!cancelMutation.isPending) {
          if (!next) {
            setComment('');
          }
          onOpenChange(next);
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400">
              <Ban className="h-5 w-5" />
            </span>
            <div>
              <DialogTitle>¿Cancelar pedido?</DialogTitle>
              <DialogDescription className="mt-1">
                El pedido quedará cancelado y no podrá continuar su flujo. Esta acción queda
                registrada en el historial.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-2.5 rounded-md border border-gray-200 bg-gray-50/60 p-4 text-xs dark:border-slate-700 dark:bg-slate-800/30">
          <div className="flex items-center justify-between gap-3">
            <span className="text-gray-500 dark:text-slate-400">Código</span>
            <span className="font-medium text-blue-600 dark:text-blue-400">#{order.number}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-gray-500 dark:text-slate-400">Cliente</span>
            <span className="text-right font-medium text-gray-900 dark:text-slate-100">
              {order.customerName}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-gray-500 dark:text-slate-400">Total</span>
            <span className="font-semibold text-gray-900 dark:text-slate-100">
              {formatOrderMoney(order.total)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-gray-500 dark:text-slate-400">Estado</span>
            <div className="text-right">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                {ORDER_STATUS_META[order.status].group}
              </p>
              <OrderStatusBadge status={order.status} className="mt-1" />
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="order-cancel-reason"
            className="text-xs font-medium text-gray-700 dark:text-slate-300"
          >
            Motivo de cancelación
          </label>
          <Textarea
            id="order-cancel-reason"
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            placeholder="Indica el motivo de la cancelación"
            maxLength={1000}
            disabled={cancelMutation.isPending}
          />
          {!comment.trim() && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400">
              El motivo es obligatorio para cancelar el pedido.
            </p>
          )}
        </div>

        <DialogFooter className="gap-2 sm:space-x-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setComment('');
              onOpenChange(false);
            }}
            disabled={cancelMutation.isPending}
          >
            Volver
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleCancel}
            disabled={cancelMutation.isPending || !comment.trim()}
            className="gap-2"
          >
            {cancelMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Ban className="h-4 w-4" />
            )}
            Cancelar pedido
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
