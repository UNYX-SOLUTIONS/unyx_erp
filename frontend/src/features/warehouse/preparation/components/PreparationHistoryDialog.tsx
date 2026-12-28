// frontend/src/features/warehouse/preparation/components/PreparationHistoryDialog.tsx

'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  MapPin,
  PackageCheck,
  PlayCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from '@/components/ui/dialog';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type {
  PreparationOrder,
  PreparationOrderItem,
} from '../types/preparation.types';
import {
  formatSpanishDateHeading,
  formatTimeHHmm,
  getSpanishDateKey,
  type PickingActivityEvent,
  type PickingActivityKind,
  type PickingLocationBreakdownRow,
} from '../utils/preparation-activity';

type ActivityFilter = 'all' | PickingActivityKind;

interface PreparationHistoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: PreparationOrder;
  warehouseDisplay: string;
  item: PreparationOrderItem | null;
  breakdownRows: PickingLocationBreakdownRow[];
  recordedEvents: PickingActivityEvent[];
}

function resolveStatusBadge(item: PreparationOrderItem): {
  label: string;
  className: string;
} {
  const required = Math.max(0, item.authorizedQuantity);
  const prepared = Math.max(0, item.preparedQuantity ?? 0);
  const missing = Math.max(0, item.missingQuantity ?? 0);

  if (required > 0 && prepared >= required) {
    return {
      label: 'Completado',
      className:
        'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300',
    };
  }
  if (missing > 0) {
    return {
      label: 'Con incidencia',
      className:
        'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
    };
  }
  if (prepared > 0) {
    return {
      label: 'En preparación',
      className:
        'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300',
    };
  }
  return {
    label: 'Pendiente',
    className:
      'border-gray-200 bg-gray-100 text-gray-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  };
}

export function PreparationHistoryDialog({
  open,
  onOpenChange,
  order,
  warehouseDisplay,
  item,
  breakdownRows,
  recordedEvents,
}: PreparationHistoryDialogProps) {
  const [filter, setFilter] = useState<ActivityFilter>('all');

  useEffect(() => {
    if (open) {
      setFilter('all');
    }
  }, [open, item?.itemId, item?.id]);

  const timelineEvents = useMemo<PickingActivityEvent[]>(() => {
    if (!item) return [];

    const responsible = order.responsibleName ?? 'Sin asignar';
    const baseDate = new Date(order.authorizedAt);
    const validBaseMs = Number.isNaN(baseDate.getTime())
      ? Date.now()
      : baseDate.getTime();

    const startedEvent: PickingActivityEvent = {
      id: `base-started-${item.id ?? item.itemId}`,
      kind: 'STARTED',
      timestamp: new Date(validBaseMs).toISOString(),
      responsible,
    };

    const assignments = breakdownRows.map((row) => ({
      code: row.code,
      units: row.assigned,
    }));
    const totalAssigned = assignments.reduce((sum, entry) => sum + entry.units, 0);

    const locationsEvent: PickingActivityEvent = {
      id: `base-locations-${item.id ?? item.itemId}`,
      kind: 'LOCATIONS',
      timestamp: new Date(validBaseMs + 60_000).toISOString(),
      responsible,
      assignments,
      totalAssigned,
    };

    const merged = [...recordedEvents, locationsEvent, startedEvent];

    const filtered =
      filter === 'all' ? merged : merged.filter((event) => event.kind === filter);

    return filtered.sort((a, b) => {
      const aTime = new Date(a.timestamp).getTime();
      const bTime = new Date(b.timestamp).getTime();
      return (Number.isNaN(bTime) ? 0 : bTime) - (Number.isNaN(aTime) ? 0 : aTime);
    });
  }, [breakdownRows, filter, item, order.authorizedAt, order.responsibleName, recordedEvents]);

  const groupedEvents = useMemo(() => {
    const groups: Array<{
      dateKey: string;
      heading: string;
      events: PickingActivityEvent[];
    }> = [];
    const byKey = new Map<string, PickingActivityEvent[]>();

    for (const event of timelineEvents) {
      const dateKey = getSpanishDateKey(event.timestamp);
      const existing = byKey.get(dateKey);
      if (existing) {
        existing.push(event);
      } else {
        const list = [event];
        byKey.set(dateKey, list);
        groups.push({
          dateKey,
          heading: formatSpanishDateHeading(event.timestamp),
          events: list,
        });
      }
    }

    return groups;
  }, [timelineEvents]);

  const required = Math.max(0, item?.authorizedQuantity ?? 0);
  const prepared = Math.max(0, item?.preparedQuantity ?? 0);
  const statusBadge = item ? resolveStatusBadge(item) : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-2xl">
        {/* Header (sin X duplicada; DialogContent ya renderiza su botón de cierre) */}
        <div className="border-b border-gray-100 px-6 py-4 pr-12 dark:border-slate-800">
          <DialogTitle className="text-base font-semibold text-gray-900 dark:text-slate-100">
            Historial de preparación
          </DialogTitle>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
            Orden {order.code} · {warehouseDisplay}
          </p>
        </div>

        {item && (
          <div className="space-y-5 px-6 py-5">
            {/* Product summary card */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50/60 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/50">
              <div className="flex min-w-0 items-center gap-3">
                <ProductThumbnail
                  src={item.imageUrl}
                  alt={item.productName}
                  size="sm"
                  className="rounded-lg border border-gray-200 bg-white dark:border-slate-700"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold uppercase tracking-wide text-gray-900 dark:text-slate-100">
                    {item.productName}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-gray-500 dark:text-slate-400">
                    SKU: {item.variantSku || 'Sin SKU'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <span className="text-gray-500 dark:text-slate-400">
                  Unidades preparadas:{' '}
                  <span className="font-semibold text-gray-900 dark:text-slate-100">
                    {prepared}/{required} uds.
                  </span>
                </span>
                {statusBadge && (
                  <span
                    className={cn(
                      'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
                      statusBadge.className
                    )}
                  >
                    {statusBadge.label}
                  </span>
                )}
              </div>
            </div>

            {/* Filter Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                Actividad del producto
              </h3>
              <Select
                value={filter}
                onValueChange={(value) => setFilter(value as ActivityFilter)}
              >
                <SelectTrigger className="h-9 w-48 rounded-lg text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas las actividades</SelectItem>
                  <SelectItem value="INCIDENT">Incidencias</SelectItem>
                  <SelectItem value="PREPARED">Unidades preparadas</SelectItem>
                  <SelectItem value="LOCATIONS">Ubicaciones asignadas</SelectItem>
                  <SelectItem value="STARTED">Inicio de preparación</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Vertical Timeline */}
            <div className="max-h-[420px] space-y-5 overflow-y-auto pr-1">
              {groupedEvents.length === 0 ? (
                <div className="rounded-xl border border-dashed border-gray-200 px-4 py-10 text-center text-xs text-gray-500 dark:border-slate-700 dark:text-slate-400">
                  No hay actividades registradas para este filtro.
                </div>
              ) : (
                groupedEvents.map((group) => (
                  <div key={group.dateKey} className="space-y-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                      {group.heading}
                    </p>

                    <div className="relative space-y-5 pl-7 before:absolute before:bottom-2 before:left-[9px] before:top-2 before:w-px before:bg-gray-200 dark:before:bg-slate-700">
                      {group.events.map((event) => {
                        const time = formatTimeHHmm(event.timestamp);

                        if (event.kind === 'INCIDENT') {
                          return (
                            <div key={event.id} className="relative">
                              <span className="absolute -left-7 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-amber-500 dark:bg-slate-900">
                                <AlertTriangle className="h-4 w-4" />
                              </span>
                              <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                                {time} — Incidencia reportada
                              </p>
                              <p className="mt-1 text-xs leading-relaxed text-gray-600 dark:text-slate-300">
                                {[
                                  event.incidentCode ? `Código: ${event.incidentCode}` : '',
                                  event.incidentType ? `Tipo: ${event.incidentType}` : '',
                                  event.affectedUnits !== undefined
                                    ? `Unidades afectadas: ${event.affectedUnits}`
                                    : '',
                                  event.locationCode ? `Ubicación: ${event.locationCode}` : '',
                                  `Responsable: ${event.responsible}`,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                              {event.description && (
                                <p className="mt-0.5 text-xs text-gray-600 dark:text-slate-300">
                                  Descripción: {event.description}
                                </p>
                              )}
                              {event.evidenceNames && event.evidenceNames.length > 0 && (
                                <p className="mt-0.5 text-[11px] text-gray-500 dark:text-slate-400">
                                  Evidencias adjuntas: {event.evidenceNames.join(', ')}
                                </p>
                              )}
                              <p className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                                Estado: {event.incidentStatus ?? 'Pendiente de resolución'}
                              </p>
                            </div>
                          );
                        }

                        if (event.kind === 'PREPARED') {
                          return (
                            <div key={event.id} className="relative">
                              <span className="absolute -left-7 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-emerald-600 dark:bg-slate-900 dark:text-emerald-400">
                                <PackageCheck className="h-4 w-4" />
                              </span>
                              <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                                {time} — Unidades preparadas
                              </p>
                              <p className="mt-1 text-xs leading-relaxed text-gray-600 dark:text-slate-300">
                                {[
                                  `Cantidad registrada: ${event.registeredUnits ?? 0} ${
                                    (event.registeredUnits ?? 0) === 1
                                      ? 'unidad'
                                      : 'unidades'
                                  }`,
                                  event.locationCode ? `Ubicación: ${event.locationCode}` : '',
                                  event.accumulatedPrepared !== undefined &&
                                  event.totalRequired !== undefined
                                    ? `Acumulado: ${event.accumulatedPrepared}/${event.totalRequired} uds.`
                                    : '',
                                  `Responsable: ${event.responsible}`,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            </div>
                          );
                        }

                        if (event.kind === 'LOCATIONS') {
                          const parts = (event.assignments ?? []).map(
                            (entry) =>
                              `${entry.code}: ${entry.units} ${
                                entry.units === 1 ? 'unidad' : 'unidades'
                              }`
                          );
                          if (event.totalAssigned !== undefined) {
                            parts.push(
                              `Total asignado: ${event.totalAssigned} ${
                                event.totalAssigned === 1 ? 'unidad' : 'unidades'
                              }`
                            );
                          }
                          return (
                            <div key={event.id} className="relative">
                              <span className="absolute -left-7 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-blue-600 dark:bg-slate-900 dark:text-blue-400">
                                <MapPin className="h-4 w-4" />
                              </span>
                              <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                                {time} — Ubicaciones asignadas
                              </p>
                              <p className="mt-1 text-xs leading-relaxed text-gray-600 dark:text-slate-300">
                                {parts.join(' · ') || 'Sin ubicaciones asignadas'}
                              </p>
                            </div>
                          );
                        }

                        return (
                          <div key={event.id} className="relative">
                            <span className="absolute -left-7 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-gray-500 dark:bg-slate-900 dark:text-slate-400">
                              <PlayCircle className="h-4 w-4" />
                            </span>
                            <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                              {time} — Inicio de preparación
                            </p>
                            <p className="mt-1 text-xs text-gray-600 dark:text-slate-300">
                              Responsable: {event.responsible}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-gray-100 bg-white px-6 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="h-9 rounded-lg px-4 text-xs font-medium"
          >
            Cerrar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
