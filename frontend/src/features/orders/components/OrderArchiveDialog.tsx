// frontend/src/features/orders/components/OrderArchiveDialog.tsx

'use client';

import { Archive, Info, Loader2 } from 'lucide-react';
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
import { useArchiveOrder } from '../hooks/useOrders';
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

export function OrderArchiveDialog({ order, open, onOpenChange }: Props) {
  const archiveMutation = useArchiveOrder();

  if (!order) {
    return null;
  }

  const handleArchive = () => {
    archiveMutation.mutate(
      { idOrNumber: order.id, archived: true },
      {
        onSuccess: () => {
          toast.success(`Pedido ${order.number} archivado.`);
          onOpenChange(false);
        },
        onError: (error) => {
          toast.error(getOrderErrorMessage(error, 'No se pudo archivar el pedido.'));
        },
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !archiveMutation.isPending && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600 dark:bg-slate-800 dark:text-slate-300">
              <Archive className="h-5 w-5" />
            </span>
            <div>
              <DialogTitle>¿Archivar pedido?</DialogTitle>
              <DialogDescription className="mt-1">
                El pedido dejará de aparecer en el listado habitual, pero podrás consultarlo y
                restaurarlo desde Archivados.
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
            <span className="text-gray-500 dark:text-slate-400">Responsable</span>
            <span className="text-right font-medium text-gray-900 dark:text-slate-100">
              {order.responsibleName ?? '—'}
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

        <p className="flex items-start gap-2 text-[11px] text-gray-500 dark:text-slate-400">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Esta acción no elimina el pedido ni modifica su estado o historial.
        </p>

        <DialogFooter className="gap-2 sm:space-x-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={archiveMutation.isPending}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={handleArchive}
            disabled={archiveMutation.isPending}
            className="gap-2 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            {archiveMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Archive className="h-4 w-4" />
            )}
            Archivar pedido
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
