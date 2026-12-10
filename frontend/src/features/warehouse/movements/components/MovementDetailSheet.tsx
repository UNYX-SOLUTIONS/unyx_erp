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
  RESERVATION: 'bg-blue-50 text-blue-600 border-blue-100',
  AUTHORIZATION: 'bg-blue-50 text-blue-600 border-blue-100',
  TRANSFER: 'bg-slate-50 text-slate-600 border-slate-200',
  IN: 'bg-emerald-50 text-emerald-600 border-emerald-100',
  OUT: 'bg-red-50 text-red-600 border-red-100',
  BLOCK: 'bg-red-50 text-red-600 border-red-100',
  RELEASE: 'bg-emerald-50 text-emerald-600 border-emerald-100',
  ADJUSTMENT: 'bg-amber-50 text-amber-600 border-amber-100',
};

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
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

  if (!movement) return null;

  // Helper para renderizar el color del número según el cambio
  const renderImpactNumber = (before: number, after: number) => {
    if (before === after) {
      return <span className="text-slate-500">{numberFormatter.format(after)}</span>;
    }
    // Si cambió, lo pintamos de azul (o rojo si bajó)
    const isIncrease = after > before;
    return (
      <span className={cn('font-medium', isIncrease ? 'text-blue-600' : 'text-red-600')}>
        {numberFormatter.format(after)}
      </span>
    );
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" showClose={false} className="w-full p-0 flex flex-col bg-slate-50 sm:max-w-2xl lg:max-w-3xl">
        <SheetTitle className="sr-only">Detalle del movimiento {movement.code}</SheetTitle>

        {/* HEADER */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-6 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-slate-900">
                {movement.code}
              </h2>
              <span className={cn('rounded-full border px-2 py-0.5 text-[10px] font-medium', KIND_CLASSES[movement.kind])}>
                {KIND_LABELS[movement.kind]}
              </span>
            </div>
            <p className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
              Fecha: {formatDateTime(movement.occurredAt)}
              <span className="h-1 w-1 rounded-full bg-slate-300" />
              <span className={cn(
                'inline-flex items-center gap-1',
                movement.syncStatus === 'CONTIFICO' ? 'text-emerald-600' : 'text-slate-500'
              )}>
                <span className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  movement.syncStatus === 'CONTIFICO' ? 'bg-emerald-500' : 'bg-slate-400'
                )} />
                {movement.syncStatus === 'CONTIFICO' ? 'Sincronizado con Contifico' : 'Solo ERP'}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* BODY */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* PRODUCTO */}
          <section>
            <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Producto
            </h3>
            <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded bg-slate-50 border border-slate-100">
                {movement.imageUrl ? (
                  <span className="h-full w-full bg-cover bg-center" style={{ backgroundImage: `url("${movement.imageUrl}")` }} />
                ) : (
                  <Package className="h-5 w-5 text-slate-300" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {movement.productName} {movement.variantName}
                </p>
                <p className="text-[11px] text-slate-500">
                  SKU: {movement.variantSku} · Categoría: {movement.category ?? 'Sin categoría'}
                </p>
                <p className="text-[11px] text-slate-500">
                  Bodega: {movement.warehouseName} {movement.warehouseCode ? `— ${movement.warehouseCode}` : ''}
                </p>
              </div>
            </div>
          </section>

          {/* INFO DEL MOVIMIENTO */}
          <section>
            <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Información del movimiento
            </h3>
            <div className="grid grid-cols-2 gap-y-3 rounded-lg border border-slate-200 bg-white p-4 text-[11px]">
              <div>
                <p className="text-slate-500">Tipo</p>
                <p className="mt-0.5 font-medium text-slate-900">{KIND_LABELS[movement.kind]}</p>
              </div>
              <div>
                <p className="text-slate-500">Cantidad</p>
                <p className="mt-0.5 font-semibold text-slate-900">{numberFormatter.format(movement.quantity)} unidades</p>
              </div>
              <div>
                <p className="text-slate-500">Responsable</p>
                <p className="mt-0.5 font-medium text-slate-900">{movement.responsible}</p>
              </div>
              <div>
                <p className="text-slate-500">Referencia</p>
                <p className="mt-0.5 font-medium text-blue-600">{movement.reference}</p>
              </div>
              <div className="col-span-2">
                <p className="text-slate-500">Origen</p>
                <p className="mt-0.5 font-medium text-slate-900">{movement.origin}</p>
              </div>
            </div>
          </section>

          {/* IMPACTO EN INVENTARIO */}
          <section>
            <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Impacto en el inventario
            </h3>
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <table className="w-full text-[11px]">
                <thead className="border-b border-slate-100">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-medium text-slate-500">Concepto</th>
                    <th className="px-4 py-2.5 text-right font-medium text-slate-500">Antes</th>
                    <th className="px-4 py-2.5 text-right font-medium text-slate-500">Después</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[
                    { label: 'Stock físico', before: movement.impact.physicalBefore, after: movement.impact.physicalAfter },
                    { label: 'Reservado', before: movement.impact.reservedBefore, after: movement.impact.reservedAfter },
                    { label: 'No disponible', before: movement.impact.unavailableBefore, after: movement.impact.unavailableAfter },
                    { label: 'Disponible', before: movement.impact.availableBefore, after: movement.impact.availableAfter },
                  ].map((row) => (
                    <tr key={row.label}>
                      <td className="px-4 py-3 text-slate-600">{row.label}</td>
                      <td className="px-4 py-3 text-right text-slate-500">{numberFormatter.format(row.before)}</td>
                      <td className="px-4 py-3 text-right">{renderImpactNumber(row.before, row.after)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* SINCRONIZACIÓN CON CONTIFICO */}
          <section>
            <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Sincronización con Contifico
            </h3>
            <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-4 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-500">Estado</span>
                <span className={cn(
                  'inline-flex items-center gap-1 font-medium',
                  movement.syncStatus === 'CONTIFICO' ? 'text-emerald-600' : 'text-slate-500'
                )}>
                  {movement.syncStatus === 'CONTIFICO' ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                  {movement.syncStatus === 'CONTIFICO' ? 'Sincronizado' : 'Solo ERP'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Fecha de sincronización</span>
                <span className="text-slate-700">{formatDateTime(movement.occurredAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Referencia externa</span>
                <span className="text-slate-700">{movement.syncStatus === 'CONTIFICO' ? movement.reference : 'No aplica'}</span>
              </div>
              <button
                type="button"
                onClick={() => toast('Detalle de sincronización', { description: 'Se conectará al backend.' })}
                className="inline-flex items-center gap-1 pt-2 font-medium text-blue-600 hover:text-blue-700"
              >
                Ver detalle de sincronización
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </section>

          {/* OBSERVACIONES */}
          <section>
            <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Observaciones
            </h3>
            <div className="rounded-lg border border-slate-200 bg-white p-3 text-[11px] text-slate-600">
              {movement.notes || 'Sin observaciones registradas.'}
            </div>
          </section>
        </div>

        {/* FOOTER */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-white px-6 py-4">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-8 text-xs font-medium">
            Cerrar
          </Button>
          {movement.orderNumber && (
            <Button
              size="sm"
              onClick={() => router.push(`/operations/orders/${encodeURIComponent(movement.orderNumber!)}`)}
              className="h-8 gap-1.5 bg-blue-600 text-xs font-medium text-white hover:bg-blue-700"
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