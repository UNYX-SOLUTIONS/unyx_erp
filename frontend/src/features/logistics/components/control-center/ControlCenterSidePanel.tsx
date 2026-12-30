// frontend/src/features/logistics/components/control-center/ControlCenterSidePanel.tsx

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  Plus,
  Search,
  Truck,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Dispatch, LogisticsRoute, PanelTab } from '../../types/logistics.types';
import { DispatchStatusBadge } from './DispatchStatusBadge';

interface Props {
  panelTab: PanelTab;
  onPanelTabChange: (tab: PanelTab) => void;
  dispatches: Dispatch[];
  routes: LogisticsRoute[];
  selectedDispatchId?: string | null;
  focusRoute?: { routeId: string; nonce: number } | null;
  onSelectDispatch: (dispatch: Dispatch) => void;
  onScheduleDispatch: (dispatch: Dispatch) => void;
  onCreateRoute: () => void;
  canSchedule?: boolean;
}

function RouteStatusBadge({ status }: { status: LogisticsRoute['status'] }) {
  const meta =
    status === 'IN_ROUTE'
      ? {
          label: 'En ruta',
          className: 'border-blue-600 bg-blue-600 text-white',
        }
      : status === 'COMPLETED'
        ? {
            label: 'Completada',
            className:
              'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
          }
        : {
            label: 'Programada',
            className:
              'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
          };
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium leading-none',
        meta.className
      )}
    >
      {meta.label}
    </span>
  );
}

export function ControlCenterSidePanel({
  panelTab,
  onPanelTabChange,
  dispatches,
  routes,
  selectedDispatchId,
  focusRoute,
  onSelectDispatch,
  onScheduleDispatch,
  onCreateRoute,
  canSchedule = true,
}: Props) {
  const [scheduleSearch, setScheduleSearch] = useState('');
  const [expandedRouteId, setExpandedRouteId] = useState<string | null>(
    () =>
      routes.find((route) => route.status === 'IN_ROUTE')?.id ??
      routes[0]?.id ??
      null
  );
  const previousTotalsRef = useRef<Record<string, number>>({});

  useEffect(() => {
    if (focusRoute) {
      setExpandedRouteId(focusRoute.routeId);
    }
  }, [focusRoute]);

  useEffect(() => {
    const previous = previousTotalsRef.current;
    const hasPrevious = Object.keys(previous).length > 0;
    for (const route of routes) {
      if (
        hasPrevious &&
        (previous[route.id] === undefined ||
          route.totalStops > previous[route.id])
      ) {
        setExpandedRouteId(route.id);
      }
    }
    previousTotalsRef.current = Object.fromEntries(
      routes.map((route) => [route.id, route.totalStops])
    );
  }, [routes]);

  useEffect(() => {
    if (routes.length === 0) {
      if (expandedRouteId !== null) {
        setExpandedRouteId(null);
      }
      return;
    }
    if (!routes.some((route) => route.id === expandedRouteId)) {
      setExpandedRouteId(
        routes.find((route) => route.status === 'IN_ROUTE')?.id ??
          routes[0]?.id ??
          null
      );
    }
  }, [expandedRouteId, routes]);

  const sortedRoutes = useMemo(() => {
    const priority: Record<LogisticsRoute['status'], number> = {
      IN_ROUTE: 0,
      PENDING: 1,
      COMPLETED: 2,
    };
    return [...routes].sort(
      (a, b) => priority[a.status] - priority[b.status]
    );
  }, [routes]);

  const deliveries = useMemo(
    () => dispatches.filter((dispatch) => dispatch.status !== 'TO_SCHEDULE'),
    [dispatches]
  );
  const toSchedule = useMemo(
    () => dispatches.filter((dispatch) => dispatch.status === 'TO_SCHEDULE'),
    [dispatches]
  );

  const stopsByRoute = useMemo(() => {
    const map = new Map<string, Dispatch[]>();
    for (const route of routes) {
      map.set(route.id, []);
    }
    for (const dispatch of dispatches) {
      if (!dispatch.routeId) continue;
      const list = map.get(dispatch.routeId);
      if (list) list.push(dispatch);
    }
    map.forEach((list) => {
      list.sort((a: Dispatch, b: Dispatch) => (a.routeStop ?? 999) - (b.routeStop ?? 999));
    });
    return map;
  }, [dispatches, routes]);

  const routeIds = useMemo(() => new Set(routes.map((route) => route.id)), [routes]);
  const otherDeliveries = useMemo(
    () => deliveries.filter((dispatch) => !dispatch.routeId || !routeIds.has(dispatch.routeId)),
    [deliveries, routeIds]
  );

  const filteredToSchedule = useMemo(() => {
    const query = scheduleSearch.trim().toLowerCase();
    if (!query) {
      return toSchedule;
    }
    return toSchedule.filter((dispatch) =>
      [dispatch.clientName, dispatch.code, dispatch.orderNumber, dispatch.orderCode, dispatch.zone]
        .join(' ')
        .toLowerCase()
        .includes(query)
    );
  }, [scheduleSearch, toSchedule]);

  const tabs: Array<{ value: PanelTab; label: string; count: number }> = [
    { value: 'deliveries', label: 'Entregas', count: deliveries.length },
    { value: 'to-schedule', label: 'Por programar', count: toSchedule.length },
  ];

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-none border-b border-gray-100 dark:border-slate-800">
        {tabs.map((tab) => {
          const active = panelTab === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => onPanelTabChange(tab.value)}
              className={cn(
                '-mb-px flex-1 border-b-2 px-2 py-2.5 text-sm font-medium transition-colors',
                active
                  ? 'border-blue-600 text-blue-700 dark:border-blue-400 dark:text-blue-300'
                  : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-slate-400 dark:hover:text-slate-200'
              )}
            >
              {tab.label} ({tab.count})
            </button>
          );
        })}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {panelTab === 'deliveries' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                Entregas del día ({deliveries.length})
              </p>
              {canSchedule && (
                <button
                  type="button"
                  onClick={onCreateRoute}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-gray-200 bg-white px-3 text-sm font-medium text-blue-600 transition-colors hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-400 dark:hover:bg-slate-800"
                >
                  <Plus className="h-4 w-4" />
                  Crear ruta
                </button>
              )}
            </div>

            {sortedRoutes.map((route) => {
              const expanded = expandedRouteId === route.id;
              const stops = stopsByRoute.get(route.id) ?? [];
              const progress =
                route.totalStops > 0
                  ? Math.round((route.completedStops / route.totalStops) * 100)
                  : 0;
              const delayedStops = stops.filter(
                (stop) => stop.delayMinutes && stop.delayMinutes > 0
              ).length;
              const totalUnits = stops.reduce((sum, stop) => sum + stop.units, 0);
              const deliveredUnits = stops
                .filter((stop) => stop.status === 'DELIVERED')
                .reduce((sum, stop) => sum + stop.units, 0);
              const pendingUnits = Math.max(0, totalUnits - deliveredUnits);

              return (
                <div
                  key={route.id}
                  className="rounded-lg border border-gray-200 bg-white px-3 pt-3 pb-2 dark:border-slate-700 dark:bg-slate-900"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedRouteId(expanded ? null : route.id)}
                    className="w-full text-left"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                          {route.name}{' '}
                          <span className="ml-0.5 text-xs font-medium text-gray-400 dark:text-slate-500">
                            {route.code}
                          </span>
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <RouteStatusBadge status={route.status} />
                        {expanded ? (
                          <ChevronUp className="h-3.5 w-3.5 text-gray-400" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
                        )}
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-between text-xs text-gray-600 dark:text-slate-300">
                      <span>
                        <strong className="font-semibold">
                          {route.completedStops} de {route.totalStops}
                        </strong>{' '}
                        entregas completadas
                      </span>
                      <span className="font-semibold">{progress}%</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-blue-600"
                        style={{ width: `${progress}%` }}
                      />
                    </div>

                    {delayedStops > 0 && (
                      <p className="mt-1.5 text-xs font-medium text-amber-600 dark:text-amber-300">
                        {delayedStops}{' '}
                        {delayedStops === 1 ? 'entrega atrasada' : 'entregas atrasadas'}
                      </p>
                    )}
                    {route.locationUpdatedAgo && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Ubicación actualizada · {route.locationUpdatedAgo}
                      </p>
                    )}
                    {!route.locationUpdatedAgo && route.locationOutdatedAgo && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-amber-600 dark:text-amber-300">
                        <AlertTriangle className="h-3 w-3" />
                        Ubicación desactualizada · {route.locationOutdatedAgo}
                      </p>
                    )}
                    <div className="my-2 h-px bg-gray-200 dark:bg-slate-700"></div>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-gray-500 dark:text-slate-400">
                      <Truck className="h-3 w-3" />
                      {route.driverName} · {route.vehicleName}
                    </p>
                  </button>

                  {expanded && (
                    <div className="mt-2 space-y-2 border-t border-gray-100 pt-2 dark:border-slate-800">
                      {stops.length === 0 ? (
                        <p className="py-2 text-center text-xs text-gray-400 dark:text-slate-500">
                          Esta ruta no tiene entregas asignadas.
                        </p>
                      ) : (
                        stops.map((stop, index) => {
                          const selected = selectedDispatchId === stop.id;
                          const delivered = stop.status === 'DELIVERED';
                          const incident = stop.status === 'INCIDENT';
                          const incidentInfo = stop.incidentInfo ?? null;
                          const partialIncident =
                            incident &&
                            Boolean(incidentInfo) &&
                            (incidentInfo?.deliveredUnits ?? 0) > 0;
                          const fullIncident =
                            incident &&
                            Boolean(incidentInfo) &&
                            (incidentInfo?.deliveredUnits ?? 0) === 0;
                          return (
                            <button
                              key={stop.id}
                              type="button"
                              onClick={() => onSelectDispatch(stop)}
                              className={cn(
                                'w-full rounded-lg border p-2.5 text-left transition-colors',
                                selected
                                  ? 'border-blue-500 bg-blue-50/30 ring-1 ring-blue-500 dark:border-blue-500 dark:bg-blue-500/10'
                                  : delivered
                                    ? 'border-emerald-200 bg-emerald-50/40 hover:border-emerald-300 dark:border-emerald-500/30 dark:bg-emerald-500/10'
                                    : incident
                                      ? 'border-red-200 bg-red-50/40 hover:border-red-300 dark:border-red-500/30 dark:bg-red-500/10'
                                      : 'border-gray-200 hover:border-blue-300 hover:bg-gray-50/60 dark:border-slate-700 dark:hover:border-blue-500/50 dark:hover:bg-slate-800/50'
                              )}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-medium text-gray-600 dark:text-slate-300">
                                  Parada {stop.routeStop ?? index + 1} ·{' '}
                                  {stop.timeWindow ?? 'Por definir'}
                                </p>
                                <DispatchStatusBadge status={stop.status} />
                              </div>
                              <p className="mt-1 text-sm font-semibold text-gray-900 dark:text-slate-100">
                                {stop.clientName}
                              </p>
                              <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                                {partialIncident && incidentInfo
                                  ? `${stop.zone} · ${
                                      incidentInfo.deliveredUnits
                                    } de ${stop.units} unidades entregadas · ${
                                      incidentInfo.custodyUnits
                                    } unidad${
                                      incidentInfo.custodyUnits === 1 ? '' : 'es'
                                    } pendiente${incidentInfo.custodyUnits === 1 ? '' : 's'}`
                                  : `${stop.zone} · ${stop.units} unidades`}
                              </p>
                              {delivered && stop.deliveryConfirmation && (
                                <p className="mt-1 text-xs font-medium text-emerald-600 dark:text-emerald-300">
                                  Hora real de entrega: {stop.deliveryConfirmation.deliveredAt}
                                </p>
                              )}
                              {partialIncident && incidentInfo && (
                                <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                                  Motivo: {incidentInfo.type} · Hora de registro:{' '}
                                  {incidentInfo.time}
                                </p>
                              )}
                              {fullIncident && incidentInfo && (
                                <p className="mt-1 text-xs font-medium leading-snug text-red-600 dark:text-red-400">
                                  Motivo: {incidentInfo.type} · {incidentInfo.affectedUnits} unidad
                                  {incidentInfo.affectedUnits === 1 ? '' : 'es'} afectada
                                  {incidentInfo.affectedUnits === 1 ? '' : 's'} ·{' '}
                                  {incidentInfo.deliveredUnits} unidades entregadas ·{' '}
                                  {incidentInfo.custodyUnits} unidades bajo custodia · Hora de
                                  registro: {incidentInfo.time}
                                </p>
                              )}
                              <p className="mt-1 text-xs text-gray-400 dark:text-slate-500">
                                {stop.code} · {stop.orderNumber}
                              </p>
                            </button>
                          );
                        })
                      )}
                      <p className="pt-1 text-right text-xs text-gray-500 dark:text-slate-400">
                        {totalUnits} unidades programadas · {deliveredUnits} entregadas ·{' '}
                        {pendingUnits} pendientes
                      </p>
                    </div>
                  )}
                </div>
              );
            })}

            {otherDeliveries.length > 0 && (
              <>
                <p className="pt-1 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  Otras entregas
                </p>
                {otherDeliveries.map((dispatch) => {
                  const selected = selectedDispatchId === dispatch.id;
                  return (
                    <button
                      key={dispatch.id}
                      type="button"
                      onClick={() => onSelectDispatch(dispatch)}
                      className={cn(
                        'w-full rounded-lg border p-3 text-left transition-colors',
                        selected
                          ? 'border-blue-500 bg-blue-50/40 ring-1 ring-blue-500 dark:border-blue-500 dark:bg-blue-500/10'
                          : 'border-gray-200 hover:border-blue-300 hover:bg-gray-50/60 dark:border-slate-700 dark:hover:border-blue-500/50 dark:hover:bg-slate-800/50'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                            {dispatch.timeWindow ?? 'Por definir'}
                          </p>
                          {dispatch.delayMinutes ? (
                            <p className="mt-1 text-xs font-medium text-amber-600 dark:text-amber-300">
                              Atrasado {dispatch.delayMinutes} min
                            </p>
                          ) : null}
                        </div>
                        <DispatchStatusBadge status={dispatch.status} />
                      </div>
                      <p className="mt-2 text-sm font-semibold text-gray-900 dark:text-slate-100">
                        {dispatch.clientName}
                      </p>
                      <p className="mt-0.5 text-sm text-gray-500 dark:text-slate-400">
                        {dispatch.zone} · {dispatch.units} unidades
                      </p>
                      <p className="mt-2 text-xs text-gray-400 dark:text-slate-500">
                        {dispatch.code} · {dispatch.orderNumber}
                      </p>
                      <div className="mt-2 flex items-center gap-1.5 text-xs text-gray-500 dark:text-slate-400">
                        <Truck className="h-3 w-3" />
                        {dispatch.teamName
                          ? `${dispatch.teamName} · ${dispatch.vehicleName}`
                          : 'Sin asignar'}
                      </div>
                    </button>
                  );
                })}
              </>
            )}

            {routes.length === 0 && otherDeliveries.length === 0 && (
              <p className="rounded-md border border-dashed border-gray-200 px-3 py-8 text-center text-sm text-gray-500 dark:border-slate-700 dark:text-slate-400">
                No hay entregas para los filtros seleccionados.
              </p>
            )}
          </div>
        )}

        {panelTab === 'to-schedule' && (
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                value={scheduleSearch}
                onChange={(event) => setScheduleSearch(event.target.value)}
                placeholder="Buscar orden por programar..."
                    className="h-10 w-full rounded-md border border-gray-200 bg-white pl-9 pr-3 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  />
                </div>
            {filteredToSchedule.length === 0 ? (
              <p className="rounded-md border border-dashed border-gray-200 px-3 py-8 text-center text-sm text-gray-500 dark:border-slate-700 dark:text-slate-400">
                No hay órdenes por programar.
              </p>
            ) : (
              filteredToSchedule.map((dispatch) => (
                <div
                  key={dispatch.id}
                  onClick={() => onSelectDispatch(dispatch)}
                  className="cursor-pointer rounded-lg border border-gray-200 bg-white p-3 transition-colors hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-500/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-gray-500 dark:text-slate-400">
                      {dispatch.code} · {dispatch.orderNumber}
                    </p>
                    <DispatchStatusBadge status={dispatch.status} />
                  </div>
                  <p className="mt-2 text-sm font-semibold text-gray-900 dark:text-slate-100">
                    {dispatch.clientName}
                  </p>
                  <p className="mt-0.5 text-sm text-gray-500 dark:text-slate-400">
                    {dispatch.zone} · {dispatch.units} unidades
                  </p>
                  <p className="mt-1 text-xs text-gray-400 dark:text-slate-500">
                    Horario: Por definir
                  </p>
                  {canSchedule && (
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onScheduleDispatch(dispatch);
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md bg-blue-600 px-3 text-sm font-medium text-white transition-colors hover:bg-blue-700"
                      >
                        <CalendarPlus className="h-4 w-4" />
                        Programar
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </section>
  );
}
