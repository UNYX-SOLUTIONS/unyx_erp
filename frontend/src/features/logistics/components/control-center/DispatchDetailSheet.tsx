// frontend/src/features/logistics/components/control-center/DispatchDetailSheet.tsx

'use client';

import { useEffect, useState, type ReactNode } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  FileText,
  History,
  MapPin,
  MessageCircle,
  Package,
  Phone,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import type { Dispatch } from '../../types/logistics.types';
import { formatLongDate } from '../../utils/logistics-format';
import { DispatchStatusBadge } from './DispatchStatusBadge';

interface Props {
  dispatch: Dispatch | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onViewFull?: (dispatch: Dispatch) => void;
  onViewRoute?: (dispatch: Dispatch) => void;
}

const ACTIVITY_DOT: Record<string, string> = {
  neutral: 'bg-gray-400',
  info: 'bg-blue-500',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
};

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
      {children}
    </p>
  );
}

export function DispatchDetailSheet({
  dispatch,
  open,
  onOpenChange,
  onViewFull,
  onViewRoute,
}: Props) {
  const [showActivity, setShowActivity] = useState(false);

  useEffect(() => {
    setShowActivity(false);
  }, [dispatch?.id]);

  const totalProductUnits =
    dispatch?.products.reduce((sum, product) => sum + product.quantity, 0) ??
    0;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full gap-0 p-0 sm:max-w-md md:max-w-lg lg:max-w-xl"
        aria-describedby={undefined}
      >
        {dispatch && (
          <>
            <SheetHeader className="border-b border-gray-100 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2 pr-6">
                <SheetTitle className="text-base">{dispatch.code}</SheetTitle>
                <DispatchStatusBadge status={dispatch.status} />
              </div>
              <SheetDescription className="text-[10px]">
                {dispatch.orderNumber} · {dispatch.orderCode}
              </SheetDescription>
            </SheetHeader>

            <div className="min-h-0 flex-1 overflow-y-auto px-5">
              <section className="border-b border-gray-100 py-4 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <SectionLabel>Información del cliente</SectionLabel>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        toast('Llamar al cliente', {
                          description: `${dispatch.clientName} · ${dispatch.phone}`,
                        })
                      }
                      aria-label="Llamar al cliente"
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-gray-200 text-gray-500 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                    >
                      <Phone className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        toast('WhatsApp', {
                          description: `Abrir conversación con ${dispatch.clientName}`,
                        })
                      }
                      aria-label="Abrir WhatsApp"
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-emerald-200 bg-emerald-50/60 text-emerald-600 hover:bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                    >
                      <MessageCircle className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                <p className="mt-2 text-xs font-semibold text-gray-900 dark:text-slate-100">
                  {dispatch.clientName}
                </p>
                <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                  Teléfono: {dispatch.phone}
                </p>
              </section>

              <section className="border-b border-gray-100 py-4 dark:border-slate-800">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <SectionLabel>Ubicación de entrega</SectionLabel>
                    <p className="mt-2 text-xs font-semibold text-gray-900 dark:text-slate-100">
                      {dispatch.deliveryCity}
                    </p>
                    <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                      {dispatch.addressLine}
                    </p>
                    <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                      Referencia: {dispatch.addressReference}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      toast('Ubicación de entrega', {
                        description: dispatch.addressLine,
                      })
                    }
                    aria-label="Ver ubicación"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-gray-200 text-gray-500 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                  >
                    <MapPin className="h-3 w-3" />
                  </button>
                </div>
              </section>

              <section className="border-b border-gray-100 py-4 dark:border-slate-800">
                <SectionLabel>Programación de entrega</SectionLabel>
                <p className="mt-2 text-[10px] text-gray-600 dark:text-slate-300">
                  Fecha:{' '}
                  <span className="font-medium text-gray-800 dark:text-slate-200">
                    {formatLongDate(dispatch.date)}
                  </span>
                </p>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[10px] text-gray-500 dark:text-slate-400">
                      Horario previsto
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-gray-900 dark:text-slate-100">
                      {dispatch.timeWindow ?? 'Por definir'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-gray-500 dark:text-slate-400">
                      Llegada estimada
                    </p>
                    <p
                      className={cn(
                        'mt-0.5 text-xs font-semibold',
                        dispatch.estimatedArrival
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-gray-900 dark:text-slate-100'
                      )}
                    >
                      {dispatch.estimatedArrival ?? '—'}
                    </p>
                  </div>
                </div>
                {dispatch.delayMinutes ? (
                  <p className="mt-2 inline-flex items-center gap-1 text-[10px] font-medium text-amber-600 dark:text-amber-300">
                    <Clock className="h-3 w-3" />
                    Atrasado {dispatch.delayMinutes} minutos
                  </p>
                ) : null}
              </section>

              <section className="border-b border-gray-100 py-4 dark:border-slate-800">
                <SectionLabel>Productos a entregar</SectionLabel>
                <div className="mt-2 divide-y divide-gray-100 dark:divide-slate-800">
                  {dispatch.products.map((product) => (
                    <div
                      key={product.id}
                      className="flex items-center gap-2.5 py-2.5"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-gray-200 bg-gray-50 text-gray-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
                        <Package className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-gray-900 dark:text-slate-100">
                          {product.name}
                        </p>
                        <p className="text-[9px] text-gray-500 dark:text-slate-400">
                          {product.sku}
                        </p>
                      </div>
                      <span className="text-[10px] font-medium text-gray-700 dark:text-slate-300">
                        {product.quantity} unidades
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between text-[10px] text-gray-500 dark:text-slate-400">
                  <span>
                    {dispatch.products.length}{' '}
                    {dispatch.products.length === 1 ? 'variante' : 'variantes'}
                  </span>
                  <span>{totalProductUnits} unidades</span>
                </div>
              </section>

              <section className="border-b border-gray-100 py-4 dark:border-slate-800">
                <SectionLabel>Documentos</SectionLabel>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
                  {dispatch.documents.map((document) => {
                    const Icon =
                      document.id === 'order' ? ClipboardList : FileText;
                    return (
                      <button
                        key={document.id}
                        type="button"
                        onClick={() =>
                          toast(document.label, {
                            description: `${dispatch.code} · ${document.label}`,
                          })
                        }
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        <Icon className="h-3 w-3" />
                        {document.label}
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="py-3">
                <button
                  type="button"
                  onClick={() => setShowActivity((value) => !value)}
                  className="flex w-full items-center justify-between gap-2 py-1 text-left"
                >
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-gray-700 dark:text-slate-300">
                    <History className="h-3.5 w-3.5 text-gray-400" />
                    Historial de actividad
                    <span className="text-[10px] font-normal text-gray-400 dark:text-slate-500">
                      · {dispatch.activity.length} eventos
                    </span>
                  </span>
                  {showActivity ? (
                    <ChevronUp className="h-3.5 w-3.5 text-gray-400" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
                  )}
                </button>

                {showActivity && (
                  <ul className="mt-2 space-y-2.5">
                    {dispatch.activity.map((entry) => (
                      <li key={entry.id} className="flex gap-2">
                        <span
                          className={cn(
                            'mt-1 h-1.5 w-1.5 shrink-0 rounded-full',
                            ACTIVITY_DOT[entry.tone] ?? 'bg-gray-400'
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-start justify-between gap-x-2">
                            <p className="text-[10px] font-medium text-gray-800 dark:text-slate-200">
                              {entry.title}
                            </p>
                            <span className="whitespace-nowrap text-[9px] text-gray-400 dark:text-slate-500">
                              {entry.at}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                            {entry.description}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-gray-100 px-5 py-3 dark:border-slate-800">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onViewFull?.(dispatch)}
                className="h-8 text-xs"
              >
                Ver detalle completo
              </Button>
              <Button
                size="sm"
                onClick={() => onViewRoute?.(dispatch)}
                className="h-8 bg-blue-600 text-xs text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                Ver ruta activa
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
