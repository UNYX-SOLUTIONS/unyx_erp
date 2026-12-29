'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { MOCK_ROUTES } from '../../data/control-center.mock';
import type { CustodyOption } from '../../types/logistics.types';
import type { Incident, IncidentAction } from '../../types/incidents.types';
import {
  addMinutesToTime,
  formatNumericDate,
} from '../../utils/logistics-format';
import {
  computeIncidentTotals,
  getReprogrammableQuantity,
  INCIDENT_TEAMS,
  isDeliveryFailureMotive,
  unitLabel,
} from '../../utils/incidents';
import { IncidentStatusBadge } from './IncidentStatusBadge';
import {
  IncidentInfoNote,
  IncidentMiniStat,
  IncidentProductAvatar,
  IncidentQuantityInput,
  IncidentSectionLabel,
  IncidentSummaryGrid,
} from './IncidentSheetAtoms';

interface Props {
  incident: Incident;
  initialAction?: IncidentAction | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBack: () => void;
  onConfirm: (action: IncidentAction) => void;
}

type Step = 'goods' | 'schedule';

const CUSTODY_OPTIONS: Array<{ value: CustodyOption; label: string }> = [
  {
    value: 'keep',
    label: 'Mantener custodia con el equipo actual',
  },
  {
    value: 'return',
    label: 'Devolver mercadería a bodega',
  },
  {
    value: 'transfer',
    label: 'Transferir custodia a otro equipo',
  },
];

export function IncidentRescheduleSheet({
  incident,
  initialAction,
  open,
  onOpenChange,
  onBack,
  onConfirm,
}: Props) {
  const totals = useMemo(() => computeIncidentTotals(incident), [incident]);
  const deliveryFailure = isDeliveryFailureMotive(incident.motive);
  const [step, setStep] = useState<Step>('goods');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [newDate, setNewDate] = useState(incident.date);
  const [timeFrom, setTimeFrom] = useState('10:00');
  const [timeTo, setTimeTo] = useState('11:00');
  const [teamId, setTeamId] = useState(incident.team.id);
  const [routeId, setRouteId] = useState<string | null>(null);
  const [custodyOption, setCustodyOption] = useState<CustodyOption>('keep');
  const [scheduleObservations, setScheduleObservations] = useState('');

  useEffect(() => {
    if (!open) {
      return;
    }
    setStep('goods');
    const savedQuantities = new Map(
      (initialAction?.quantities ?? []).map((item) => [
        item.productId,
        item.quantity,
      ])
    );
    const nextQuantities: Record<string, number> = {};
    for (const product of incident.products) {
      const max = getReprogrammableQuantity(incident, product);
      const saved = savedQuantities.get(product.id);
      nextQuantities[product.id] = Math.max(
        0,
        Math.min(max, saved ?? max)
      );
    }
    setQuantities(nextQuantities);
    const from =
      initialAction?.timeFrom ?? addMinutesToTime(incident.time, -15);
    const to =
      initialAction?.timeTo ?? addMinutesToTime(from, 30);
    const nextDate = initialAction?.newDate ?? incident.date;
    const nextTeamId = initialAction?.teamId ?? incident.team.id;
    setNewDate(nextDate);
    setTimeFrom(from);
    setTimeTo(to);
    setTeamId(nextTeamId);
    const routeCode = initialAction?.routeCode ?? null;
    const matchingRoute =
      MOCK_ROUTES.find((route) =>
        initialAction
          ? route.code === routeCode &&
            route.date === nextDate &&
            route.warehouseCode === incident.warehouse.code &&
            route.teamId === nextTeamId
          : route.date === nextDate &&
            route.warehouseCode === incident.warehouse.code &&
            route.teamId === nextTeamId
      ) ?? null;
    setRouteId(matchingRoute?.id ?? null);
    setCustodyOption(initialAction?.custodyOption ?? 'keep');
    setScheduleObservations(initialAction?.observations ?? '');
  }, [incident, initialAction, open]);

  const custodyTotal = totals.underCustodyInitial;
  const reprogrammedTotal = incident.products.reduce((sum, product) => {
    const value = Math.max(
      0,
      Math.min(
        getReprogrammableQuantity(incident, product),
        quantities[product.id] ?? 0
      )
    );
    return sum + value;
  }, 0);
  const unassigned = Math.max(0, custodyTotal - reprogrammedTotal);

  const previousFrom = addMinutesToTime(incident.time, -15);
  const previousTo = addMinutesToTime(previousFrom, 30);
  const previousRoute = incident.route
    ? `${incident.route.name} — ${incident.route.code}`
    : 'Sin ruta asignada';

  const availableRoutes = useMemo(
    () =>
      MOCK_ROUTES.filter(
        (route) =>
          route.date === newDate &&
          route.warehouseCode === incident.warehouse.code &&
          route.teamId === teamId
      ),
    [incident.warehouse.code, newDate, teamId]
  );

  const selectedTeam =
    INCIDENT_TEAMS.find((team) => team.id === teamId) ?? incident.team;
  const selectedRoute =
    availableRoutes.find((route) => route.id === routeId) ?? null;
  const invalidTimeRange = Boolean(
    timeFrom && timeTo && timeTo <= timeFrom
  );
  const scheduleValid =
    reprogrammedTotal > 0 &&
    Boolean(newDate && timeFrom && timeTo && teamId) &&
    !invalidTimeRange;

  const handleDateChange = (value: string) => {
    setNewDate(value);
    if (routeId) {
      const route = MOCK_ROUTES.find((candidate) => candidate.id === routeId);
      if (
        route &&
        (route.date !== value ||
          route.warehouseCode !== incident.warehouse.code)
      ) {
        setRouteId(null);
      }
    }
  };

  const handleTeamChange = (value: string) => {
    setTeamId(value);
    if (routeId) {
      const route = MOCK_ROUTES.find((candidate) => candidate.id === routeId);
      if (route && route.teamId !== value) {
        setRouteId(null);
      }
    }
  };

  const handleConfirm = () => {
    if (!scheduleValid) {
      return;
    }
    const payloadQuantities = incident.products
      .map((product) => ({
        productId: product.id,
        quantity: Math.max(
          0,
          Math.min(
            getReprogrammableQuantity(incident, product),
            quantities[product.id] ?? 0
          )
        ),
      }))
      .filter((item) => item.quantity > 0);
    onConfirm({
      id:
        initialAction?.id ??
        `${incident.code}-action-reschedule-${Date.now()}`,
      type: 'RESCHEDULE',
      status: 'PENDING',
      quantities: payloadQuantities,
      observations: scheduleObservations.trim(),
      newDate,
      timeFrom,
      timeTo,
      teamId,
      teamName: selectedTeam.driverName,
      vehicleName: selectedTeam.vehicleName,
      routeMode: selectedRoute ? 'existing' : 'individual',
      routeCode: selectedRoute?.code ?? null,
      routeName: selectedRoute ? selectedRoute.name : 'Ruta individual',
      custodyOption,
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl"
      >
        <SheetHeader className="border-b border-gray-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2 pr-6">
            <SheetTitle className="text-lg">
              Reprogramar entrega
            </SheetTitle>
            <IncidentStatusBadge status={incident.status} />
          </div>
          <SheetDescription className="text-xs">
            {incident.code} · {incident.dispatchCode} ·{' '}
            {incident.orderCode}
          </SheetDescription>
        </SheetHeader>

        {step === 'goods' && (
          <>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-4 pt-4">
              <IncidentSummaryGrid
                items={[
                  { label: 'Cliente', value: incident.client.name },
                  { label: 'Motivo original', value: incident.motive },
                  {
                    label: 'Responsable de resolución',
                    value:
                      incident.resolution.responsible ?? 'Sin asignar',
                  },
                  {
                    label: 'Custodia actual',
                    value: `${incident.custody.responsible} — ${incident.custody.vehicle}`,
                  },
                ]}
              />

              <section>
                <IncidentSectionLabel>
                  Mercadería a reprogramar
                </IncidentSectionLabel>
                <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                  Seleccione los productos y cantidades que desea incluir en
                  la nueva programación de entrega.
                </p>

                <div className="mt-2 divide-y divide-gray-100 rounded-lg border border-gray-200 dark:divide-slate-800 dark:border-slate-700">
                  {incident.products.map((product) => {
                    const max = getReprogrammableQuantity(incident, product);
                    return (
                      <div
                        key={product.id}
                        className="flex items-start gap-2.5 p-3.5"
                      >
                        <IncidentProductAvatar />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                            {product.name}
                          </p>
                          <p className="text-xs text-gray-500 dark:text-slate-400">
                            SKU: {product.sku} · Bajo custodia:{' '}
                            {unitLabel(product.underCustody)}
                          </p>
                          {deliveryFailure ? (
                            <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                              Pendientes de entrega: {unitLabel(max)}
                            </p>
                          ) : (
                            <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                              Sin afectación: {unitLabel(product.unaffected)}
                              {product.affected > 0 && (
                                <>
                                  {' · '}
                                  <span className="font-medium text-red-600 dark:text-red-400">
                                    Afectadas: {unitLabel(product.affected)}
                                  </span>
                                </>
                              )}
                            </p>
                          )}
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-xs text-gray-500 dark:text-slate-400">
                            Cantidad a reprogramar
                          </p>
                          <div className="mt-1 flex items-center gap-2">
                            <IncidentQuantityInput
                              value={quantities[product.id] ?? 0}
                              max={max}
                              onChange={(value) =>
                                setQuantities((current) => ({
                                  ...current,
                                  [product.id]: value,
                                }))
                              }
                              ariaLabel={`Cantidad a reprogramar de ${product.name}`}
                            />
                            <span className="text-xs text-gray-400 dark:text-slate-500">
                              Máx: {max}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <div className="grid grid-cols-3 gap-2">
                <IncidentMiniStat
                  label="Bajo custodia"
                  value={unitLabel(custodyTotal)}
                />
                <IncidentMiniStat
                  label="A reprogramar"
                  value={unitLabel(reprogrammedTotal)}
                  tone="blue"
                />
                <IncidentMiniStat
                  label="Sin asignar"
                  value={unitLabel(unassigned)}
                />
              </div>

              {unassigned > 0 && (
                <IncidentInfoNote
                  tone="warning"
                  icon={<AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />}
                >
                  {totals.damaged > 0 && unassigned === totals.damaged
                    ? totals.damaged === 1
                      ? 'La unidad dañada deberá gestionarse mediante otra acción de resolución. No se incluirá en la nueva programación.'
                      : `Las ${totals.damaged} unidades dañadas deberán gestionarse mediante otra acción de resolución. No se incluirán en la nueva programación.`
                    : `${unitLabel(
                        unassigned
                      )} quedarán fuera de la nueva programación.`}
                </IncidentInfoNote>
              )}

              <section>
                <IncidentSectionLabel>
                  Programación anterior
                </IncidentSectionLabel>
                <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-gray-200 p-3 dark:border-slate-700">
                  <div>
                    <p className="text-xs text-gray-400 dark:text-slate-500">
                      Fecha
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-gray-800 dark:text-slate-200">
                      {formatNumericDate(incident.date)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400 dark:text-slate-500">
                      Horario
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-gray-800 dark:text-slate-200">
                      {previousFrom}–{previousTo}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400 dark:text-slate-500">
                      Responsable
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-gray-800 dark:text-slate-200">
                      {incident.custody.responsible}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400 dark:text-slate-500">
                      Vehículo
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-gray-800 dark:text-slate-200">
                      {incident.custody.vehicle}
                    </p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-xs text-gray-400 dark:text-slate-500">
                      Ruta
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-gray-800 dark:text-slate-200">
                      {previousRoute}
                    </p>
                  </div>
                </div>
              </section>

              <IncidentInfoNote>
                Al continuar, se abrirá el flujo existente L-07 para
                establecer la nueva fecha, horario, equipo, ruta y gestión de
                custodia de las unidades seleccionadas. El motivo original y
                la referencia de la incidencia se conservarán
                automáticamente.
              </IncidentInfoNote>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-gray-100 px-5 py-3 dark:border-slate-800">
              <Button
                variant="outline"
                size="sm"
                onClick={onBack}
                className="h-8 text-sm"
              >
                Anterior
              </Button>
              <Button
                size="sm"
                disabled={reprogrammedTotal === 0}
                onClick={() => setStep('schedule')}
                className="h-8 bg-blue-600 text-sm text-gray-50 hover:bg-blue-700 disabled:opacity-50 dark:text-slate-100"
              >
                Definir programación
              </Button>
            </div>
          </>
        )}

        {step === 'schedule' && (
          <>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-4 pt-4">
              <IncidentSummaryGrid
                items={[
                  { label: 'Cliente', value: incident.client.name },
                  {
                    label: 'Unidades a reprogramar',
                    value: unitLabel(reprogrammedTotal),
                  },
                  {
                    label: 'Responsable de resolución',
                    value:
                      incident.resolution.responsible ?? 'Sin asignar',
                  },
                  {
                    label: 'Pedido original',
                    value: incident.orderCode,
                  },
                ]}
              />

              <section className="space-y-3">
                <IncidentSectionLabel>
                  Nueva programación
                </IncidentSectionLabel>
                <div>
                  <label
                    htmlFor="incident-reschedule-date"
                    className="text-xs font-medium text-gray-600 dark:text-slate-300"
                  >
                    Nueva fecha de entrega
                  </label>
                  <input
                    id="incident-reschedule-date"
                    type="date"
                    value={newDate}
                    onChange={(event) =>
                      handleDateChange(event.target.value)
                    }
                    className="mt-1 h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  />
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-600 dark:text-slate-300">
                    Horario de entrega
                  </p>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <input
                      type="time"
                      value={timeFrom}
                      onChange={(event) => setTimeFrom(event.target.value)}
                      aria-label="Horario de inicio"
                      className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    />
                    <input
                      type="time"
                      value={timeTo}
                      onChange={(event) => setTimeTo(event.target.value)}
                      aria-label="Horario de fin"
                      className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    />
                  </div>
                  {invalidTimeRange && (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                      El horario de fin debe ser posterior al horario de
                      inicio.
                    </p>
                  )}
                </div>
                <div>
                  <label
                    htmlFor="incident-reschedule-team"
                    className="text-xs font-medium text-gray-600 dark:text-slate-300"
                  >
                    Equipo de entrega
                  </label>
                  <select
                    id="incident-reschedule-team"
                    value={teamId}
                    onChange={(event) =>
                      handleTeamChange(event.target.value)
                    }
                    className="mt-1 h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {INCIDENT_TEAMS.map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.driverName} — {team.vehicleName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="incident-reschedule-route"
                    className="text-xs font-medium text-gray-600 dark:text-slate-300"
                  >
                    Ruta de entrega
                  </label>
                  <select
                    id="incident-reschedule-route"
                    value={routeId ?? ''}
                    onChange={(event) =>
                      setRouteId(event.target.value || null)
                    }
                    className="mt-1 h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <option value="">Ruta individual</option>
                    {availableRoutes.map((route) => (
                      <option key={route.id} value={route.id}>
                        {route.name} — {route.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="incident-reschedule-custody"
                    className="text-xs font-medium text-gray-600 dark:text-slate-300"
                  >
                    Gestión de custodia
                  </label>
                  <select
                    id="incident-reschedule-custody"
                    value={custodyOption}
                    onChange={(event) =>
                      setCustodyOption(event.target.value as CustodyOption)
                    }
                    className="mt-1 h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {CUSTODY_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="incident-reschedule-observations"
                    className="text-xs font-medium text-gray-600 dark:text-slate-300"
                  >
                    Observaciones de reprogramación
                  </label>
                  <textarea
                    id="incident-reschedule-observations"
                    value={scheduleObservations}
                    onChange={(event) =>
                      setScheduleObservations(event.target.value)
                    }
                    rows={2}
                    placeholder="Indique indicaciones adicionales para la nueva programación..."
                    className="mt-1 w-full resize-none rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  />
                </div>
              </section>

              <IncidentInfoNote>
                Se reprogramarán {unitLabel(reprogrammedTotal)} del despacho{' '}
                {incident.dispatchCode} mediante el flujo L-07. El motivo
                original de la incidencia y la referencia se conservarán
                automáticamente.
              </IncidentInfoNote>
            </div>

            <div
              className={cn(
                'flex items-center justify-between gap-2 border-t border-gray-100 px-5 py-3 dark:border-slate-800'
              )}
            >
              <Button
                variant="outline"
                size="sm"
                onClick={() => setStep('goods')}
                className="h-8 text-sm"
              >
                Anterior
              </Button>
              <Button
                size="sm"
                disabled={!scheduleValid}
                onClick={handleConfirm}
                className="h-8 bg-blue-600 text-sm text-gray-50 hover:bg-blue-700 disabled:opacity-50 dark:text-slate-100"
              >
                Confirmar reprogramación
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
