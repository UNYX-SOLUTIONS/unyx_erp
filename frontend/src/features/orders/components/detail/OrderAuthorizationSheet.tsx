// frontend/src/features/orders/components/detail/OrderAuthorizationSheet.tsx

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Circle, CircleDot } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { OrderDetailDto } from '../../types/order-api.types';
import type {
  InvoicingMode,
  OrderPayment,
  PreparationAuthorization,
  PreparationAuthorizationInput,
  PreparationModality,
  PreparationRequest,
} from '../../types/order-payments.types';
import type { OrderNegotiationValues } from '../../types/order-negotiation.types';
import {
  getAdvanceBreakdown,
  PAYMENT_METHOD_LABELS,
  PAYMENT_MODALITY_LABELS,
} from '../../utils/order-negotiation';
import {
  getApprovedPaymentsTotal,
  getAuthorizedQuantityByItem,
  formatPaymentDate,
} from '../../utils/order-payments';
import { formatOrderMoney } from '../../utils/format';
import { OrderAuthorizationConfirmDialog } from './OrderAuthorizationConfirmDialog';
import { fieldSelectClass } from './OrderFormField';

interface Props {
  order: OrderDetailDto;
  values: OrderNegotiationValues;
  payments: OrderPayment[];
  authorizations: PreparationAuthorization[];
  preparation: PreparationRequest | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: PreparationAuthorizationInput) => void;
}

const INVOICING_LABELS: Record<InvoicingMode, string> = {
  ORDER: 'Generar factura del pedido',
  AUTHORIZED_ITEMS: 'Facturar únicamente los productos autorizados',
  LATER: 'Facturar posteriormente, cuando corresponda',
};

export function OrderAuthorizationSheet({
  order,
  values,
  payments,
  authorizations,
  preparation,
  open,
  onOpenChange,
  onSubmit,
}: Props) {
  const authorizedByItem = useMemo(
    () => getAuthorizedQuantityByItem(authorizations),
    [authorizations]
  );
  const remainingItems = useMemo(
    () =>
      order.items
        .map((item) => ({
          itemId: item.id,
          productName: item.productName,
          variantName: item.variantName,
          variantSku: item.variantSku,
          imageUrl: item.imageUrl,
          reservedQuantity:
            Math.round(
              (item.quantity - (authorizedByItem[item.id] ?? 0)) * 100
            ) / 100,
          unitPrice: item.unitPrice,
        }))
        .filter((item) => item.reservedQuantity > 0),
    [authorizedByItem, order.items]
  );
  const totalRemaining = remainingItems.reduce(
    (sum, item) => sum + item.reservedQuantity,
    0
  );
  const approvedTotal = getApprovedPaymentsTotal(payments);
  const balance = Math.max(0, order.total - approvedTotal);
  const { advanceAmount, balanceAmount } = getAdvanceBreakdown(
    order.total,
    values.economic
  );

  const [modality, setModality] = useState<PreparationModality>('FULL');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [invoicing, setInvoicing] = useState<InvoicingMode>('ORDER');
  const [notes, setNotes] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const latestDataRef = useRef({ remainingItems, preparation, values });
  latestDataRef.current = { remainingItems, preparation, values };
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const currentItems = latestDataRef.current.remainingItems;
      setModality('FULL');
      setQuantities(
        Object.fromEntries(
          currentItems.map((item) => [item.itemId, item.reservedQuantity])
        )
      );
      setInvoicing('ORDER');
      setNotes('');
      setConfirmOpen(false);
    }
    wasOpenRef.current = open;
  }, [open]);

  const changeModality = (next: PreparationModality) => {
    setModality(next);
    if (next === 'FULL') {
      setQuantities(
        Object.fromEntries(
          remainingItems.map((item) => [item.itemId, item.reservedQuantity])
        )
      );
      setInvoicing('ORDER');
    } else {
      setQuantities(Object.fromEntries(remainingItems.map((item) => [item.itemId, 0])));
      setInvoicing('AUTHORIZED_ITEMS');
    }
  };

  const setQuantity = (itemId: string, max: number, value: string) => {
    const parsed = Math.max(0, Math.min(max, Number(value) || 0));
    setQuantities((current) => ({ ...current, [itemId]: parsed }));
  };

  const authorizationItems = remainingItems
    .map((item) => ({
      itemId: item.itemId,
      productName: item.productName,
      variantSku: item.variantSku,
      reservedQuantity: item.reservedQuantity,
      authorizedQuantity: quantities[item.itemId] ?? 0,
      unitPrice: item.unitPrice,
    }))
    .filter((item) => item.authorizedQuantity > 0);
  const authorizedUnits = authorizationItems.reduce(
    (sum, item) => sum + item.authorizedQuantity,
    0
  );
  const authorizedValue =
    Math.round(
      authorizationItems.reduce(
        (sum, item) => sum + item.authorizedQuantity * item.unitPrice,
        0
      ) * 100
    ) / 100;
  const remainingAfter = Math.max(0, totalRemaining - authorizedUnits);
  const canSubmit = authorizedUnits > 0;

  const invoicingOptions: InvoicingMode[] =
    modality === 'PARTIAL'
      ? ['ORDER', 'AUTHORIZED_ITEMS', 'LATER']
      : ['ORDER', 'LATER'];

  const buildInput = (): PreparationAuthorizationInput => ({
    modality,
    items: authorizationItems,
    authorizedUnits,
    authorizedValue,
    invoicing,
    notes: notes.trim(),
    paymentModality: values.economic.paymentModality || '',
    deliveryDate: preparation?.deliveryDate || values.delivery.preferredDate || '',
    deliveryModality:
      preparation?.deliveryModality || values.delivery.modality,
    deliveryCity: preparation?.deliveryCity || values.delivery.city,
    deliveryWindow:
      preparation?.deliveryWindow ||
      (values.delivery.preferredTimeFrom && values.delivery.preferredTimeTo
        ? `${values.delivery.preferredTimeFrom}|${values.delivery.preferredTimeTo}`
        : ''),
    toBeArranged:
      preparation?.toBeArranged ?? values.delivery.modality === 'TO_BE_ARRANGED',
  });

  const handleConfirm = () => {
    if (!canSubmit) {
      return;
    }
    onOpenChange(false);
    setConfirmOpen(false);
    onSubmit(buildInput());
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="sm:max-w-lg">
          <SheetHeader className="border-b border-gray-100 dark:border-slate-800">
            <SheetTitle>Autorizar preparación</SheetTitle>
            <SheetDescription>
              {order.number} · {order.customer.name}
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
            <div className="rounded-md border border-gray-100 bg-gray-50/60 p-3 text-[10px] dark:border-slate-800 dark:bg-slate-800/40">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                Condiciones solicitadas por el asesor
              </p>
              <div className="mt-1.5 grid grid-cols-2 gap-2 text-gray-600 dark:text-slate-300">
                <p>
                  <span className="text-gray-400 dark:text-slate-500">Forma de pago:</span>{' '}
                  {values.economic.paymentMethod
                    ? PAYMENT_METHOD_LABELS[values.economic.paymentMethod]
                    : 'Por completar'}
                </p>
                <p>
                  <span className="text-gray-400 dark:text-slate-500">Condiciones:</span>{' '}
                  {values.economic.paymentModality
                    ? PAYMENT_MODALITY_LABELS[values.economic.paymentModality]
                    : 'Por completar'}
                </p>
                <p>
                  <span className="text-gray-400 dark:text-slate-500">
                    Preparación solicitada:
                  </span>{' '}
                  {preparation
                    ? `${preparation.modality === 'FULL' ? 'Completa' : 'Parcial'}, ${
                        preparation.items.reduce(
                          (sum, item) => sum + item.requestedQuantity,
                          0
                        )
                      } unidades`
                    : 'Sin solicitud'}
                </p>
                <p>
                  <span className="text-gray-400 dark:text-slate-500">Fecha solicitada:</span>{' '}
                  {preparation
                    ? preparation.toBeArranged
                      ? 'Por coordinar'
                      : formatPaymentDate(preparation.deliveryDate)
                    : 'Por definir'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                  Abonos aprobados
                </p>
                <p className="mt-0.5 text-base font-semibold text-gray-900 dark:text-slate-100">
                  {formatOrderMoney(approvedTotal)}
                </p>
              </div>
              <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                  Saldo pendiente
                </p>
                <p className="mt-0.5 text-base font-semibold text-gray-900 dark:text-slate-100">
                  {formatOrderMoney(balance)}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                Modalidad autorizada por Gerencia
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  {
                    id: 'FULL' as const,
                    title: 'Preparación completa',
                    description: `${totalRemaining} unidades disponibles`,
                  },
                  {
                    id: 'PARTIAL' as const,
                    title: 'Preparación parcial',
                    description: 'Seleccionar unidades específicas',
                  },
                ].map((option) => {
                  const selected = modality === option.id;
                  const Icon = selected ? CircleDot : Circle;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => changeModality(option.id)}
                      className={cn(
                        'rounded-md border p-3 text-left transition-colors',
                        selected
                          ? 'border-blue-600 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-500/10'
                          : 'border-gray-200 hover:bg-gray-50 dark:border-slate-700 dark:hover:bg-slate-800/60'
                      )}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-gray-900 dark:text-slate-100">
                          {option.title}
                        </span>
                        <Icon
                          className={cn(
                            'h-4 w-4',
                            selected ? 'text-blue-600 dark:text-blue-400' : 'text-gray-300'
                          )}
                        />
                      </span>
                      <span className="mt-1 block text-[10px] text-gray-500 dark:text-slate-400">
                        {option.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  Productos a autorizar
                </p>
                <span className="text-[10px] text-gray-400 dark:text-slate-500">
                  {remainingItems.length} productos
                </span>
              </div>
              <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
                <table className="w-full text-xs">
                  <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">Producto y SKU</th>
                      <th className="w-16 px-2 py-2 text-right font-medium">Reservado</th>
                      <th className="w-20 px-2 py-2 text-right font-medium">Autorizar</th>
                      <th className="w-16 px-2 py-2 text-right font-medium">Restante</th>
                    </tr>
                  </thead>
                  <tbody>
                    {remainingItems.map((item) => {
                      const authorized = quantities[item.itemId] ?? 0;
                      return (
                        <tr
                          key={item.itemId}
                          className="border-t border-gray-100 dark:border-slate-800"
                        >
                          <td className="px-3 py-2">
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
                                <p className="text-[10px] text-gray-400 dark:text-slate-500">
                                  {item.variantSku}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-2 py-2 text-right text-gray-600 dark:text-slate-300">
                            {item.reservedQuantity}
                          </td>
                          <td className="px-2 py-2">
                            <Input
                              type="number"
                              min={0}
                              max={item.reservedQuantity}
                              value={authorized}
                              disabled={modality === 'FULL'}
                              onChange={(event) =>
                                setQuantity(
                                  item.itemId,
                                  item.reservedQuantity,
                                  event.target.value
                                )
                              }
                              className="h-8 text-right"
                            />
                          </td>
                          <td className="px-2 py-2 text-right text-gray-500 dark:text-slate-400">
                            {Math.max(0, item.reservedQuantity - authorized)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 text-[10px] text-gray-600 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-slate-300">
                {authorizedUnits} de {totalRemaining} unidades autorizadas ·{' '}
                {remainingAfter} permanecen reservadas · Valor autorizado:{' '}
                {formatOrderMoney(authorizedValue)}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                Condiciones económicas autorizadas por Gerencia
              </p>
              <select
                value={values.economic.paymentModality || ''}
                disabled
                className={cn(fieldSelectClass, 'bg-gray-50')}
              >
                <option value="">Por completar</option>
                {Object.entries(PAYMENT_MODALITY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-gray-400 dark:text-slate-500">
                Anticipo {formatOrderMoney(advanceAmount)} · Saldo contra entrega{' '}
                {formatOrderMoney(balanceAmount)}
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                Facturación
              </p>
              <div className="space-y-1">
                {invoicingOptions.map((option) => (
                  <label
                    key={option}
                    className={cn(
                      'flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-[11px]',
                      invoicing === option
                        ? 'border-blue-500 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-500/10'
                        : 'border-gray-200 dark:border-slate-700'
                    )}
                  >
                    <input
                      type="radio"
                      name="invoicing"
                      checked={invoicing === option}
                      onChange={() => setInvoicing(option)}
                      className="h-3.5 w-3.5 text-blue-600 focus:ring-blue-500"
                    />
                    {option === 'ORDER' && modality === 'PARTIAL'
                      ? 'Facturar el pedido completo'
                      : INVOICING_LABELS[option]}
                    {option !== 'LATER' && (
                      <span className="ml-auto text-[9px] text-gray-400 dark:text-slate-500">
                        Contifico
                      </span>
                    )}
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
                Observaciones de Gerencia
              </p>
              <Textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Agregar observaciones internas para preparación o despacho..."
                rows={3}
                maxLength={1000}
              />
            </div>
          </div>

          <SheetFooter className="justify-between sm:justify-between">
            <span className="text-[10px] text-gray-400 dark:text-slate-500">
              {authorizedUnits} unidades a autorizar
            </span>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={() => setConfirmOpen(true)}
                disabled={!canSubmit}
                className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                Confirmar autorización
              </Button>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <OrderAuthorizationConfirmDialog
        order={order}
        input={canSubmit ? buildInput() : null}
        approvedTotal={approvedTotal}
        balance={balance}
        totalRemaining={totalRemaining}
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        onConfirm={handleConfirm}
      />
    </>
  );
}
