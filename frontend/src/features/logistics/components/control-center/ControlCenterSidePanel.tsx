// frontend/src/features/logistics/components/control-center/ControlCenterSidePanel.tsx

'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Plus,
  Search,
  Truck,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
  Dispatch,
  LogisticsRoute,
  PanelTab,
} from '../../types/logistics.types';
import { DispatchStatusBadge } from './DispatchStatusBadge';

interface Props {
  panelTab: PanelTab;
  onPanelTabChange: (tab: PanelTab) => void;
  dispatches: Dispatch[];
  routes: LogisticsRoute[];
  selectedDispatchId?: string | null;
  onSelectDispatch: (dispatch: Dispatch) => void;
  onScheduleDispatch: (dispatch: Dispatch) => void;
  onCreateRoute: () => void;
  onViewRoute: (route: LogisticsRoute) => void;
}

export function ControlCenterSidePanel({
  panelTab,
  onPanelTabChange,
  dispatches,
  routes,
  selectedDispatchId,
  onSelectDispatch,
  onScheduleDispatch,
  onCreateRoute,
  onViewRoute,
}: Props) {
  const [scheduleSearch, setScheduleSearch] = useState('');
  const [routeSearch, setRouteSearch] = useState('');

  const deliveries = useMemo(
    () => dispatches.filter((dispatch) => dispatch.status !== 'TO_SCHEDULE'),
    [dispatches]
  );
  const toSchedule = useMemo(
    () => dispatches.filter((dispatch) => dispatch.status === 'TO_SCHEDULE'),
    [dispatches]
  );

  const filteredToSchedule = useMemo(() => {
    const query = scheduleSearch.trim().toLowerCase();
    if (!query) {
      return toSchedule;
    }
    return toSchedule.filter((dispatch) =>
      [
        dispatch.clientName,
        dispatch.code,
        dispatch.orderNumber,
        dispatch.orderCode,
        dispatch.zone,
      ]
        .join(' ')
        .toLowerCase()
        .includes(query)
    );
  }, [scheduleSearch, toSchedule]);

  const filteredRoutes = useMemo(() => {
    const query = routeSearch.trim().toLowerCase();
    if (!query) {
      return routes;
    }
    return routes.filter((route) =>
      [route.code, route.name, route.driverName, route.vehicleName]
        .join(' ')
        .toLowerCase()
        .includes(query)
    );
  }, [routeSearch, routes]);

  const tabs: Array<{ value: PanelTab; label: string; count: number }> = [
    { value: 'deliveries', label: 'Entregas', count: deliveries.length },
    { value: 'to-schedule', label: 'Por programar', count: toSchedule.length },
    { value: 'routes', label: 'Rutas', count: routes.length },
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
                '-mb-px flex-1 border-b-2 px-2 py-2.5 text-[11px] font-medium transition-colors',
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
          <div className="space-y-2">
            <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Entregas del día ({deliveries.length})
            </p>
            {deliveries.length === 0 ? (
              <p className="rounded-md border border-dashed border-gray-200 px-3 py-8 text-center text-xs text-gray-500 dark:border-slate-700 dark:text-slate-400">
                No hay entregas para los filtros seleccionados.
              </p>
            ) : (
              deliveries.map((dispatch) => {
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
                        <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                          {dispatch.timeWindow ?? 'Por definir'}
                        </p>
                        {dispatch.delayMinutes ? (
                          <p className="mt-1 text-[10px] font-medium text-amber-600 dark:text-amber-300">
                            Atrasado {dispatch.delayMinutes} min
                          </p>
                        ) : null}
                      </div>
                      <DispatchStatusBadge status={dispatch.status} />
                    </div>
                    <p className="mt-2 text-sm font-semibold text-gray-900 dark:text-slate-100">
                      {dispatch.clientName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-gray-500 dark:text-slate-400">
                      {dispatch.zone} · {dispatch.units} uds.
                    </p>
                    <p className="mt-2 text-[10px] text-gray-400 dark:text-slate-500">
                      {dispatch.code} · {dispatch.orderNumber}
                    </p>
                    <div className="mt-2 flex items-center gap-1.5 text-[10px] text-gray-500 dark:text-slate-400">
                      <Truck className="h-3 w-3" />
                      {dispatch.teamName
                        ? `${dispatch.teamName} · ${dispatch.vehicleName}`
                        : 'Sin asignar'}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}

        {panelTab === 'to-schedule' && (
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
              <input
                value={scheduleSearch}
                onChange={(event) => setScheduleSearch(event.target.value)}
                placeholder="Buscar orden por programar..."
                className="h-8 w-full rounded-md border border-gray-200 bg-white pl-8 pr-3 text-xs text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              />
            </div>
            {filteredToSchedule.length === 0 ? (
              <p className="rounded-md border border-dashed border-gray-200 px-3 py-8 text-center text-xs text-gray-500 dark:border-slate-700 dark:text-slate-400">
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
                    <p className="text-[10px] font-medium text-gray-500 dark:text-slate-400">
                      {dispatch.code} · {dispatch.orderNumber}
                    </p>
                    <DispatchStatusBadge status={dispatch.status} />
                  </div>
                  <p className="mt-2 text-sm font-semibold text-gray-900 dark:text-slate-100">
                    {dispatch.clientName}
                  </p>
                  <p className="mt-0.5 text-[11px] text-gray-500 dark:text-slate-400">
                    {dispatch.zone} · {dispatch.units} unidades
                  </p>
                  <p className="mt-1 text-[10px] text-gray-400 dark:text-slate-500">
                    Horario: Por definir
                  </p>
                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onScheduleDispatch(dispatch);
                      }}
                      className="inline-flex items-center gap-1 text-[10px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      <CalendarPlus className="h-3 w-3" />
                      Programar
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {panelTab === 'routes' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-gray-800 dark:text-slate-200">
                Rutas del día ({routes.length})
              </p>
              <button
                type="button"
                onClick={onCreateRoute}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-gray-200 px-2 text-[10px] font-medium text-gray-600 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Plus className="h-3 w-3" />
                Crear ruta
              </button>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
              <input
                value={routeSearch}
                onChange={(event) => setRouteSearch(event.target.value)}
                placeholder="Buscar ruta, responsable o vehículo..."
                className="h-8 w-full rounded-md border border-gray-200 bg-white pl-8 pr-3 text-xs text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              />
            </div>
            {filteredRoutes.length === 0 ? (
              <p className="rounded-md border border-dashed border-gray-200 px-3 py-8 text-center text-xs text-gray-500 dark:border-slate-700 dark:text-slate-400">
                No hay rutas para mostrar.
              </p>
            ) : (
              filteredRoutes.map((route) => {
                const progress =
                  route.totalStops > 0
                    ? Math.round(
                        (route.completedStops / route.totalStops) * 100
                      )
                    : 0;
                return (
                  <div
                    key={route.id}
                    className="rounded-lg border border-gray-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] font-medium text-gray-500 dark:text-slate-400">
                        {route.code}
                      </p>
                      <span className="inline-flex items-center rounded-full border border-blue-600 bg-blue-600 px-2 py-0.5 text-[10px] font-medium leading-none text-white">
                        En ruta
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-gray-900 dark:text-slate-100">
                      {route.name}
                    </p>
                    <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                      {route.driverName} · {route.vehicleName} · Inicio:{' '}
                      {route.startTime}
                    </p>

                    <div className="mt-2 flex items-center justify-between text-[10px] text-gray-600 dark:text-slate-300">
                      <span>
                        Entregas completadas:{' '}
                        <strong className="font-semibold">
                          {route.completedStops} de {route.totalStops}
                        </strong>
                      </span>
                      <span className="font-semibold">{progress}%</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-blue-600"
                        style={{ width: `${progress}%` }}
                      />
                    </div>

                    <p className="mt-2 text-[10px] text-gray-600 dark:text-slate-300">
                      Próxima entrega:{' '}
                      <strong className="font-semibold">
                        {route.nextClient} · {route.nextZone}
                      </strong>
                    </p>
                    <div className="mt-0.5 flex flex-wrap gap-x-2 text-[10px] text-gray-600 dark:text-slate-300">
                      <span>
                        Llegada estimada:{' '}
                        <strong className="font-semibold">
                          {route.estimatedArrival ?? 'Sin actualizar'}
                        </strong>
                      </span>
                      {route.estimatedDelayMinutes ? (
                        <span className="text-amber-600 dark:text-amber-300">
                          · Atraso estimado:{' '}
                          <strong className="font-semibold">
                            {route.estimatedDelayMinutes} minutos
                          </strong>
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      {route.locationUpdatedAgo ? (
                        <span className="inline-flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-300">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          Ubicación actualizada · {route.locationUpdatedAgo}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-300">
                          <AlertTriangle className="h-3 w-3" />
                          Ubicación desactualizada ·{' '}
                          {route.locationOutdatedAgo ?? 'sin datos'}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onViewRoute(route)}
                        className="text-[10px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        Ver ruta
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </section>
  );
}
