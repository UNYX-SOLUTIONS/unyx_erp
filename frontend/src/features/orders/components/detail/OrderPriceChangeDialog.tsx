// frontend/src/features/orders/components/detail/OrderPriceChangeDialog.tsx

'use client';

import { AlertTriangle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { OrderPriceChangedDetails } from '../../types/order-api.types';
import { formatOrderMoney } from '../../utils/format';

interface Props {
  details: OrderPriceChangedDetails | null;
  open: boolean;
  isPending: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export function OrderPriceChangeDialog({
  details,
  open,
  isPending,
  onOpenChange,
  onConfirm,
}: Props) {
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
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            El precio del catálogo cambió
          </DialogTitle>
          <DialogDescription>
            Antes de reservar debes revisar y aceptar los nuevos precios. Los ítems y
            totales del pedido se actualizarán con los valores vigentes.
          </DialogDescription>
        </DialogHeader>

        {details && (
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
                  {details.items.map((item) => (
                    <tr key={item.itemId} className="border-t border-gray-100 dark:border-slate-800">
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
                {formatOrderMoney(details.currentTotal)}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-md bg-amber-50 px-3 py-2 text-xs dark:bg-amber-500/10">
              <span className="text-amber-700 dark:text-amber-400">Total propuesto</span>
              <span className="font-semibold text-amber-800 dark:text-amber-300">
                {formatOrderMoney(details.proposedTotal)}
              </span>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 sm:space-x-0">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            No, volver
          </Button>
          <Button type="button" onClick={onConfirm} disabled={isPending} className="gap-1.5">
            {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Aceptar cambios y reservar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
