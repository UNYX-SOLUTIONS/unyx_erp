// frontend/src/features/orders/components/detail/OrderAuthorizationConfirmDialog.tsx

'use client';

import { Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { OrderDetailDto } from '../../types/order-api.types';
import type {
  InvoicingMode,
  PreparationAuthorizationInput,
} from '../../types/order-payments.types';
import { formatPaymentDate } from '../../utils/order-payments';
import { PAYMENT_MODALITY_LABELS } from '../../utils/order-negotiation';
import { formatOrderMoney } from '../../utils/format';

interface Props {
  order: OrderDetailDto;
  input: PreparationAuthorizationInput | null;
  approvedTotal: number;
  balance: number;
  totalRemaining: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

function invoicingLabel(mode: InvoicingMode): string {
  switch (mode) {
    case 'ORDER':
      return 'Facturar el pedido completo';
    case 'AUTHORIZED_ITEMS':
      return 'Facturar únicamente los productos autorizados';
    case 'LATER':
      return 'Facturar posteriormente';
  }
}

export function OrderAuthorizationConfirmDialog({
  order,
  input,
  approvedTotal,
  balance,
  totalRemaining,
  open,
  onOpenChange,
  onConfirm,
}: Props) {
  const remainingAfter = input
    ? Math.max(0, totalRemaining - input.authorizedUnits)
    : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {input?.modality === 'PARTIAL'
              ? 'Autorizar preparación parcial'
              : 'Autorizar preparación completa'}
          </DialogTitle>
          <DialogDescription>
            Revisa el resumen antes de enviar la autorización a bodega.
          </DialogDescription>
        </DialogHeader>

        {input && (
          <div className="space-y-3">
            <div className="rounded-md border border-gray-100 bg-gray-50/70 p-3 text-[10px] dark:border-slate-800 dark:bg-slate-800/40">
              <div className="grid grid-cols-2 gap-2">
                <p>
                  <span className="text-gray-400 dark:text-slate-500">Pedido:</span>{' '}
                  <span className="font-medium text-blue-600 dark:text-blue-400">
                    {order.number}
                  </span>
                </p>
                <p>
                  <span className="text-gray-400 dark:text-slate-500">Cliente:</span>{' '}
                  <span className="font-medium text-gray-800 dark:text-slate-200">
                    {order.customer.name}
                  </span>
                </p>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 border-t border-gray-200 pt-2 dark:border-slate-700">
                <div>
                  <p className="text-gray-400 dark:text-slate-500">Total del pedido</p>
                  <p className="mt-0.5 font-semibold text-gray-900 dark:text-slate-100">
                    {formatOrderMoney(order.total)}
                  </p>
                </div>
                <div>
                  <p className="text-gray-400 dark:text-slate-500">Abonos aprobados</p>
                  <p className="mt-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                    {formatOrderMoney(approvedTotal)}
                  </p>
                </div>
                <div>
                  <p className="text-gray-400 dark:text-slate-500">Saldo pendiente</p>
                  <p className="mt-0.5 font-semibold text-gray-900 dark:text-slate-100">
                    {formatOrderMoney(balance)}
                  </p>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 border-t border-gray-200 pt-2 dark:border-slate-700">
                <p>
                  <span className="text-gray-400 dark:text-slate-500">
                    Unidades autorizadas:
                  </span>{' '}
                  <span className="font-medium text-gray-800 dark:text-slate-200">
                    {input.authorizedUnits}
                  </span>
                </p>
                <p>
                  <span className="text-gray-400 dark:text-slate-500">
                    Permanecen reservadas:
                  </span>{' '}
                  <span className="font-medium text-gray-800 dark:text-slate-200">
                    {remainingAfter}
                  </span>
                </p>
              </div>
            </div>

            <div className="rounded-md border border-gray-200 dark:border-slate-700">
              <p className="border-b border-gray-100 px-3 py-2 text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:border-slate-800 dark:text-slate-500">
                Productos autorizados
              </p>
              <ul>
                {input.items.map((item) => (
                  <li
                    key={item.itemId}
                    className="flex items-center justify-between gap-3 border-b border-gray-100 px-3 py-2 text-[11px] last:border-b-0 dark:border-slate-800"
                  >
                    <div>
                      <p className="font-medium text-gray-900 dark:text-slate-100">
                        {item.productName} — {item.variantSku}
                      </p>
                      <p className="text-[10px] text-gray-500 dark:text-slate-400">
                        {item.authorizedQuantity} unidades
                      </p>
                    </div>
                    <span className="font-semibold text-gray-900 dark:text-slate-100">
                      {formatOrderMoney(item.authorizedQuantity * item.unitPrice)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-1 rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 text-[10px] text-gray-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
              <p>
                <span className="font-medium text-gray-700 dark:text-slate-300">
                  Condiciones económicas:
                </span>{' '}
                {input.paymentModality
                  ? PAYMENT_MODALITY_LABELS[
                      input.paymentModality as keyof typeof PAYMENT_MODALITY_LABELS
                    ] ?? 'Por completar'
                  : 'Por completar'}
              </p>
              <p>
                <span className="font-medium text-gray-700 dark:text-slate-300">
                  Facturación:
                </span>{' '}
                {invoicingLabel(input.invoicing)}
              </p>
              <p>
                <span className="font-medium text-gray-700 dark:text-slate-300">
                  Fecha prevista de entrega:
                </span>{' '}
                {input.toBeArranged ? 'Por coordinar' : formatPaymentDate(input.deliveryDate)}
              </p>
              {input.notes && (
                <p>
                  <span className="font-medium text-gray-700 dark:text-slate-300">
                    Observaciones:
                  </span>{' '}
                  {input.notes}
                </p>
              )}
            </div>

            <p className="flex items-start gap-2 rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Las unidades autorizadas pasarán a preparación en Bodega. Las unidades restantes
              permanecerán reservadas.
            </p>
          </div>
        )}

        <DialogFooter className="gap-2 sm:space-x-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={onConfirm}
            className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            Confirmar autorización
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
