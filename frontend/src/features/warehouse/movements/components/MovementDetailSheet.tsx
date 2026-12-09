// frontend/src/features/warehouse/movements/components/MovementDetailSheet.tsx

'use client';

import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Package,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import type { MovementRow } from '../types/movement.types';

interface Props {
  movement: MovementRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const KIND_LABELS: Record<MovementRow['kind'], string> = {
  RESERVATION: 'Reserva de pedido',
  AUTHORIZATION: 'Autorización de preparación',
  TRANSFER: 'Reubicación',
  IN: 'Ingreso',
  OUT: 'Salida',
  BLOCK: 'Bloqueo por daños',
  RELEASE: 'Liberación de unidades',
  ADJUSTMENT: 'Ajuste',
};

const KIND_CLASSES: Record<MovementRow['kind'], string> = {
  RESERVATION:
    'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300',
  AUTHORIZATION:
    'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300',
  TRANSFER:
    'border-gray-200 bg-gray-50 text-gray-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300',
  IN: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
  OUT: 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300',
  BLOCK:
    'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300',
  RELEASE:
    'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
  ADJUSTMENT:
    'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
};

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat('es-EC', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
    .format(date)
    .replace('.', '');
}

const numberFormatter = new Intl.NumberFormat('es-EC');

export function MovementDetailSheet({ movement, open, onOpenChange }: Props) {
  const router = useRouter();

  if (!movement) {
    return null;
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" showClose={false} className="sm:max-w-lg">
        <SheetTitle className="sr-only">Detalle del movimiento {movement.code}</SheetTitle>

        <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-6 py-4 dark:border-slate-800">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-slate-100">
                {movement.code}
              </h2>
              <span
                className={cn(
                  'rounded-full border px-2 py-0.5 text-[9px] font-medium',
                  KIND_CLASSES[movement.kind]
                )}
              >
                {KIND_LABELS[movement.kind]}
              </span>
            </div>
            <p className="mt-1 text-[10px] text-gray-400 dark:text-slate-500">
              Fecha: {formatDateTime(movement.occurredAt)}
            </p>
            <p
              className={cn(
                'mt-0.5 inline-flex items-center gap-1 text-[10px]',
                movement.syncStatus === 'CONTIFICO'
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-gray-500 dark:text-slate-400'
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  movement.syncStatus === 'CONTIFICO' ? 'bg-emerald-500' : 'bg-gray-400'
                )}
              />
              {movement.syncStatus === 'CONTIFICO'
                ? 'Sincronizado con Contifico'
                : 'Solo ERP'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Cerrar"
            className="rounded p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:text-slate-500 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <section>
            <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
              Producto
            </p>
            <div className="flex items-center gap-3 rounded-md border border-gray-200 px-3 py-2.5 dark:border-slate-700">
              <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded border border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800">
                {movement.imageUrl ? (
                  <span
                    className="h-full w-full bg-cover bg-center"
                    style={{ backgroundImage: `url("${movement.imageUrl}")` }}
                  />
                ) : (
                  <Package className="h-4 w-4 text-gray-400 dark:text-slate-500" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-gray-900 dark:text-slate-100">
                  {movement.productName}
                  {movement.variantName ? ` ${movement.variantName}` : ''}
                </p>
                <p className="text-[10px] text-gray-500 dark:text-slate-400">
                  SKU: {movement.variantSku} · {movement.category ?? 'Sin categoría'}
                </p>
                <p className="text-[10px] text-gray-400 dark:text-slate-500">
                  Bodega: {movement.warehouseName ?? 'Sin bodega'}
                  {movement.warehouseCode ? ` — ${movement.warehouseCode}` : ''}
                </p>
              </div>
            </div>
          </section>

          <section>
            <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
              Información del movimiento
            </p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-md border border-gray-100 px-3 py-3 text-[10px] dark:border-slate-800">
              <div>
                <p className="text-gray-400 dark:text-slate-500">Tipo</p>
                <p className="mt-0.5 text-gray-800 dark:text-slate-200">
                  {KIND_LABELS[movement.kind]}
                </p>
              </div>
              <div>
                <p className="text-gray-400 dark:text-slate-500">Cantidad</p>
                <p className="mt-0.5 font-semibold text-gray-900 dark:text-slate-100">
                  {numberFormatter.format(movement.quantity)} unidades
                </p>
              </div>
              <div>
                <p className="text-gray-400 dark:text-slate-500">Responsable</p>
                <p className="mt-0.5 text-gray-800 dark:text-slate-200">
                  {movement.responsible}
                </p>
              </div>
              <div>
                <p className="text-gray-400 dark:text-slate-500">Referencia</p>
                <p className="mt-0.5 text-gray-800 dark:text-slate-200">
                  {movement.reference}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-gray-400 dark:text-slate-500">Origen</p>
                <p className="mt-0.5 text-gray-800 dark:text-slate-200">
                  {movement.origin}
                </p>
              </div>
            </div>
          </section>

          <section>
            <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
              Impacto en el inventario
            </p>
            <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
              <table className="w-full text-[10px]">
                <thead className="bg-gray-50 uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Concepto</th>
                    <th className="px-3 py-2 text-right font-medium">Antes</th>
                    <th className="px-3 py-2 text-right font-medium">Después</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    {
                      label: 'Stock físico',
                      before: movement.impact.physicalBefore,
                      after: movement.impact.physicalAfter,
                    },
                    {
                      label: 'Reservado',
                      before: movement.impact.reservedBefore,
                      after: movement.impact.reservedAfter,
                    },
                    {
                      label: 'No disponible',
                      before: movement.impact.unavailableBefore,
                      after: movement.impact.unavailableAfter,
                    },
                    {
                      label: 'Disponible',
                      before: movement.impact.availableBefore,
                      after: movement.impact.availableAfter,
                    },
                  ].map((row) => (
                    <tr
                      key={row.label}
                      className="border-t border-gray-100 dark:border-slate-800"
                    >
                      <td className="px-3 py-2 text-gray-600 dark:text-slate-300">
                        {row.label}
                      </td>
                      <td className="px-3 py-2 text-right text-gray-500 dark:text-slate-400">
                        {numberFormatter.format(row.before)}
                      </td>
                      <td className="px-3 py-2 text-right font-medium text-gray-900 dark:text-slate-100">
                        {numberFormatter.format(row.after)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
              Sincronización con Contifico
            </p>
            <div className="space-y-1.5 rounded-md border border-gray-100 px-3 py-3 text-[10px] dark:border-slate-800">
              <div className="flex justify-between">
                <span className="text-gray-400 dark:text-slate-500">Estado</span>
                <span
                  className={cn(
                    'inline-flex items-center gap-1 font-medium',
                    movement.syncStatus === 'CONTIFICO'
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-gray-500 dark:text-slate-400'
                  )}
                >
                  {movement.syncStatus === 'CONTIFICO' ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <Clock className="h-3 w-3" />
                  )}
                  {movement.syncStatus === 'CONTIFICO'
                    ? 'Sincronizado'
                    : 'Solo ERP'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400 dark:text-slate-500">
                  Fecha de sincronización
                </span>
                <span className="text-gray-700 dark:text-slate-300">
                  {formatDateTime(movement.occurredAt)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400 dark:text-slate-500">
                  Referencia externa
                </span>
                <span className="text-gray-700 dark:text-slate-300">
                  {movement.syncStatus === 'CONTIFICO' ? movement.reference : 'No aplica'}
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  toast('Detalle de sincronización', {
                    description:
                      'El detalle de sincronización con Contifico se conectará al backend.',
                  })
                }
                className="inline-flex items-center gap-1 pt-1 font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
              >
                Ver detalle de sincronización
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </section>

          <section>
            <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
              Observaciones
            </p>
            <div className="rounded-md border border-gray-100 px-3 py-2.5 text-[10px] text-gray-600 dark:border-slate-800 dark:text-slate-300">
              {movement.notes || 'Sin observaciones registradas.'}
            </div>
          </section>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-gray-100 px-6 py-3 dark:border-slate-800">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
          {movement.orderNumber && (
            <Button
              size="sm"
              onClick={() =>
                router.push(
                  `/operations/orders/${encodeURIComponent(movement.orderNumber!)}`
                )
              }
              className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              Ver pedido de origen
              <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
