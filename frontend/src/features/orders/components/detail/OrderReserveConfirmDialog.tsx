// frontend/src/features/orders/components/detail/OrderReserveConfirmDialog.tsx

'use client';

import { Info, Loader2, PackageCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { OrderDetailDto } from '../../types/order-api.types';
import { formatOrderMoney } from '../../utils/format';

interface Props {
  order: OrderDetailDto;
  open: boolean;
  isPending: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export function OrderReserveConfirmDialog({
  order,
  open,
  isPending,
  onOpenChange,
  onConfirm,
}: Props) {
  const totalUnits = order.items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isPending) {
          onOpenChange(next);
        }
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Reservar pedido</DialogTitle>
          <DialogDescription>
            Confirma las cantidades y bodegas de origen antes de reservar el inventario.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-3 gap-3 rounded-md border border-gray-100 bg-gray-50/70 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40">
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
              Pedido
            </p>
            <p className="mt-1 font-semibold text-blue-600 dark:text-blue-400">
              #{order.number}
            </p>
          </div>
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
              Cliente
            </p>
            <p className="mt-1 font-medium text-gray-900 dark:text-slate-100">
              {order.customer.name}
            </p>
          </div>
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
              Variantes
            </p>
            <p className="mt-1 font-medium text-gray-900 dark:text-slate-100">
              {order.items.length}
            </p>
          </div>
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
              Cantidad total
            </p>
            <p className="mt-1 font-medium text-gray-900 dark:text-slate-100">
              {totalUnits} unidades
            </p>
          </div>
          <div className="col-span-2">
            <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
              Total del pedido
            </p>
            <p className="mt-1 font-semibold text-gray-900 dark:text-slate-100">
              {formatOrderMoney(order.total)}
            </p>
          </div>
        </div>

        <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
          <table className="w-full text-xs">
            <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Variante</th>
                <th className="w-14 px-3 py-2 text-right font-medium">GYE</th>
                <th className="w-14 px-3 py-2 text-right font-medium">UIO</th>
                <th className="w-16 px-3 py-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.id} className="border-t border-gray-100 dark:border-slate-800">
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <ProductThumbnail
                        src={item.imageUrl}
                        alt={item.productName}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <p className="font-medium text-gray-900 dark:text-slate-100">
                          {item.productName}
                          {item.variantName ? ` ${item.variantName}` : ''}
                        </p>
                        <p className="mt-0.5 text-[10px] text-gray-400 dark:text-slate-500">
                          {item.variantSku}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right text-gray-400 dark:text-slate-500">—</td>
                  <td className="px-3 py-2.5 text-right text-gray-400 dark:text-slate-500">—</td>
                  <td className="px-3 py-2.5 text-right font-medium text-gray-900 dark:text-slate-100">
                    {item.quantity}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800/60">
                <td className="px-3 py-2 font-semibold text-gray-900 dark:text-slate-100">
                  Total
                </td>
                <td className="px-3 py-2 text-right text-gray-400 dark:text-slate-500">—</td>
                <td className="px-3 py-2 text-right text-gray-400 dark:text-slate-500">—</td>
                <td className="px-3 py-2 text-right font-semibold text-gray-900 dark:text-slate-100">
                  {totalUnits}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <p className="text-[10px] text-gray-400 dark:text-slate-500">
          La distribución por bodega se confirmará desde el módulo de bodega; al reservar se
          bloquea el total de unidades.
        </p>

        <p className="flex items-start gap-2 rounded-md border border-gray-100 bg-gray-50/70 px-3 py-2 text-[10px] text-gray-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Las unidades reservadas dejarán de estar disponibles para otras ventas. Los productos
          permanecerán físicamente en sus bodegas de origen.
        </p>

        <DialogFooter className="gap-2 sm:space-x-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={isPending}
            className="gap-2 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <PackageCheck className="h-4 w-4" />
            )}
            Confirmar reserva
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
