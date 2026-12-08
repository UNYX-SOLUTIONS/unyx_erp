// frontend/src/features/orders/components/detail/OrderSummarySidebar.tsx

'use client';

import type { ReactNode } from 'react';
import { FileDown, Loader2, Package, Printer, Save, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { OrderDetailDto, OrderItemDto } from '../../types/order-api.types';
import type {
  NegotiationCompletion,
  OrderNegotiationValues,
} from '../../types/order-negotiation.types';
import type {
  OrderPayment,
  PreparationRequest,
  ReservedWorkflowStage,
} from '../../types/order-payments.types';
import {
  BILLING_ID_TYPE_LABELS,
  DELIVERY_MODALITY_LABELS,
  formatDeliveryWindow,
  getAdvanceBreakdown,
  PAYMENT_METHOD_LABELS,
  PAYMENT_MODALITY_LABELS,
} from '../../utils/order-negotiation';
import { formatPaymentDate } from '../../utils/order-payments';
import { formatOrderDate, formatOrderMoney } from '../../utils/format';
import { OrderReserveAction } from './OrderReserveAction';

function preparationUnits(preparation: PreparationRequest): number {
  return preparation.items.reduce((sum, item) => sum + item.requestedQuantity, 0);
}

interface Props {
  order: OrderDetailDto;
  values: OrderNegotiationValues;
  completion: NegotiationCompletion;
  canEdit: boolean;
  isDirty: boolean;
  isSaving: boolean;
  workflowStage?: ReservedWorkflowStage;
  payments?: OrderPayment[];
  preparation?: PreparationRequest | null;
  onSave: () => void;
  onReserved: () => void;
  onRequestPreparation?: () => void;
}

function SummaryLabel({ children }: { children: string }) {
  return (
    <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
      {children}
    </p>
  );
}

function SummaryValue({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn('mt-0.5 text-xs text-gray-800 dark:text-slate-200', className)}>
      {children}
    </p>
  );
}

function ItemThumb({ item }: { item: OrderItemDto }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800">
      {item.imageUrl ? (
        <span
          role="img"
          aria-label={item.productName}
          className="h-full w-full bg-cover bg-center"
          style={{ backgroundImage: `url("${item.imageUrl}")` }}
        />
      ) : (
        <Package className="h-4 w-4 text-gray-400 dark:text-slate-500" />
      )}
    </span>
  );
}

export function OrderSummarySidebar({
  order,
  values,
  completion,
  canEdit,
  isDirty,
  isSaving,
  workflowStage,
  preparation,
  onSave,
  onReserved,
  onRequestPreparation,
}: Props) {
  const isNegotiation = order.status === 'DRAFT' || order.status === 'NEGOTIATION';
  const reservedStage =
    workflowStage ?? (order.status === 'RESERVED' ? 'RESERVED' : undefined);
  const isReserved = reservedStage === 'RESERVED';
  const isPaymentProcessing = reservedStage === 'PAYMENT_PROCESSING';
  const isReservedLike = Boolean(reservedStage);
  const primaryContact = order.contacts.find((contact) => contact.isMain) ?? order.contacts[0];
  const { advanceAmount, balanceAmount } = getAdvanceBreakdown(order.total, values.economic);
  const taxRate = order.items[0]?.taxRate ?? 15;
  const delivery = values.delivery;
  const totalUnits = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const readyToReserve = completion.ready && order.status === 'NEGOTIATION';

  const handleEditProducts = () => {
    toast('Edición de productos', {
      description: 'La edición de productos se conectará en un siguiente bloque.',
    });
  };

  const handleRequestApproval = () => {
    if (onRequestPreparation) {
      onRequestPreparation();
      return;
    }
    toast('Solicitar aprobación', {
      description: 'El flujo de aprobaciones se conectará en un siguiente bloque.',
    });
  };

  return (
    <aside className="space-y-3 xl:sticky xl:top-4">
      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-2 border-b border-gray-100 px-4 py-3 dark:border-slate-800">
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-gray-400 dark:text-slate-500">
              Altosa Mobiliario
            </p>
            <p className="mt-1 text-sm font-semibold text-gray-900 dark:text-slate-100">
              #{order.number}
            </p>
            <p className="mt-0.5 text-[10px] text-gray-400 dark:text-slate-500">
              Fecha: {formatOrderDate(order.createdAt)}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded border border-gray-200 px-2 py-1 text-[10px] text-gray-500 transition-colors hover:bg-gray-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <Printer className="h-3 w-3" />
              Imprimir
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded border border-gray-200 px-2 py-1 text-[10px] text-gray-500 transition-colors hover:bg-gray-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <FileDown className="h-3 w-3" />
              PDF
            </button>
          </div>
        </div>

        <div className="space-y-4 px-4 py-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <SummaryLabel>Información del cliente</SummaryLabel>
              <SummaryValue className="font-medium">{order.customer.name}</SummaryValue>
              <SummaryValue className="text-[10px] text-gray-500 dark:text-slate-400">
                Lead: {order.lead.code ?? `#${order.lead.id}`}
                {order.responsibleName ? ` · ${order.responsibleName}` : ''}
              </SummaryValue>
              <SummaryValue className="text-[10px] text-gray-500 dark:text-slate-400">
                Canal: {order.channel}
              </SummaryValue>
            </div>
            <div>
              <SummaryLabel>Contacto comercial</SummaryLabel>
              <SummaryValue className="font-medium">
                {primaryContact?.name ?? order.customer.contactName ?? '—'}
                {primaryContact?.isMain ? ' · Principal' : ''}
              </SummaryValue>
              <SummaryValue className="text-[10px] text-gray-500 dark:text-slate-400">
                {primaryContact?.phone ?? order.customer.contactPhone ?? order.customer.phone ?? '—'}
              </SummaryValue>
            </div>
          </div>

          <div>
            <SummaryLabel>Datos de facturación</SummaryLabel>
            <SummaryValue className="font-medium">
              {values.billing.legalName || '—'}
            </SummaryValue>
            <SummaryValue className="text-[10px] text-gray-500 dark:text-slate-400">
              {values.billing.idType
                ? `${BILLING_ID_TYPE_LABELS[values.billing.idType]}: ${
                    values.billing.idNumber || 'Pendiente'
                  }`
                : 'Identificación pendiente'}
            </SummaryValue>
            <SummaryValue className="text-[10px] text-gray-500 dark:text-slate-400">
              {values.billing.email || 'Correo por definir'}
            </SummaryValue>
            <SummaryValue className="text-[10px] text-gray-500 dark:text-slate-400">
              {values.billing.address || 'Dirección pendiente'}
            </SummaryValue>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <SummaryLabel>Productos del pedido</SummaryLabel>
                {isReservedLike && (
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[9px] font-medium text-gray-500 dark:bg-slate-800 dark:text-slate-400">
                    {totalUnits} uds. reservadas
                  </span>
                )}
              </div>
              {(isNegotiation && canEdit) || isReservedLike ? (
                <button
                  type="button"
                  onClick={handleEditProducts}
                  className="text-[10px] font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                >
                  {isReservedLike ? 'Modificar' : 'Editar productos'}
                </button>
              ) : null}
            </div>
            <ul className="mt-2 space-y-2">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-start gap-2">
                  <ItemThumb item={item} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-medium text-gray-800 dark:text-slate-200">
                      {item.productName}
                      {item.variantName ? ` — ${item.variantName}` : ''}
                    </p>
                    <p className="text-[10px] text-gray-500 dark:text-slate-400">
                      {item.variantSku} · {item.quantity} × {formatOrderMoney(item.unitPrice)}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] font-semibold text-gray-900 dark:text-slate-100">
                    {formatOrderMoney(item.total)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <SummaryLabel>Condiciones de entrega</SummaryLabel>
              <SummaryValue className="font-medium">
                {DELIVERY_MODALITY_LABELS[delivery.modality]}
              </SummaryValue>
              {delivery.modality === 'TO_BE_ARRANGED' ? (
                <SummaryValue className="text-[10px] text-gray-500 dark:text-slate-400">
                  Por coordinar con el cliente
                </SummaryValue>
              ) : (
                <>
                  <SummaryValue className="text-[10px] text-gray-500 dark:text-slate-400">
                    {[delivery.city, delivery.address, delivery.sector]
                      .filter(Boolean)
                      .join(' · ') || 'Dirección pendiente'}
                  </SummaryValue>
                  <SummaryValue className="text-[10px] text-gray-500 dark:text-slate-400">
                    {delivery.contactName || 'Contacto pendiente'}
                    {delivery.preferredDate
                      ? ` · ${delivery.preferredDate} · ${formatDeliveryWindow(delivery)}`
                      : ''}
                  </SummaryValue>
                </>
              )}
            </div>
            <div>
              <SummaryLabel>Condiciones económicas</SummaryLabel>
              <SummaryValue className="font-medium">
                {values.economic.paymentModality
                  ? PAYMENT_MODALITY_LABELS[values.economic.paymentModality]
                  : 'Por completar'}
              </SummaryValue>
              <SummaryValue className="text-[10px] text-gray-500 dark:text-slate-400">
                {values.economic.paymentMethod
                  ? PAYMENT_METHOD_LABELS[values.economic.paymentMethod]
                  : 'Método pendiente'}
              </SummaryValue>
              <SummaryValue className="text-[10px] text-gray-500 dark:text-slate-400">
                Anticipo {formatOrderMoney(advanceAmount)} · Saldo{' '}
                {formatOrderMoney(balanceAmount)}
              </SummaryValue>
            </div>

            {preparation && (
              <div className="col-span-2 rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 text-[10px] text-gray-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                <p>
                  <span className="font-medium text-gray-700 dark:text-slate-300">
                    Preparación solicitada:
                  </span>{' '}
                  {preparation.modality === 'FULL' ? 'Completa' : 'Parcial'},{' '}
                  {preparationUnits(preparation)} unidades
                </p>
                <p className="mt-0.5">
                  <span className="font-medium text-gray-700 dark:text-slate-300">
                    Fecha de entrega solicitada:
                  </span>{' '}
                  {preparation.toBeArranged
                    ? 'Por coordinar'
                    : formatPaymentDate(preparation.deliveryDate)}
                </p>
                {preparation.notes && (
                  <p className="mt-0.5">
                    <span className="font-medium text-gray-700 dark:text-slate-300">
                      Observaciones del asesor:
                    </span>{' '}
                    {preparation.notes}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1 border-t border-gray-100 pt-3 text-xs dark:border-slate-800">
            <div className="flex justify-between">
              <span className="text-gray-500 dark:text-slate-400">Subtotal</span>
              <span className="font-medium text-gray-800 dark:text-slate-200">
                {formatOrderMoney(order.totals.subtotal)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500 dark:text-slate-400">IVA {taxRate}%</span>
              <span className="font-medium text-gray-800 dark:text-slate-200">
                {formatOrderMoney(order.totals.tax)}
              </span>
            </div>
            <div className="flex justify-between border-t border-gray-100 pt-1.5 dark:border-slate-800">
              <span className="font-semibold uppercase tracking-wide text-gray-900 dark:text-slate-100">
                Total
              </span>
              <span className="text-base font-bold text-gray-900 dark:text-slate-100">
                {formatOrderMoney(order.totals.total)}
              </span>
            </div>
          </div>
        </div>

        {isReserved && (
          <div className="border-t border-gray-100 px-4 py-3 dark:border-slate-800">
            <Button
              type="button"
              onClick={handleRequestApproval}
              className="w-full gap-2 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              <Send className="h-4 w-4" />
              Solicitar aprobación
            </Button>
          </div>
        )}

        {isPaymentProcessing && (
          <div className="border-t border-gray-100 px-4 py-3 dark:border-slate-800">
            <Button
              type="button"
              disabled
              className="w-full gap-2 bg-blue-600 text-gray-50 dark:text-slate-100"
            >
              <Send className="h-4 w-4" />
              Autorizar preparación
            </Button>
            <p className="mt-1.5 text-[10px] text-gray-400 dark:text-slate-500">
              Completa la revisión de los abonos pendientes para habilitar la autorización.
            </p>
          </div>
        )}

        {isNegotiation && (
          <div className="space-y-2 border-t border-gray-100 bg-gray-50/60 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/30">
            <p
              className={cn(
                'text-[10px]',
                readyToReserve
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-amber-700 dark:text-amber-300'
              )}
            >
              {order.status === 'DRAFT'
                ? 'Iniciando la negociación para reservar el pedido.'
                : readyToReserve
                  ? 'El pedido está listo para reservar.'
                  : 'Completa los campos obligatorios para reservar el pedido.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={onSave}
                disabled={!canEdit || !isDirty || isSaving}
                className="h-9 flex-1 gap-1.5 text-xs"
              >
                {isSaving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Guardar cambios
              </Button>
              {canEdit && (
                <div className="min-w-[150px] flex-1">
                  <OrderReserveAction
                    order={order}
                    canReserve={readyToReserve}
                    onReserved={onReserved}
                  />
                </div>
              )}
            </div>
            <p className="text-[9px] text-gray-400 dark:text-slate-500">
              Los cambios se guardan temporalmente en este navegador.
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
