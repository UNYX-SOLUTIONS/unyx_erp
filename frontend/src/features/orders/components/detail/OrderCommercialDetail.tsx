// frontend/src/features/orders/components/detail/OrderCommercialDetail.tsx

'use client';

import {
  CheckCircle2,
  Clock3,
  Contact,
  Copy,
  FileDown,
  FileText,
  MessageSquare,
  MoreHorizontal,
  Printer,
  Sun,
  Truck,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type {
  OrderDeliveryDto,
  OrderDetailDto,
  OrderItemDto,
  OrderTotalsDto,
} from '../../types/order-api.types';
import { formatOrderDateTime, formatOrderMoney } from '../../utils/format';

interface Props {
  order: OrderDetailDto;
}

const MONTHS_SHORT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const MODALITY_LABELS: Record<OrderDeliveryDto['modality'], string> = {
  HOME_DELIVERY: 'Entrega a domicilio',
  STORE_PICKUP: 'Retiro en tienda',
  TO_BE_ARRANGED: 'Por coordinar',
};

function formatPreferredDate(value: string | null): string {
  if (!value) {
    return 'Por definir';
  }
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]} ${date.getFullYear()}`;
}

function getJornadaLabel(timeFrom: string | null): string {
  if (!timeFrom) {
    return 'Por definir';
  }
  const hour = Number.parseInt(timeFrom.split(':')[0] ?? '', 10);
  if (Number.isNaN(hour)) {
    return 'Por definir';
  }
  if (hour < 12) return 'Mañana';
  if (hour < 18) return 'Tarde';
  return 'Noche';
}

function ProductsTable({ items }: { items: OrderItemDto[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[620px] text-xs">
        <thead>
          <tr className="border-y border-gray-100 bg-gray-50/80 text-[10px] uppercase tracking-wide text-gray-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
            <th className="px-4 py-2.5 text-left font-medium">Producto</th>
            <th className="px-4 py-2.5 text-left font-medium">Variante</th>
            <th className="px-3 py-2.5 text-center font-medium">Cant.</th>
            <th className="px-4 py-2.5 text-right font-medium">Precio</th>
            <th className="px-4 py-2.5 text-right font-medium">Subtotal</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr
              key={item.id}
              className="border-b border-gray-100 last:border-0 dark:border-slate-800"
            >
              <td className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <ProductThumbnail
                    src={item.imageUrl}
                    alt={item.productName}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-gray-900 dark:text-slate-100">
                      {item.productName}
                    </div>
                    <div className="text-[10px] text-blue-600 dark:text-blue-400">
                      {item.productSku}
                    </div>
                  </div>
                </div>
              </td>
              <td className="px-4 py-3">
                <div className="text-[11px] text-gray-700 dark:text-slate-300">
                  {item.variantSku}
                  {item.variantName && (
                    <>
                      <span className="mx-1 text-gray-300 dark:text-slate-600">·</span>
                      {item.variantName}
                    </>
                  )}
                </div>
              </td>
              <td className="px-3 py-3 text-center text-xs font-medium text-gray-700 dark:text-slate-300">
                {item.quantity}
              </td>
              <td className="px-4 py-3 text-right text-xs text-gray-700 dark:text-slate-300">
                {formatOrderMoney(item.unitPrice)}
              </td>
              <td className="px-4 py-3 text-right text-xs font-semibold text-gray-900 dark:text-slate-100">
                {formatOrderMoney(item.subtotal)}
              </td>
            </tr>
          ))}
          {items.length === 0 && (
            <tr>
              <td colSpan={5} className="px-4 py-8 text-center text-xs text-gray-500 dark:text-slate-400">
                El pedido no tiene productos.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function DeliveryConditions({ delivery }: { delivery: OrderDeliveryDto }) {
  const address = [delivery.address, delivery.city].filter(Boolean).join(', ');
  const contact = [delivery.contactName, delivery.contactPhone].filter(Boolean).join(' · ');
  const hasTime = Boolean(delivery.preferredTimeFrom || delivery.preferredTimeTo);

  return (
    <div className="border-t border-gray-100 pt-4 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-600 dark:text-slate-300">
          <Truck className="h-3.5 w-3.5" />
          Condiciones de entrega
        </span>
        <span className="text-[10px] text-gray-400 dark:text-slate-500">
          {MODALITY_LABELS[delivery.modality]}
        </span>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div className="rounded-md border border-gray-100 bg-gray-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/30">
          <p className="flex items-center gap-1.5 text-xs font-medium text-gray-800 dark:text-slate-200">
            <Truck className="h-3.5 w-3.5 text-gray-500 dark:text-slate-400" />
            {MODALITY_LABELS[delivery.modality]}
          </p>
          <div className="mt-3 space-y-2">
            <div>
              <p className="text-[10px] uppercase tracking-wide text-gray-400 dark:text-slate-500">
                Dirección
              </p>
              <p className="text-[11px] text-gray-700 dark:text-slate-300">
                {address || 'Por definir'}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wide text-gray-400 dark:text-slate-500">
                Sector / referencia
              </p>
              <p className="text-[11px] text-gray-700 dark:text-slate-300">
                {delivery.sector || 'Por definir'}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-md border border-gray-100 bg-gray-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/30">
          <p className="flex items-center gap-1.5 text-xs font-medium text-gray-800 dark:text-slate-200">
            <Contact className="h-3.5 w-3.5 text-gray-500 dark:text-slate-400" />
            <span className="truncate">{contact || 'Contacto por definir'}</span>
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <div>
              <p className="text-[10px] uppercase tracking-wide text-gray-400 dark:text-slate-500">
                Fecha preferida
              </p>
              <p className="text-[11px] text-gray-700 dark:text-slate-300">
                {formatPreferredDate(delivery.preferredDate)}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wide text-gray-400 dark:text-slate-500">
                Jornada
              </p>
              <span className="mt-1 inline-flex items-center gap-1 rounded-md border border-blue-100 bg-blue-50 px-2 py-1 text-[10px] font-medium text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                <Sun className="h-3 w-3" />
                {getJornadaLabel(delivery.preferredTimeFrom)}
                {hasTime ? ` (${delivery.preferredTimeFrom || '--:--'} - ${delivery.preferredTimeTo || '--:--'})` : ''}
              </span>
            </div>
          </div>
        </div>
      </div>

      {delivery.notes && (
        <div className="mt-3 flex items-start gap-2 rounded-md border border-gray-100 bg-white px-3 py-2 text-[11px] italic text-gray-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400 dark:text-slate-500" />
          <span>&ldquo;{delivery.notes}&rdquo;</span>
        </div>
      )}
    </div>
  );
}

function TotalsBlock({ totals }: { totals: OrderTotalsDto }) {
  const ivaRate =
    totals.base > 0 ? Math.round((totals.tax / totals.base) * 100) : 15;

  return (
    <div className="w-full max-w-xs space-y-2 md:ml-auto">
      <TotalRow label="Subtotal" value={formatOrderMoney(totals.subtotal)} />
      <TotalRow label="Descuento aplicado" value={formatOrderMoney(-totals.discount)} />
      <TotalRow label="Base imponible" value={formatOrderMoney(totals.base)} />
      <TotalRow label={`IVA (${ivaRate}%)`} value={formatOrderMoney(totals.tax)} />
      <div className="flex items-center justify-between border-t border-gray-200 pt-2 dark:border-slate-700">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-900 dark:text-slate-100">
          Total pedido
        </span>
        <span className="text-base font-bold text-gray-900 dark:text-slate-100">
          {formatOrderMoney(totals.total)}
        </span>
      </div>
    </div>
  );
}

function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-gray-500 dark:text-slate-400">{label}</span>
      <span className="font-medium text-gray-800 dark:text-slate-200">{value}</span>
    </div>
  );
}

export function OrderCommercialDetail({ order }: Props) {
  const primaryContact =
    order.contacts.find((contact) => contact.isMain) ?? order.contacts[0] ?? null;
  const contactName = primaryContact?.name ?? order.customer.contactName;
  const contactPhone = primaryContact?.phone ?? order.customer.contactPhone;

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(order.number);
      toast.success('Número de pedido copiado');
    } catch {
      toast.error('No se pudo copiar el número de pedido');
    }
  };

  return (
    <section className="overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 p-5 dark:border-slate-800">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-50 text-gray-500 dark:bg-slate-800 dark:text-slate-400">
            <FileText className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-gray-700 dark:text-slate-200">
              Detalle del pedido · Orden comercial {order.number}
            </h2>
            <p className="mt-0.5 text-[11px] text-gray-500 dark:text-slate-400">
              Registro comercial unificado de productos, entrega y condiciones económicas.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="gap-1.5 border-gray-200 text-gray-700 dark:border-slate-700 dark:text-slate-300"
          >
            <Printer className="h-3.5 w-3.5" />
            Imprimir
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8 border-gray-200 text-gray-500 dark:border-slate-700 dark:text-slate-400"
                aria-label="Más acciones del pedido"
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => window.print()}>
                <FileDown className="mr-2 h-4 w-4" />
                Imprimir / Guardar PDF
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleCopyId}>
                <Copy className="mr-2 h-4 w-4" />
                Copiar número
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="space-y-5 p-5">
        <div className="grid gap-5 sm:grid-cols-3">
          <div>
            <p className="text-[10px] uppercase tracking-wide text-gray-400 dark:text-slate-500">
              Cliente & facturación
            </p>
            <p className="mt-1 text-sm font-medium text-gray-900 dark:text-slate-100">
              {order.customer.name}
            </p>
            <p className="text-[11px] text-gray-500 dark:text-slate-400">
              RUC: {order.customer.taxId || '—'}
            </p>
          </div>

          <div>
            <p className="text-[10px] uppercase tracking-wide text-gray-400 dark:text-slate-500">
              Contacto comercial
            </p>
            {order.contacts.length > 0 ? (
              <ul className="mt-1 space-y-0.5">
                {order.contacts.map((contact) => (
                  <li
                    key={contact.id}
                    className="text-[11px] text-gray-600 dark:text-slate-400"
                  >
                    <span className="font-medium text-gray-900 dark:text-slate-100">
                      {contact.name}
                    </span>
                    {contact.phone ? ` · ${contact.phone}` : ''}
                    {contact.company ? ` · ${contact.company}` : ''}
                    {contact.isMain ? ' · Principal' : ''}
                  </li>
                ))}
              </ul>
            ) : (
              <>
                <p className="mt-1 text-sm font-medium text-gray-900 dark:text-slate-100">
                  {contactName || 'Por definir'}
                </p>
                <p className="text-[11px] text-gray-500 dark:text-slate-400">
                  {contactPhone || 'Sin teléfono'}
                </p>
              </>
            )}
          </div>

          <div>
            <p className="text-[10px] uppercase tracking-wide text-gray-400 dark:text-slate-500">
              Origen comercial
            </p>
            <p className="mt-1 text-sm font-medium text-gray-900 dark:text-slate-100">
              Lead{' '}
              <span className="text-blue-600 dark:text-blue-400">
                {order.lead.code ?? `#${order.lead.id}`}
              </span>
            </p>
            <p className="text-[11px] text-gray-500 dark:text-slate-400">
              {order.lead.name || 'Sin nombre'}
            </p>
            <p className="text-[11px] text-gray-500 dark:text-slate-400">
              Asesor: {order.responsibleName ?? '—'}
            </p>
            <p className="mt-1.5 inline-flex items-center gap-1 text-[10px] text-gray-500 dark:text-slate-400">
              {order.kommoSyncedAt ? (
                <>
                  <CheckCircle2 className="h-3 w-3 text-green-500" />
                  Kommo sincronizado · {formatOrderDateTime(order.kommoSyncedAt)}
                </>
              ) : (
                <>
                  <Clock3 className="h-3 w-3 text-amber-500" />
                  Kommo pendiente de sincronizar
                </>
              )}
            </p>
          </div>
        </div>

        <ProductsTable items={order.items} />
        <DeliveryConditions delivery={order.delivery} />

        {order.notes && (
          <div className="flex items-start gap-2 rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/30">
            <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400 dark:text-slate-500" />
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
                Notas del pedido
              </p>
              <p className="mt-0.5 whitespace-pre-line text-[11px] text-gray-700 dark:text-slate-300">
                {order.notes}
              </p>
            </div>
          </div>
        )}

        <div className="grid gap-4 border-t border-gray-100 pt-4 dark:border-slate-800 md:grid-cols-2">
          <div>
            <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
              Condición comercial:
            </p>
            <p className="mt-1 max-w-md text-[11px] leading-relaxed text-gray-500 dark:text-slate-400">
              Precios expresados en dólares americanos (USD). Sujeto a términos comerciales ALTOSA
              y validación de cobro por Tesorería.
            </p>
          </div>
          <div className="md:pl-8">
            <TotalsBlock totals={order.totals} />
          </div>
        </div>
      </div>
    </section>
  );
}
