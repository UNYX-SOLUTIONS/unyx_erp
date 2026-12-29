'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Truck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import type {
  Incident,
  IncidentAction,
  IncidentActionType,
} from '../../types/incidents.types';
import {
  buildSuggestedActions,
  computeIncidentTotals,
  DEFAULT_INCIDENT_RESPONSIBLE,
  describeIncidentAction,
  INCIDENT_ACTION_LABEL,
  INCIDENT_ACTION_ORDER,
  INCIDENT_RESPONSIBLES,
  isPlanProjectedResolvable,
  unitLabel,
} from '../../utils/incidents';
import { formatNumericDate } from '../../utils/logistics-format';
import { IncidentContinueDeliverySheet } from './IncidentContinueDeliverySheet';
import { IncidentReplacementSheet } from './IncidentReplacementSheet';
import { IncidentRescheduleSheet } from './IncidentRescheduleSheet';
import { IncidentReturnSheet } from './IncidentReturnSheet';
import { IncidentStatusBadge } from './IncidentStatusBadge';
import {
  IncidentInfoNote,
  IncidentMiniStat,
  IncidentSectionLabel,
} from './IncidentSheetAtoms';

interface Props {
  incident: Incident | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBackToDetail: (incident: Incident) => void;
  onSavePlan: (
    incident: Incident,
    payload: {
      responsible: string;
      observations: string;
      actions: IncidentAction[];
    },
    mode: 'resolve' | 'plan'
  ) => void;
}

const ACTION_ICON: Record<IncidentActionType, typeof Truck> = {
  CONTINUE_DELIVERY: Truck,
  RESCHEDULE: CalendarDays,
  RETURN_TO_WAREHOUSE: RotateCcw,
  REPLACEMENT: RefreshCw,
};

const ACTION_DESCRIPTION: Record<IncidentActionType, string> = {
  CONTINUE_DELIVERY:
    'Permitir la entrega de productos que se encuentren en condiciones adecuadas.',
  RESCHEDULE: 'Establecer una nueva fecha y horario de entrega.',
  RETURN_TO_WAREHOUSE:
    'Gestionar el retorno físico de la mercadería bajo custodia.',
  REPLACEMENT:
    'Gestionar el reemplazo de productos dañados, faltantes o incorrectos.',
};

export function IncidentManageSheet({
  incident,
  open,
  onOpenChange,
  onBackToDetail,
  onSavePlan,
}: Props) {
  const suggestions = useMemo(
    () => (incident ? buildSuggestedActions(incident) : []),
    [incident]
  );
  const totals = useMemo(
    () => (incident ? computeIncidentTotals(incident) : null),
    [incident]
  );

  const [responsible, setResponsible] = useState(DEFAULT_INCIDENT_RESPONSIBLE);
  const [selectedTypes, setSelectedTypes] = useState<IncidentActionType[]>([]);
  const [observations, setObservations] = useState('');
  const [overrides, setOverrides] = useState<
    Partial<Record<IncidentActionType, IncidentAction>>
  >({});
  const [editingType, setEditingType] = useState<IncidentActionType | null>(
    null
  );

  useEffect(() => {
    if (!open || !incident) {
      return;
    }
    const suggested = buildSuggestedActions(incident);
    setResponsible(
      incident.resolution.responsible ?? DEFAULT_INCIDENT_RESPONSIBLE
    );
    setObservations(incident.resolution.observations ?? '');
    setSelectedTypes(
      suggested
        .filter((suggestion) => suggestion.recommended)
        .map((suggestion) => suggestion.type)
    );
    setOverrides({});
    setEditingType(null);
  }, [incident, open]);

  const selectedActions = useMemo(() => {
    if (!incident) {
      return [];
    }
    const suggestionByType = new Map(
      suggestions.map((suggestion) => [suggestion.type, suggestion])
    );
    return INCIDENT_ACTION_ORDER.filter((type) =>
      selectedTypes.includes(type)
    )
      .map(
        (type) =>
          overrides[type] ?? suggestionByType.get(type)?.action ?? null
      )
      .filter((action): action is IncidentAction => Boolean(action));
  }, [incident, overrides, selectedTypes, suggestions]);

  const canResolveNow =
    selectedActions.length > 0 && incident
      ? isPlanProjectedResolvable(incident, selectedActions)
      : false;
  const canSavePlan = selectedActions.length > 0;
  const hasOverrides = Object.keys(overrides).length > 0;

  if (!incident || !totals) {
    return null;
  }

  const toggleType = (type: IncidentActionType) => {
    setSelectedTypes((current) =>
      current.includes(type)
        ? current.filter((item) => item !== type)
        : [...current, type]
    );
  };

  const resetSuggestion = () => {
    setOverrides({});
    setSelectedTypes(
      suggestions
        .filter((suggestion) => suggestion.recommended)
        .map((suggestion) => suggestion.type)
    );
  };

  const renderEditingSheet = () => {
    if (!editingType) {
      return null;
    }
    const suggestion = suggestions.find(
      (candidate) => candidate.type === editingType
    );
    const initialAction = overrides[editingType] ?? suggestion?.action ?? null;
    const incidentForSheet: Incident = {
      ...incident,
      resolution: {
        ...incident.resolution,
        responsible,
        observations,
      },
    };
    const commonProps = {
      incident: incidentForSheet,
      initialAction,
      open: true,
      onOpenChange: (next: boolean) => {
        if (!next) {
          setEditingType(null);
        }
      },
      onBack: () => setEditingType(null),
      onConfirm: (action: IncidentAction) => {
        setOverrides((current) => ({
          ...current,
          [action.type]: action,
        }));
        setEditingType(null);
      },
    };
    const key = `${incident.id}-${editingType}`;
    if (editingType === 'CONTINUE_DELIVERY') {
      return <IncidentContinueDeliverySheet key={key} {...commonProps} />;
    }
    if (editingType === 'RESCHEDULE') {
      return <IncidentRescheduleSheet key={key} {...commonProps} />;
    }
    if (editingType === 'RETURN_TO_WAREHOUSE') {
      return <IncidentReturnSheet key={key} {...commonProps} />;
    }
    return <IncidentReplacementSheet key={key} {...commonProps} />;
  };

  const compositionTotal = Math.max(1, totals.unaffected + totals.affected);
  const unaffectedPercent = (totals.unaffected / compositionTotal) * 100;
  const affectedPercent = (totals.affected / compositionTotal) * 100;

  return (
    <>
      <Sheet
        open={open && editingType === null}
        onOpenChange={onOpenChange}
      >
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl"
        >
          <SheetHeader className="border-b border-gray-100 px-6 py-5 dark:border-slate-800">
            <div className="flex items-center gap-2.5 pr-8">
              <SheetTitle className="text-xl">Resolver incidencia</SheetTitle>
              <IncidentStatusBadge status={incident.status} />
            </div>
            <SheetDescription className="text-xs">
              {incident.code} · {incident.dispatchCode} ·{' '}
              {incident.orderCode}
            </SheetDescription>
          </SheetHeader>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 pb-5 pt-5">
            <section className="rounded-lg border border-gray-200 p-4 dark:border-slate-700">
              <div className="flex items-center justify-between gap-2">
                <IncidentSectionLabel>Resumen de la incidencia</IncidentSectionLabel>
                <button
                  type="button"
                  onClick={() => onBackToDetail(incident)}
                  className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  Ver expediente
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3">
                <div>
                  <p className="text-xs text-gray-400 dark:text-slate-500">
                    Cliente
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-gray-800 dark:text-slate-200">
                    {incident.client.name}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-400 dark:text-slate-500">
                    Motivo
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-gray-800 dark:text-slate-200">
                    {incident.motive}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-400 dark:text-slate-500">
                    Reportado por
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-gray-800 dark:text-slate-200">
                    {incident.reportedBy}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-400 dark:text-slate-500">
                    Fecha
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-gray-800 dark:text-slate-200">
                    {formatNumericDate(incident.date)} — {incident.time}
                  </p>
                </div>
              </div>
              <div className="mt-3 rounded-md border border-gray-200 bg-gray-50/70 px-4 py-2.5 text-sm italic text-gray-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
                “{incident.description}”
              </div>
            </section>

            <section>
              <IncidentSectionLabel>
                Estado actual de la mercadería
              </IncidentSectionLabel>
              <div className="mt-3 grid grid-cols-4 gap-3">
                <IncidentMiniStat
                  label="Bajo custodia"
                  value={unitLabel(totals.custodyUnderTransporter)}
                />
                <IncidentMiniStat
                  label="Sin afectación"
                  value={unitLabel(totals.unaffected)}
                />
                <IncidentMiniStat
                  label="Afectadas"
                  value={unitLabel(totals.affected)}
                  tone={totals.affected > 0 ? 'danger' : 'default'}
                />
                <IncidentMiniStat
                  label="Entregadas"
                  value={unitLabel(totals.deliveredToClient)}
                />
              </div>
              <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
                <span
                  className="h-full bg-emerald-500"
                  style={{ width: `${unaffectedPercent}%` }}
                />
                <span
                  className="h-full bg-red-500"
                  style={{ width: `${affectedPercent}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-gray-500 dark:text-slate-400">
                Custodia actual: {incident.custody.responsible} —{' '}
                {incident.custody.vehicle}
              </p>
            </section>

            <section>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <IncidentSectionLabel>
                  Acciones sugeridas
                </IncidentSectionLabel>
                {hasOverrides && (
                  <button
                    type="button"
                    onClick={resetSuggestion}
                    className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                  >
                    Restablecer sugerencia
                  </button>
                )}
              </div>
              <p className="mt-1.5 text-sm text-gray-500 dark:text-slate-400">
                Ya sugerimos las acciones según el motivo de la incidencia.
                Puedes quitar acciones o ajustar sus detalles antes de
                continuar.
              </p>

              <div className="mt-3 space-y-3">
                {suggestions.map((suggestion) => {
                  const Icon = ACTION_ICON[suggestion.type];
                  const selected = selectedTypes.includes(suggestion.type);
                  const override = overrides[suggestion.type];
                  const currentAction =
                    override ?? suggestion.action;
                  return (
                    <div
                      key={suggestion.type}
                      className={cn(
                        'rounded-lg border p-4 transition-colors',
                        selected
                          ? 'border-blue-300 bg-blue-50/40 dark:border-blue-500/50 dark:bg-blue-500/10'
                          : 'border-gray-200 dark:border-slate-700'
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleType(suggestion.type)}
                          className="mt-1 h-4 w-4 shrink-0 rounded border-gray-300 accent-blue-600"
                        />
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                              {INCIDENT_ACTION_LABEL[suggestion.type]}
                            </p>
                            {suggestion.recommended && (
                              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium leading-none text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                                Sugerida
                              </span>
                            )}
                            {override && (
                              <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium leading-none text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                                Ajustada
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-sm text-gray-600 dark:text-slate-300">
                            {selected
                              ? describeIncidentAction(
                                  incident,
                                  currentAction
                                )
                              : ACTION_DESCRIPTION[suggestion.type]}
                          </p>
                          {selected && (
                            <div className="mt-2 flex flex-wrap items-center gap-4">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingType(suggestion.type)
                                }
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                              >
                                <SlidersHorizontal className="h-3.5 w-3.5" />
                                Ajustar
                              </button>
                              {override && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOverrides((current) => {
                                      const next = { ...current };
                                      delete next[suggestion.type];
                                      return next;
                                    })
                                  }
                                  className="text-xs font-medium text-gray-500 hover:underline dark:text-slate-400"
                                >
                                  Restablecer
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label
                  htmlFor="incident-resolution-responsible"
                  className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400"
                >
                  Responsable de resolución
                </label>
                <select
                  id="incident-resolution-responsible"
                  value={responsible}
                  onChange={(event) => setResponsible(event.target.value)}
                  className="mt-2 h-10 w-full rounded-md border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {INCIDENT_RESPONSIBLES.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="incident-management-observations"
                  className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400"
                >
                  Observaciones
                </label>
                <textarea
                  id="incident-management-observations"
                  value={observations}
                  onChange={(event) => setObservations(event.target.value)}
                  rows={2}
                  placeholder="Notas opcionales para el historial de la incidencia..."
                  className="mt-2 w-full resize-none rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                />
              </div>
            </section>

            {selectedActions.length === 0 ? (
              <IncidentInfoNote
                tone="warning"
                icon={<AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
              >
                Selecciona al menos una acción para resolver la incidencia.
              </IncidentInfoNote>
            ) : canResolveNow ? (
              <IncidentInfoNote tone="success">
                <span className="font-semibold">Resolución lista: </span>
                {selectedActions
                  .map((action) =>
                    describeIncidentAction(incident, action)
                  )
                  .join(' · ')}
                . Al confirmar, la incidencia quedará resuelta.
              </IncidentInfoNote>
            ) : (
              <IncidentInfoNote
                tone="warning"
                icon={<AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
              >
                Las acciones seleccionadas no cubren toda la mercadería de la
                incidencia. Completa las acciones sugeridas para resolverla
                ahora o guarda el plan para seguimiento.
              </IncidentInfoNote>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-6 py-4 dark:border-slate-800">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-9 text-sm"
            >
              Cancelar
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!canSavePlan}
                onClick={() =>
                  onSavePlan(
                    incident,
                    {
                      responsible,
                      observations,
                      actions: selectedActions,
                    },
                    'plan'
                  )
                }
                title="Crear el plan y ejecutar las acciones paso a paso desde el seguimiento"
                className="h-9 text-sm"
              >
                Solo planificar
              </Button>
              <Button
                size="sm"
                disabled={!canResolveNow}
                onClick={() =>
                  onSavePlan(
                    incident,
                    {
                      responsible,
                      observations,
                      actions: selectedActions,
                    },
                    'resolve'
                  )
                }
                className="h-9 bg-blue-600 px-4 text-sm text-gray-50 hover:bg-blue-700 disabled:opacity-50 dark:text-slate-100"
              >
                Resolver ahora
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
      {renderEditingSheet()}
    </>
  );
}
