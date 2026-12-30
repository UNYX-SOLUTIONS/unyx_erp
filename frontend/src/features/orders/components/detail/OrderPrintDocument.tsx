'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import { cn } from '@/lib/utils';
import type { OrderDetailDto } from '../../types/order-api.types';
import type { OrderNegotiationValues } from '../../types/order-negotiation.types';
import {
  BILLING_ID_TYPE_LABELS,
  DELIVERY_MODALITY_LABELS,
  formatDeliveryWindow,
  getAdvanceBreakdown,
  PAYMENT_MODALITY_LABELS,
} from '../../utils/order-negotiation';
import { formatOrderDate, formatOrderMoney } from '../../utils/format';

interface Props {
  order: OrderDetailDto;
  values: OrderNegotiationValues;
}

const labelClass =
  'text-[9px] font-semibold uppercase tracking-[0.14em] text-gray-500';

export function OrderPrintDocument({ order, values }: Props) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return null;
  }

  const isQuotationStage = order.status === 'NEGOTIATION';
  const primaryContact =
    order.contacts.find((contact) => contact.isMain) ?? order.contacts[0] ?? null;
  const contactName = primaryContact?.name ?? order.customer.contactName ?? '—';
  const contactPhone =
    primaryContact?.phone ??
    order.customer.contactPhone ??
    order.customer.phone ??
    '—';
  const billing = values.billing;
  const delivery = values.delivery;
  const { advanceAmount, balanceAmount } = getAdvanceBreakdown(
    order.total,
    values.economic
  );
  const taxRate = order.items[0]?.taxRate ?? 15;

  return createPortal(
    <div id="order-print-root" className="hidden bg-white text-gray-900">
      <div className="mx-auto w-full max-w-[720px] px-2 py-2 text-[12px] leading-relaxed">
        <header className="flex items-start justify-between gap-6 border-b border-gray-200 pb-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gray-500">
              Altosa Mobiliario
            </p>
            <p className="mt-1 text-xl font-bold tracking-tight">
              #{order.number}
            </p>
            <p className="mt-0.5 text-[11px] text-gray-500">
              Fecha: {formatOrderDate(order.createdAt)}
            </p>
          </div>
          <div className="text-right text-[11px] text-gray-500">
            <p className="font-medium text-gray-700">{order.customer.name}</p>
            <p>Canal: {order.channel}</p>
            {order.responsibleName ? (
              <p>Asesor: {order.responsibleName}</p>
            ) : null}
          </div>
        </header>

        <div className="grid grid-cols-2 gap-6 border-b border-gray-100 py-3">
          <section>
            <p className={labelClass}>Información del cliente</p>
            <p className="mt-1 text-[13px] font-semibold text-gray-900">
              {order.customer.name}
            </p>
            <p className="text-[11px] text-gray-500">
              Lead: {order.lead.code ?? `#${order.lead.id}`}
              {order.responsibleName ? ` · ${order.responsibleName}` : ''}
            </p>
            <p className="text-[11px] text-gray-500">
              Canal: {order.channel}
            </p>
          </section>
          <section>
            <p className={labelClass}>Contacto comercial</p>
            <p className="mt-1 text-[13px] font-semibold text-gray-900">
              {contactName}
              {primaryContact?.isMain ? ' · Principal' : ''}
            </p>
            <p className="text-[11px] text-gray-500">{contactPhone}</p>
          </section>
        </div>

        <section className="border-b border-gray-100 py-3">
          <p className={labelClass}>Datos de facturación</p>
          <p className="mt-1 text-[13px] font-semibold text-gray-900">
            {billing.legalName || '—'}
          </p>
          <p className="text-[11px] text-gray-500">
            {billing.idType
              ? `${BILLING_ID_TYPE_LABELS[billing.idType]}: ${
                  billing.idNumber || 'Pendiente'
                }`
              : 'Identificación pendiente'}
          </p>
          <p className="text-[11px] text-gray-500">
            {billing.email || 'Correo por definir'}
          </p>
          <p className="text-[11px] text-gray-500">
            {billing.address || 'Dirección pendiente'}
          </p>
        </section>

        <section className="border-b border-gray-100 py-3">
          <p className={labelClass}>Productos del pedido</p>
          <ul className="mt-2 space-y-2.5">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-start gap-2.5">
                <ProductThumbnail
                  src={item.imageUrl}
                  alt={item.productName}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-semibold uppercase tracking-tight text-gray-900">
                    {item.productName}
                    {item.variantName ? ` — ${item.variantName}` : ''}
                  </p>
                  <p className="text-[10px] text-gray-500">
                    {item.variantSku} · {item.quantity} ×{' '}
                    {formatOrderMoney(item.unitPrice)}
                  </p>
                </div>
                <span className="shrink-0 text-[12px] font-semibold text-gray-900">
                  {formatOrderMoney(item.total)}
                </span>
              </li>
            ))}
            {order.items.length === 0 && (
              <li className="text-[11px] text-gray-500">
                El pedido no tiene productos.
              </li>
            )}
          </ul>
        </section>

        <div
          className={cn(
            'grid gap-6 border-b border-gray-100 py-3',
            isQuotationStage ? 'grid-cols-1' : 'grid-cols-2'
          )}
        >
          {!isQuotationStage && (
            <section>
              <p className={labelClass}>Condiciones de entrega</p>
              <p className="mt-1 text-[12px] font-semibold text-gray-900">
                {DELIVERY_MODALITY_LABELS[delivery.modality]}
              </p>
              {delivery.modality === 'TO_BE_ARRANGED' ? (
                <p className="text-[11px] text-gray-500">
                  Por coordinar con el cliente
                </p>
              ) : (
                <>
                  <p className="text-[11px] text-gray-500">
                    {[delivery.city, delivery.address, delivery.sector]
                      .filter(Boolean)
                      .join(' · ') || 'Dirección pendiente'}
                  </p>
                  <p className="text-[11px] text-gray-500">
                    {delivery.contactName || 'Contacto pendiente'}
                    {delivery.preferredDate
                      ? ` · ${delivery.preferredDate} · ${formatDeliveryWindow(
                          delivery
                        )}`
                      : ''}
                  </p>
                  {delivery.notes ? (
                    <p className="mt-1 text-[10px] italic text-gray-500">
                      {delivery.notes}
                    </p>
                  ) : null}
                </>
              )}
            </section>
          )}
          <section>
            <p className={labelClass}>Condiciones económicas</p>
            <p className="mt-1 text-[12px] font-semibold text-gray-900">
              {values.economic.paymentModality
                ? PAYMENT_MODALITY_LABELS[values.economic.paymentModality]
                : 'Por completar'}
            </p>
            <p className="text-[11px] text-gray-500">
              Anticipo {formatOrderMoney(advanceAmount)} · Saldo{' '}
              {formatOrderMoney(balanceAmount)}
            </p>
            {values.economic.notes.trim() ? (
              <p className="mt-1 text-[10px] italic text-gray-500">
                {values.economic.notes}
              </p>
            ) : null}
          </section>
        </div>

        <div className="flex justify-end py-3">
          <div className="w-64 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-gray-500">Subtotal</span>
              <span className="font-medium text-gray-800">
                {formatOrderMoney(order.totals.subtotal)}
              </span>
            </div>
            {order.totals.discount > 0 && (
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-gray-500">Descuento</span>
                <span className="font-medium text-gray-800">
                  {formatOrderMoney(-order.totals.discount)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-gray-500">IVA {taxRate}%</span>
              <span className="font-medium text-gray-800">
                {formatOrderMoney(order.totals.tax)}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-gray-200 pt-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-900">
                Total
              </span>
              <span className="text-base font-bold text-gray-900">
                {formatOrderMoney(order.totals.total)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
