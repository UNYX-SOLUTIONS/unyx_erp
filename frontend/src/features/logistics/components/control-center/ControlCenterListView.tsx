// frontend/src/features/logistics/components/control-center/ControlCenterListView.tsx

'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  Eye,
  MoreVertical,
  Route as RouteIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type {
  Dispatch,
  ListStatusFilter,
} from '../../types/logistics.types';
import { LIST_STATUS_TABS } from '../../utils/logistics-format';
import { DispatchStatusBadge } from './DispatchStatusBadge';

interface Props {
  dispatches: Dispatch[];
  statusFilter: ListStatusFilter;
  onStatusFilterChange: (value: ListStatusFilter) => void;
  onSelectDispatch: (dispatch: Dispatch) => void;
  onScheduleDispatch: (dispatch: Dispatch) => void;
  canSchedule?: boolean;
}

const PAGE_SIZE = 8;

export function ControlCenterListView({
  dispatches,
  statusFilter,
  onStatusFilterChange,
  onSelectDispatch,
  onScheduleDispatch,
  canSchedule = true,
}: Props) {
  const [pageIndex, setPageIndex] = useState(0);

  const filtered = useMemo(
    () =>
      statusFilter === 'ALL'
        ? dispatches
        : dispatches.filter((dispatch) => dispatch.status === statusFilter),
    [dispatches, statusFilter]
  );

  useEffect(() => {
    setPageIndex(0);
  }, [statusFilter, dispatches]);

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(pageIndex, totalPages - 1);
  const rows = filtered.slice(
    safePage * PAGE_SIZE,
    safePage * PAGE_SIZE + PAGE_SIZE
  );
  const from = total === 0 ? 0 : safePage * PAGE_SIZE + 1;
  const to = Math.min((safePage + 1) * PAGE_SIZE, total);

  return (
    <div className="overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-1 border-b border-gray-100 px-3 pt-2 dark:border-slate-800">
        {LIST_STATUS_TABS.map((tab) => {
          const active = statusFilter === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => onStatusFilterChange(tab.value)}
              className={cn(
                '-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors',
                active
                  ? 'border-blue-600 text-blue-700 dark:border-blue-400 dark:text-blue-300'
                  : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-slate-400 dark:hover:text-slate-200'
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="divide-y divide-gray-100 md:hidden dark:divide-slate-800">
        {rows.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-gray-500 dark:text-slate-400">
            No hay despachos para los filtros seleccionados.
          </p>
        ) : (
          rows.map((dispatch) => (
            <div
              key={dispatch.id}
              onClick={() => onSelectDispatch(dispatch)}
              className="cursor-pointer p-4 transition-colors hover:bg-gray-50 dark:hover:bg-slate-800/50"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-blue-600 dark:text-blue-400">
                    {dispatch.code}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-400 dark:text-slate-500">
                    {dispatch.orderNumber}
                  </p>
                </div>
                <div className="text-right">
                  <DispatchStatusBadge status={dispatch.status} />
                  {dispatch.delayMinutes ? (
                    <p className="mt-1 text-xs font-medium text-amber-600 dark:text-amber-300">
                      Atrasado {dispatch.delayMinutes} min
                    </p>
                  ) : null}
                </div>
              </div>
              <p className="mt-2 text-sm font-semibold text-gray-900 dark:text-slate-100">
                {dispatch.clientName}
              </p>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                {dispatch.zone} · {dispatch.warehouseCode} ·{' '}
                {dispatch.units} unidades
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-gray-600 dark:text-slate-300">
                <p>
                  <span className="text-gray-400 dark:text-slate-500">
                    Horario:{' '}
                  </span>
                  {dispatch.timeWindow ?? 'Por definir'}
                </p>
                <p
                  className={
                    dispatch.estimatedArrival
                      ? 'font-semibold text-blue-600 dark:text-blue-400'
                      : 'text-gray-400 dark:text-slate-500'
                  }
                >
                  <span className="text-gray-400 dark:text-slate-500">
                    Llegada:{' '}
                  </span>
                  {dispatch.estimatedArrival ?? '—'}
                </p>
                <p className="col-span-2">
                  <span className="text-gray-400 dark:text-slate-500">
                    Equipo:{' '}
                  </span>
                  {dispatch.teamName
                    ? `${dispatch.teamName} · ${dispatch.vehicleName}`
                    : 'Sin asignar'}
                </p>
              </div>
              {canSchedule && dispatch.status === 'TO_SCHEDULE' && (
                <div className="mt-3 flex justify-end">
                  <Button
                    size="sm"
                    onClick={(event) => {
                      event.stopPropagation();
                      onScheduleDispatch(dispatch);
                    }}
                    className="h-9 gap-1.5 bg-blue-600 px-3 text-sm text-gray-50 hover:bg-blue-700 dark:text-slate-100"
                  >
                    <CalendarPlus className="h-4 w-4" />
                    Programar entrega
                  </Button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[1050px]">
          <thead className="bg-gray-50 dark:bg-slate-800/50">
            <tr>
              {[
                'Despacho',
                'Cliente',
                'Horario previsto',
                'Llegada estimada',
                'Unidades',
                'Estado',
                'Equipo de entrega',
                '',
              ].map((header, index) => (
                <th
                  key={`${header}-${index}`}
                  className={cn(
                    'px-4 py-2.5 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400',
                    index === 4 ? 'text-right' : 'text-left'
                  )}
                >
                  {header === '' ? 'Acciones' : header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-4 py-12 text-center text-sm text-gray-500 dark:text-slate-400"
                >
                  No hay despachos para los filtros seleccionados.
                </td>
              </tr>
            ) : (
              rows.map((dispatch) => (
                <tr
                  key={dispatch.id}
                  onClick={() => onSelectDispatch(dispatch)}
                  className="cursor-pointer border-t border-gray-100 transition-colors hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                >
                  <td className="px-4 py-3 align-top">
                    <p className="text-sm font-semibold text-blue-600 dark:text-blue-400">
                      {dispatch.code}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-400 dark:text-slate-500">
                      {dispatch.orderNumber}
                    </p>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                      {dispatch.clientName}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                      {dispatch.zone} · {dispatch.warehouseCode}
                    </p>
                  </td>
                  <td className="px-4 py-3 align-top text-sm text-gray-700 dark:text-slate-300">
                    {dispatch.timeWindow ?? 'Por definir'}
                  </td>
                  <td
                    className={cn(
                      'px-4 py-3 align-top text-sm',
                      dispatch.estimatedArrival
                        ? 'font-semibold text-blue-600 dark:text-blue-400'
                        : 'text-gray-400 dark:text-slate-500'
                    )}
                  >
                    {dispatch.estimatedArrival ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-right align-top text-sm text-gray-700 dark:text-slate-300">
                    {dispatch.units}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <DispatchStatusBadge status={dispatch.status} />
                    {dispatch.delayMinutes ? (
                      <p className="mt-1 text-xs font-medium text-amber-600 dark:text-amber-300">
                        Atrasado {dispatch.delayMinutes} min
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 align-top">
                    {dispatch.teamName ? (
                      <>
                        <p className="text-sm text-gray-700 dark:text-slate-300">
                          {dispatch.teamName}
                        </p>
                        <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                          {dispatch.vehicleName}
                        </p>
                      </>
                    ) : (
                      <p className="text-sm text-gray-400 dark:text-slate-500">
                        Sin asignar
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right align-top">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          onClick={(event) => event.stopPropagation()}
                          aria-label={`Acciones de ${dispatch.code}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <DropdownMenuItem
                          onClick={() => onSelectDispatch(dispatch)}
                        >
                          <Eye className="mr-2 h-4 w-4" />
                          Ver detalle rápido
                        </DropdownMenuItem>
                        {canSchedule &&
                          dispatch.status === 'TO_SCHEDULE' && (
                            <DropdownMenuItem
                              onClick={() => onScheduleDispatch(dispatch)}
                            >
                              <CalendarPlus className="mr-2 h-4 w-4" />
                              Programar entrega
                            </DropdownMenuItem>
                          )}
                        {dispatch.routeId && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() =>
                                toast('Ruta asignada', {
                                  description: `${dispatch.routeId} · ${
                                    dispatch.teamName ?? 'Sin responsable'
                                  } · ${dispatch.vehicleName ?? 'Vehículo por asignar'}`,
                                })
                              }
                            >
                              <RouteIcon className="mr-2 h-4 w-4" />
                              Ver ruta
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 px-4 py-3 text-xs text-gray-500 dark:border-slate-700 dark:text-slate-400">
        <span>
          Mostrando {from}-{to} de {total} despachos
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPageIndex(Math.max(0, safePage - 1))}
            disabled={safePage <= 0}
            className="h-9 text-sm"
          >
            Anterior
          </Button>
          <span>
            Página {safePage + 1} de {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPageIndex(Math.min(totalPages - 1, safePage + 1))}
            disabled={safePage >= totalPages - 1}
            className="h-9 text-sm"
          >
            Siguiente
          </Button>
        </div>
      </div>
    </div>
  );
}
