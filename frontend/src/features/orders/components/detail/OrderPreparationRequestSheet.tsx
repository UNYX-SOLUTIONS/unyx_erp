// frontend/src/features/orders/components/detail/OrderPreparationRequestSheet.tsx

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
  OrderPayment,
  PreparationModality,
  PreparationRequest,
} from '../../types/order-payments.types';
import type { OrderNegotiationValues } from '../../types/order-negotiation.types';
import {
  DELIVERY_MODALITY_LABELS,
  getAdvanceBreakdown,
  PAYMENT_MODALITY_LABELS,
} from '../../utils/order-negotiation';
import { getPaymentsTotal, todayInputDate } from '../../utils/order-payments';
import { formatOrderMoney } from '../../utils/format';
import { FieldLabel, fieldSelectClass } from './OrderFormField';

interface Props {
  order: OrderDetailDto;
  values: OrderNegotiationValues;
  payments: OrderPayment[];
  preparation: PreparationRequest | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (request: PreparationRequest) => void;
}

const DELIVERY_WINDOWS = [
  { value: '', label: 'Por definir' },
  { value: '08:00|12:00', label: '08:00 - 12:00' },
  { value: '12:00|16:00', label: '12:00 - 16:00' },
  { value: '16:00|20:00', label: '16:00 - 20:00' },
];

function parseWindow(value: string): { from: string; to: string } {
  const [from = '', to = ''] = value.split('|');
  return { from, to };
}

export function OrderPreparationRequestSheet({
  order,
  values,
  payments,
  preparation,
  open,
  onOpenChange,
  onSubmit,
}: Props) {
  const reservedItems = useMemo(
    () =>
      order.items.map((item) => ({
        itemId: item.id,
        productName: item.productName,
        variantName: item.variantName,
        variantSku: item.variantSku,
        imageUrl: item.imageUrl,
        reservedQuantity: item.quantity,
        unitPrice: item.unitPrice,
      })),
    [order.items]
  );
  const totalReservedUnits = reservedItems.reduce(
    (sum, item) => sum + item.reservedQuantity,
    0
  );

  const [modality, setModality] = useState<PreparationModality>('FULL');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [deliveryDate, setDeliveryDate] = useState(todayInputDate());
  const [deliveryModality, setDeliveryModality] = useState(values.delivery.modality);
  const [deliveryCity, setDeliveryCity] = useState(values.delivery.city);
  const [deliveryWindow, setDeliveryWindow] = useState(
    values.delivery.preferredTimeFrom && values.delivery.preferredTimeTo
      ? `${values.delivery.preferredTimeFrom}|${values.delivery.preferredTimeTo}`
      : ''
  );
  const [toBeArranged, setToBeArranged] = useState(
    values.delivery.modality === 'TO_BE_ARRANGED'
  );
  const [notes, setNotes] = useState('');

  const latestDataRef = useRef({ preparation, reservedItems, values });
  latestDataRef.current = { preparation, reservedItems, values };
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const latest = latestDataRef.current;
      if (latest.preparation) {
        setModality(latest.preparation.modality);
        setQuantities(
          Object.fromEntries(
            latest.preparation.items.map((item) => [
              item.itemId,
              item.requestedQuantity,
            ])
          )
        );
        setDeliveryDate(latest.preparation.deliveryDate);
        setDeliveryModality(latest.preparation.deliveryModality);
        setDeliveryCity(latest.preparation.deliveryCity);
        setDeliveryWindow(latest.preparation.deliveryWindow);
        setToBeArranged(latest.preparation.toBeArranged);
        setNotes(latest.preparation.notes);
      } else {
        setModality('FULL');
        setQuantities(
          Object.fromEntries(
            latest.reservedItems.map((item) => [
              item.itemId,
              item.reservedQuantity,
            ])
          )
        );
        setDeliveryDate(
          latest.values.delivery.preferredDate || todayInputDate()
        );
        setDeliveryModality(latest.values.delivery.modality);
        setDeliveryCity(latest.values.delivery.city);
        setDeliveryWindow(
          latest.values.delivery.preferredTimeFrom &&
            latest.values.delivery.preferredTimeTo
            ? `${latest.values.delivery.preferredTimeFrom}|${latest.values.delivery.preferredTimeTo}`
            : ''
        );
        setToBeArranged(
          latest.values.delivery.modality === 'TO_BE_ARRANGED'
        );
        setNotes('');
      }
    }
    wasOpenRef.current = open;
  }, [open]);

  const changeModality = (next: PreparationModality) => {
    setModality(next);
    if (next === 'FULL') {
      setQuantities(
        Object.fromEntries(
          reservedItems.map((item) => [item.itemId, item.reservedQuantity])
        )
      );
    } else {
      setQuantities(
        Object.fromEntries(reservedItems.map((item) => [item.itemId, 0]))
      );
    }
  };

  const setQuantity = (itemId: string, reservedQuantity: number, value: string) => {
    const parsed = Math.max(0, Math.min(reservedQuantity, Number(value) || 0));
    setQuantities((current) => ({ ...current, [itemId]: parsed }));
  };

  const requestedItems = reservedItems.map((item) => ({
    itemId: item.itemId,
    productName: item.productName,
    variantSku: item.variantSku,
    reservedQuantity: item.reservedQuantity,
    requestedQuantity: quantities[item.itemId] ?? 0,
    unitPrice: item.unitPrice,
  }));
  const requestedUnits = requestedItems.reduce(
    (sum, item) => sum + item.requestedQuantity,
    0
  );
  const requestedValue = requestedItems.reduce(
    (sum, item) => sum + item.requestedQuantity * item.unitPrice,
    0
  );
  const remainingUnits = Math.max(0, totalReservedUnits - requestedUnits);
  const paymentsTotal = getPaymentsTotal(payments);
  const balance = Math.max(0, order.total - paymentsTotal);
  const { advanceAmount, balanceAmount } = getAdvanceBreakdown(
    order.total,
    values.economic
  );
  const canSubmit =
    requestedUnits > 0 &&
    (toBeArranged || (Boolean(deliveryDate) && Boolean(deliveryCity)));

  const handleSubmit = () => {
    if (!canSubmit) {
      return;
    }
    onOpenChange(false);
    onSubmit({
      modality,
      items: requestedItems,
      deliveryDate,
      deliveryModality: toBeArranged ? 'TO_BE_ARRANGED' : deliveryModality,
      deliveryCity,
      deliveryWindow,
      toBeArranged,
      notes: notes.trim(),
      submittedAt: new Date().toISOString(),
    });
  };

  const window = parseWindow(deliveryWindow);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-lg">
        <SheetHeader className="border-b border-gray-100 dark:border-slate-800">
          <SheetTitle>Solicitar preparación</SheetTitle>
          <SheetDescription>
            {order.number} · {order.customer.name}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: 'Total pedido', value: formatOrderMoney(order.total) },
              { label: 'Abonos reg.', value: formatOrderMoney(paymentsTotal) },
              { label: 'Saldo est.', value: formatOrderMoney(balance) },
              { label: 'Anticipo acord.', value: formatOrderMoney(advanceAmount) },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-md border border-gray-100 bg-gray-50/60 px-2.5 py-2 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <p className="text-[8px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                  {stat.label}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-gray-900 dark:text-slate-100">
                  {stat.value}
                </p>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Modalidad solicitada <span className="text-red-500">*</span>
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                {
                  id: 'FULL' as const,
                  title: 'Preparación completa',
                  description: `Todas las unidades reservadas (${totalReservedUnits} uds.)`,
                },
                {
                  id: 'PARTIAL' as const,
                  title: 'Preparación parcial',
                  description: 'Seleccionar cantidades por producto',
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
                Productos a preparar
              </p>
              <span className="text-[10px] text-gray-400 dark:text-slate-500">
                {order.items.length} productos
              </span>
            </div>
            <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
              <table className="w-full text-xs">
                <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Producto</th>
                    <th className="w-12 px-2 py-2 text-right font-medium">Disp.</th>
                    <th className="w-20 px-2 py-2 text-right font-medium">Solicitar</th>
                    <th className="w-16 px-2 py-2 text-right font-medium">Restante</th>
                  </tr>
                </thead>
                <tbody>
                  {reservedItems.map((item) => {
                    const requested = quantities[item.itemId] ?? 0;
                    const restante = Math.max(0, item.reservedQuantity - requested);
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
                            value={requested}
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
                          {restante}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 text-[10px] text-gray-600 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-slate-300">
              <span className="font-medium text-gray-900 dark:text-slate-100">
                Unidades solicitadas: {requestedUnits}
              </span>{' '}
              · Valor solicitado: {formatOrderMoney(requestedValue)} · Permanecen
              reservadas: {remainingUnits}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Condiciones de entrega
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <FieldLabel htmlFor="preparation-date">Fecha de entrega solicitada</FieldLabel>
                <Input
                  id="preparation-date"
                  type="date"
                  value={deliveryDate}
                  disabled={toBeArranged}
                  onChange={(event) => setDeliveryDate(event.target.value)}
                />
              </div>
              <div className="space-y-1">
                <FieldLabel htmlFor="preparation-modality">Modalidad de entrega</FieldLabel>
                <select
                  id="preparation-modality"
                  value={toBeArranged ? 'TO_BE_ARRANGED' : deliveryModality}
                  disabled={toBeArranged}
                  onChange={(event) =>
                    setDeliveryModality(
                      event.target.value as typeof deliveryModality
                    )
                  }
                  className={cn(fieldSelectClass, 'bg-white')}
                >
                  {Object.entries(DELIVERY_MODALITY_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                </select>
              </div>
              <div className="space-y-1">
                <FieldLabel htmlFor="preparation-city">Ciudad</FieldLabel>
                <Input
                  id="preparation-city"
                  value={deliveryCity}
                  disabled={toBeArranged}
                  onChange={(event) => setDeliveryCity(event.target.value)}
                />
              </div>
              <div className="space-y-1">
                <FieldLabel htmlFor="preparation-window">Jornada</FieldLabel>
                <select
                  id="preparation-window"
                  value={deliveryWindow}
                  disabled={toBeArranged}
                  onChange={(event) => setDeliveryWindow(event.target.value)}
                  className={cn(fieldSelectClass, 'bg-white')}
                >
                  {DELIVERY_WINDOWS.map((option) => (
                    <option key={option.value || 'pending'} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-[11px] text-gray-600 dark:text-slate-400 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={toBeArranged}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setToBeArranged(checked);
                    if (checked) {
                      setDeliveryModality('TO_BE_ARRANGED');
                    } else if (deliveryModality === 'TO_BE_ARRANGED') {
                      setDeliveryModality('HOME_DELIVERY');
                    }
                  }}
                  className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 dark:border-slate-600 dark:bg-slate-900"
                />
                Por coordinar con el cliente
              </label>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Condiciones económicas propuestas
            </p>
            <div className="grid grid-cols-2 gap-2 rounded-md border border-gray-100 bg-gray-50/60 p-3 text-[10px] dark:border-slate-800 dark:bg-slate-800/40">
              <div>
                <p className="text-gray-400 dark:text-slate-500">Modalidad de pago</p>
                <p className="mt-0.5 text-gray-800 dark:text-slate-200">
                  {values.economic.paymentModality
                    ? PAYMENT_MODALITY_LABELS[values.economic.paymentModality]
                    : 'Por completar'}
                </p>
              </div>
              <div>
                <p className="text-gray-400 dark:text-slate-500">Anticipo acordado</p>
                <p className="mt-0.5 text-gray-800 dark:text-slate-200">
                  {formatOrderMoney(advanceAmount)}
                </p>
              </div>
              <div>
                <p className="text-gray-400 dark:text-slate-500">Saldo contra entrega</p>
                <p className="mt-0.5 text-gray-800 dark:text-slate-200">
                  {formatOrderMoney(balanceAmount)}
                </p>
              </div>
              <div>
                <p className="text-gray-400 dark:text-slate-500">Jornada</p>
                <p className="mt-0.5 text-gray-800 dark:text-slate-200">
                  {window.from && window.to ? `${window.from} - ${window.to}` : 'Por definir'}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <FieldLabel htmlFor="preparation-notes">Observaciones del asesor</FieldLabel>
            <Textarea
              id="preparation-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="El cliente necesita..."
              rows={3}
              maxLength={1000}
            />
          </div>

          <p className="text-[10px] text-gray-400 dark:text-slate-500">
            Gerencia revisará los abonos, las cantidades solicitadas y las condiciones
            económicas antes de autorizar la preparación.
          </p>
        </div>

        <SheetFooter className="justify-between sm:justify-between">
          <span className="text-[10px] text-gray-400 dark:text-slate-500">
            {requestedUnits} de {totalReservedUnits} unidades
          </span>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={handleSubmit}
              disabled={!canSubmit}
              className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              Enviar solicitud
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
