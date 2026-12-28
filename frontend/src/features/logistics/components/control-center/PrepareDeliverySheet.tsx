// frontend/src/features/logistics/components/control-center/PrepareDeliverySheet.tsx

'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  MapPin,
  Package,
  Search,
  Truck,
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
import type {
  Dispatch,
  LogisticsRoute,
  LogisticsWarehouseOption,
  PrepareDeliveryPayload,
  RouteAssignmentMode,
} from '../../types/logistics.types';
import { formatDateWithWeekday } from '../../utils/logistics-format';

type Step = 1 | 2 | 3;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialDispatch?: Dispatch | null;
  candidates: Dispatch[];
  warehouses: LogisticsWarehouseOption[];
  teamOptions: Array<{ value: string; label: string }>;
  routes: LogisticsRoute[];
  defaultDate: string;
  onConfirm: (payload: PrepareDeliveryPayload) => void;
}

const STEPS: Array<{ value: Step; label: string }> = [
  { value: 1, label: 'Orden' },
  { value: 2, label: 'Programación' },
  { value: 3, label: 'Confirmación' },
];

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
      {children}
    </p>
  );
}

function StepIndicator({ step }: { step: Step }) {
  return (
    <ol className="flex items-center gap-2 border-b border-gray-100 px-5 py-3 dark:border-slate-800">
      {STEPS.map((item, index) => {
        const active = step === item.value;
        const done = step > item.value;
        return (
          <li key={item.value} className="flex flex-1 items-center gap-1.5">
            <span
              className={cn(
                'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold',
                done && 'bg-emerald-500 text-white',
                active && 'bg-blue-600 text-white',
                !done &&
                  !active &&
                  'bg-gray-100 text-gray-500 dark:bg-slate-800 dark:text-slate-400'
              )}
            >
              {done ? <Check className="h-3 w-3" /> : item.value}
            </span>
            <span
              className={cn(
                'text-[11px] font-medium',
                active
                  ? 'text-blue-700 dark:text-blue-300'
                  : done
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-gray-400 dark:text-slate-500'
              )}
            >
              {item.label}
            </span>
            {index < STEPS.length - 1 && (
              <span
                className={cn(
                  'mx-1 h-px flex-1',
                  done
                    ? 'bg-emerald-500'
                    : 'bg-gray-200 dark:bg-slate-700'
                )}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function ProductList({
  dispatch,
  label = 'Productos de la orden',
}: {
  dispatch: Dispatch;
  label?: string;
}) {
  const totalUnits = dispatch.products.reduce((sum, product) => sum + product.quantity, 0);
  return (
    <div>
      <SectionLabel>{label}</SectionLabel>
      <div className="mt-2 divide-y divide-gray-100 dark:divide-slate-800">
        {dispatch.products.map((product) => (
          <div key={product.id} className="flex items-center gap-2.5 py-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-gray-200 bg-gray-50 text-gray-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
              <Package className="h-3.5 w-3.5" />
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
      <p className="mt-1 text-right text-[10px] text-gray-500 dark:text-slate-400">
        {dispatch.products.length}{' '}
        {dispatch.products.length === 1 ? 'variante' : 'variantes'} ·{' '}
        {totalUnits} unidades
      </p>
    </div>
  );
}

function zoneCityLabel(dispatch: Dispatch): string {
  return `${dispatch.zone}, ${dispatch.warehouseCity}`;
}

function routeStatusLabel(status: LogisticsRoute['status']): string {
  if (status === 'IN_ROUTE') return 'En ruta';
  if (status === 'COMPLETED') return 'Completada';
  return 'Programada';
}

export function PrepareDeliverySheet({
  open,
  onOpenChange,
  initialDispatch,
  candidates,
  warehouses,
  teamOptions,
  routes,
  defaultDate,
  onConfirm,
}: Props) {
  const [step, setStep] = useState<Step>(1);
  const [search, setSearch] = useState('');
  const [warehouseFilter, setWarehouseFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [date, setDate] = useState('');
  const [timeFrom, setTimeFrom] = useState('');
  const [timeTo, setTimeTo] = useState('');
  const [teamId, setTeamId] = useState<string | null>(null);
  const [routeMode, setRouteMode] =
    useState<RouteAssignmentMode>('existing');
  const [routeId, setRouteId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    const firstWarehouseCode =
      initialDispatch?.warehouseCode ?? warehouses[0]?.code ?? 'all';
    setStep(1);
    setSearch('');
    setWarehouseFilter(firstWarehouseCode);
    setSelectedId(initialDispatch?.id ?? null);
    setDate(initialDispatch?.date ?? defaultDate);
    if (
      initialDispatch &&
      initialDispatch.status === 'SCHEDULED' &&
      initialDispatch.timeWindow
    ) {
      const [start, end] = initialDispatch.timeWindow.split('-');
      setTimeFrom(start?.trim() ?? '');
      setTimeTo(end?.trim() ?? '');
      setTeamId(initialDispatch.teamId);
      setRouteMode(initialDispatch.routeId ? 'existing' : 'individual');
      setRouteId(initialDispatch.routeId);
    } else {
      setTimeFrom('');
      setTimeTo('');
      setTeamId(null);
      setRouteMode('existing');
      setRouteId(null);
    }
    setNotes('');
  }, [defaultDate, initialDispatch, open, warehouses]);

  const filteredCandidates = useMemo(() => {
    const query = search.trim().toLowerCase();
    return candidates.filter((dispatch) => {
      if (
        warehouseFilter !== 'all' &&
        dispatch.warehouseCode !== warehouseFilter
      ) {
        return false;
      }
      if (!query) return true;
      return [
        dispatch.clientName,
        dispatch.code,
        dispatch.orderNumber,
        dispatch.orderCode,
        dispatch.zone,
      ]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }, [candidates, search, warehouseFilter]);

  const selectedDispatch = useMemo(
    () => candidates.find((dispatch) => dispatch.id === selectedId) ?? null,
    [candidates, selectedId]
  );

  const activeRoutes = useMemo(
    () =>
      routes.filter(
        (route) =>
          route.status !== 'COMPLETED' && (!date || route.date === date)
      ),
    [date, routes]
  );

  const selectedRoute = useMemo(
    () => activeRoutes.find((route) => route.id === routeId) ?? null,
    [activeRoutes, routeId]
  );

  const availableRoutes = useMemo(
    () =>
      activeRoutes.filter(
        (route) => !teamId || route.teamId === teamId
      ),
    [activeRoutes, teamId]
  );

  const selectedTeamLabel = useMemo(
    () => teamOptions.find((team) => team.value === teamId)?.label ?? null,
    [teamId, teamOptions]
  );

  const invalidTimeRange = Boolean(
    timeFrom && timeTo && timeTo <= timeFrom
  );

  const canContinue =
    step === 1
      ? selectedId !== null
      : step === 2
        ? Boolean(date && timeFrom && timeTo) &&
          !invalidTimeRange &&
          Boolean(teamId) &&
          (routeMode === 'individual' || Boolean(selectedRoute))
        : true;

  const handleNext = () => {
    if (step === 1) {
      setStep(2);
      return;
    }
    if (step === 2) {
      setStep(3);
      return;
    }
    if (step === 3 && selectedDispatch) {
      onConfirm({
        dispatchId: selectedDispatch.id,
        date,
        timeFrom,
        timeTo,
        teamId,
        routeMode,
        routeId: routeMode === 'existing' ? routeId : null,
        notes: notes.trim(),
      });
      onOpenChange(false);
    }
  };

  const handleBack = () => {
    if (step === 1) {
      onOpenChange(false);
      return;
    }
    setStep((current) => (current - 1) as Step);
  };

  const handleTeamChange = (value: string) => {
    setTeamId(value || null);
    if (routeId) {
      const currentRoute = routes.find((route) => route.id === routeId);
      if (currentRoute && currentRoute.teamId !== value) {
        setRouteId(null);
      }
    }
  };

  const handleDateChange = (value: string) => {
    setDate(value);
    if (routeId) {
      const currentRoute = routes.find((route) => route.id === routeId);
      if (currentRoute && currentRoute.date !== value) {
        setRouteId(null);
      }
    }
  };

  const handleRouteChange = (value: string) => {
    setRouteId(value || null);
    if (value) {
      const nextRoute = routes.find((route) => route.id === value);
      if (nextRoute) {
        setTeamId(nextRoute.teamId);
      }
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-md md:max-w-lg lg:max-w-xl xl:max-w-2xl"
      >
        <SheetHeader className="border-b border-gray-100 px-5 py-4 dark:border-slate-800">
          <SheetTitle className="text-base">Programar entrega</SheetTitle>
          <SheetDescription className="sr-only">
            Programa una entrega seleccionando la orden, la programación y
            confirmando los datos.
          </SheetDescription>
        </SheetHeader>

        <StepIndicator step={step} />

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
          {/* PASO 1 · ORDEN */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Buscar por cliente, PED u OP..."
                    className="h-8 w-full rounded-md border border-gray-200 bg-white pl-8 pr-3 text-xs text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  />
                </div>
                <select
                  value={warehouseFilter}
                  onChange={(event) => setWarehouseFilter(event.target.value)}
                  className="h-8 rounded-md border border-gray-200 bg-white px-2 text-xs text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {warehouses.map((warehouse) => (
                    <option key={warehouse.code} value={warehouse.code}>
                      {warehouse.city} — {warehouse.code}
                    </option>
                  ))}
                </select>
              </div>

              {filteredCandidates.length === 0 ? (
                <p className="rounded-md border border-dashed border-gray-200 px-3 py-8 text-center text-xs text-gray-500 dark:border-slate-700 dark:text-slate-400">
                  No hay órdenes por programar con estos filtros.
                </p>
              ) : (
                <ul
                  className="space-y-2"
                  role="radiogroup"
                  aria-label="Órdenes por programar"
                >
                  {filteredCandidates.map((dispatch) => {
                    const checked = selectedId === dispatch.id;
                    return (
                      <li key={dispatch.id}>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={checked}
                          onClick={() => setSelectedId(dispatch.id)}
                          className={cn(
                            'w-full rounded-lg border p-3 text-left transition-colors',
                            checked
                              ? 'border-blue-500 bg-blue-50/40 ring-1 ring-blue-500 dark:border-blue-500 dark:bg-blue-500/10'
                              : 'border-gray-200 hover:border-blue-300 hover:bg-gray-50/60 dark:border-slate-700 dark:hover:border-blue-500/50 dark:hover:bg-slate-800/50'
                          )}
                        >
                          <div className="flex items-start gap-2.5">
                            <span
                              className={cn(
                                'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                                checked
                                  ? 'border-blue-600 bg-blue-600 text-white'
                                  : 'border-gray-300 dark:border-slate-600'
                              )}
                            >
                              {checked && <Check className="h-2.5 w-2.5" />}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-[10px] font-medium text-gray-500 dark:text-slate-400">
                                {dispatch.code} · {dispatch.orderNumber}
                              </p>
                              <p className="mt-1 text-sm font-semibold text-gray-900 dark:text-slate-100">
                                {dispatch.clientName}
                              </p>
                              <p className="mt-0.5 text-[11px] text-gray-500 dark:text-slate-400">
                                {zoneCityLabel(dispatch)}
                              </p>
                              <div className="mt-1 flex items-center justify-between gap-2">
                                <p className="text-[10px] text-gray-400 dark:text-slate-500">
                                  {dispatch.units} unidades · Bodega{' '}
                                  {dispatch.warehouseCode}
                                </p>
                                <span className="inline-flex items-center rounded-md border border-blue-100 bg-blue-50 px-2 py-0.5 text-[10px] font-medium leading-none text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                                  Listo para despacho
                                </span>
                              </div>
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {selectedDispatch && (
                <div className="border-t border-gray-100 pt-4 dark:border-slate-800">
                  <ProductList dispatch={selectedDispatch} />
                </div>
              )}
            </div>
          )}

          {/* PASO 2 · PROGRAMACIÓN */}
          {step === 2 && selectedDispatch && (
            <div className="space-y-4">
              <div>
                <SectionLabel>Orden seleccionada</SectionLabel>
                <p className="mt-1 text-[10px] text-gray-500 dark:text-slate-400">
                  {selectedDispatch.code} · {selectedDispatch.orderNumber}
                </p>
                <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                  {selectedDispatch.clientName}
                </p>
                <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                  {zoneCityLabel(selectedDispatch)} · {selectedDispatch.units}{' '}
                  unidades · Bodega {selectedDispatch.warehouseCode}
                </p>
              </div>

              <div className="border-t border-gray-100 dark:border-slate-800" />

              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <SectionLabel>Ubicación de entrega</SectionLabel>
                  <p className="mt-1 text-xs font-semibold text-gray-900 dark:text-slate-100">
                    {zoneCityLabel(selectedDispatch)}
                  </p>
                  <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                    {selectedDispatch.addressLine}
                  </p>
                  <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                    Referencia: {selectedDispatch.addressReference}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    toast('Ubicación de entrega', {
                      description: `${selectedDispatch.deliveryCity} · ${selectedDispatch.addressLine}`,
                    })
                  }
                  aria-label="Ver ubicación"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-gray-200 text-gray-500 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <MapPin className="h-3 w-3" />
                </button>
              </div>

              <div className="border-t border-gray-100 dark:border-slate-800" />

              <div>
                <SectionLabel>Fecha y horario</SectionLabel>
                <label className="mt-2 block text-[10px] font-medium text-gray-600 dark:text-slate-300">
                  Fecha de entrega
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(event) => handleDateChange(event.target.value)}
                  className="mt-1 h-8 w-full rounded-md border border-gray-200 bg-white px-3 text-xs text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                />
                <div className="mt-2 grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-medium text-gray-600 dark:text-slate-300">
                      Hora desde
                    </label>
                    <div className="relative mt-1">
                      <input
                        type="time"
                        value={timeFrom}
                        onChange={(event) => setTimeFrom(event.target.value)}
                        className="h-8 w-full rounded-md border border-gray-200 bg-white pl-3 pr-8 text-xs text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      />
                      <Clock className="pointer-events-none absolute right-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-gray-400" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-gray-600 dark:text-slate-300">
                      Hora hasta
                    </label>
                    <div className="relative mt-1">
                      <input
                        type="time"
                        value={timeTo}
                        onChange={(event) => setTimeTo(event.target.value)}
                        className="h-8 w-full rounded-md border border-gray-200 bg-white pl-3 pr-8 text-xs text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      />
                      <Clock className="pointer-events-none absolute right-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-gray-400" />
                    </div>
                  </div>
                </div>
                {invalidTimeRange && (
                  <p className="mt-1 text-[10px] font-medium text-red-600 dark:text-red-400">
                    La hora hasta debe ser mayor a la hora desde.
                  </p>
                )}
              </div>

              <div className="border-t border-gray-100 dark:border-slate-800" />

              <div>
                <SectionLabel>Equipo de entrega</SectionLabel>
                <select
                  value={teamId ?? ''}
                  onChange={(event) => handleTeamChange(event.target.value)}
                  className="mt-2 h-8 w-full rounded-md border border-gray-200 bg-white px-2 text-xs text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="">Selecciona un equipo...</option>
                  {teamOptions
                    .filter((team) => team.value !== 'unassigned')
                    .map((team) => (
                      <option key={team.value} value={team.value}>
                        {team.label}
                      </option>
                    ))}
                </select>
              </div>

              <div className="border-t border-gray-100 dark:border-slate-800" />

              <div>
                <SectionLabel>Asignación de ruta</SectionLabel>
                <div
                  className="mt-2 space-y-2"
                  role="radiogroup"
                  aria-label="Asignación de ruta"
                >
                  <label
                    className={cn(
                      'flex cursor-pointer items-center gap-2 rounded-md border p-2.5 text-[11px]',
                      routeMode === 'existing'
                        ? 'border-blue-500 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-500/10'
                        : 'border-gray-200 dark:border-slate-700'
                    )}
                  >
                    <input
                      type="radio"
                      name="routeMode"
                      checked={routeMode === 'existing'}
                      onChange={() => setRouteMode('existing')}
                      className="h-3 w-3 accent-blue-600"
                    />
                    <span className="font-medium text-gray-800 dark:text-slate-200">
                      Agregar a una ruta existente
                    </span>
                  </label>

                  {routeMode === 'existing' && (
                    <>
                      <select
                        value={routeId ?? ''}
                        onChange={(event) =>
                          handleRouteChange(event.target.value)
                        }
                        className="h-9 w-full rounded-md border border-gray-200 bg-white px-2 text-xs text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <option value="">Selecciona una ruta...</option>
                        {availableRoutes.map((route) => (
                          <option key={route.id} value={route.id}>
                            {route.name} · {route.code}
                          </option>
                        ))}
                      </select>
                      {selectedRoute ? (
                        <p className="text-[10px] text-gray-500 dark:text-slate-400">
                          {selectedRoute.driverName} ·{' '}
                          {selectedRoute.vehicleName} ·{' '}
                          {selectedRoute.totalStops} entregas asignadas
                        </p>
                      ) : availableRoutes.length === 0 ? (
                        <p className="text-[10px] text-amber-600 dark:text-amber-300">
                          No hay rutas activas disponibles para la fecha y
                          equipo seleccionados.
                        </p>
                      ) : null}
                    </>
                  )}

                  <label
                    className={cn(
                      'flex cursor-pointer items-center gap-2 rounded-md border p-2.5 text-[11px]',
                      routeMode === 'individual'
                        ? 'border-blue-500 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-500/10'
                        : 'border-gray-200 dark:border-slate-700'
                    )}
                  >
                    <input
                      type="radio"
                      name="routeMode"
                      checked={routeMode === 'individual'}
                      onChange={() => {
                        setRouteMode('individual');
                        setRouteId(null);
                      }}
                      className="h-3 w-3 accent-blue-600"
                    />
                    <span className="font-medium text-gray-800 dark:text-slate-200">
                      Programar entrega individual
                    </span>
                  </label>

                  <p className="text-[10px] text-gray-500 dark:text-slate-400">
                    La incorporación a la ruta estará sujeta a validación de
                    disponibilidad y estado operativo.
                  </p>
                </div>
              </div>

              <div className="border-t border-gray-100 dark:border-slate-800" />

              <div>
                <SectionLabel>Observaciones (opcional)</SectionLabel>
                <textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  rows={2}
                  placeholder="Indicaciones adicionales al equipo de entrega..."
                  className="mt-2 w-full resize-none rounded-md border border-gray-200 bg-white px-3 py-2 text-xs text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                />
              </div>
            </div>
          )}

          {/* PASO 3 · CONFIRMACIÓN */}
          {step === 3 && selectedDispatch && (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <SectionLabel>Información del cliente</SectionLabel>
                  <p className="mt-1 text-xs font-semibold text-gray-900 dark:text-slate-100">
                    {selectedDispatch.clientName}
                  </p>
                  <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                    {selectedDispatch.code} · {selectedDispatch.orderNumber}
                  </p>
                  <p className="mt-1 text-[10px] text-gray-500 dark:text-slate-400">
                    {zoneCityLabel(selectedDispatch)}
                  </p>
                  <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                    {selectedDispatch.addressLine}
                  </p>
                  <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                    Referencia: {selectedDispatch.addressReference}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    toast('Ubicación de entrega', {
                      description: `${selectedDispatch.deliveryCity} · ${selectedDispatch.addressLine}`,
                    })
                  }
                  aria-label="Ver ubicación"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-gray-200 text-gray-500 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <MapPin className="h-3 w-3" />
                </button>
              </div>

              <div className="border-t border-gray-100 dark:border-slate-800" />

              <div>
                <SectionLabel>Programación de entrega</SectionLabel>
                <p className="mt-1 text-xs font-semibold text-gray-900 dark:text-slate-100">
                  {formatDateWithWeekday(date)}
                </p>
                <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                  Horario previsto: {timeFrom}–{timeTo}
                </p>
              </div>

              <div className="border-t border-gray-100 dark:border-slate-800" />

              <ProductList
                dispatch={selectedDispatch}
                label="Productos a entregar"
              />

              <div className="border-t border-gray-100 dark:border-slate-800" />

              <div>
                <SectionLabel>Equipo de entrega</SectionLabel>
                <div className="mt-1.5 flex items-start gap-2">
                  <Truck className="mt-0.5 h-3.5 w-3.5 text-gray-400" />
                  <div>
                    <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                      {selectedTeamLabel ?? 'Sin asignar'}
                    </p>
                    <p className="text-[10px] text-gray-500 dark:text-slate-400">
                      Bodega {selectedDispatch.warehouseCity} —{' '}
                      {selectedDispatch.warehouseCode}
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-t border-gray-100 dark:border-slate-800" />

              <div>
                <SectionLabel>Ruta asignada</SectionLabel>
                {routeMode === 'existing' && selectedRoute ? (
                  <>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                        {selectedRoute.name}{' '}
                        <span className="text-[10px] font-normal text-gray-500 dark:text-slate-400">
                          · {selectedRoute.code}
                        </span>
                      </p>
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium leading-none text-white',
                          selectedRoute.status === 'COMPLETED'
                            ? 'bg-emerald-600'
                            : selectedRoute.status === 'IN_ROUTE'
                              ? 'bg-blue-600'
                              : 'bg-slate-600'
                        )}
                      >
                        {routeStatusLabel(selectedRoute.status)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                      Entregas asignadas:{' '}
                      {selectedDispatch.status === 'SCHEDULED' &&
                      selectedDispatch.routeId === selectedRoute.id
                        ? selectedRoute.totalStops
                        : `${selectedRoute.totalStops} → ${
                            selectedRoute.totalStops + 1
                          }`}
                    </p>
                    {selectedRoute.status === 'IN_ROUTE' && (
                      <div className="mt-2 flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                        <span>
                          La ruta está en curso. El equipo deberá recoger las{' '}
                          {selectedDispatch.units} unidades en bodega antes de
                          realizar esta entrega.
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="mt-1.5 text-[10px] text-gray-500 dark:text-slate-400">
                    Entrega individual — se creará una ruta dedicada para esta
                    orden.
                  </p>
                )}
              </div>

              <div className="border-t border-gray-100 dark:border-slate-800" />

              <div>
                <SectionLabel>Observaciones</SectionLabel>
                <p className="mt-1 text-[11px] text-gray-600 dark:text-slate-300">
                  {notes.trim() || 'Sin observaciones adicionales.'}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-gray-100 px-5 py-3 dark:border-slate-800">
          <Button
            variant="outline"
            size="sm"
            onClick={handleBack}
            className="h-8 text-xs"
          >
            {step === 1 ? 'Cancelar' : 'Anterior'}
          </Button>
          <Button
            size="sm"
            disabled={!canContinue}
            onClick={handleNext}
            className="h-8 bg-blue-600 text-xs text-gray-50 hover:bg-blue-700 disabled:opacity-50 dark:text-slate-100"
          >
            {step === 3 ? 'Confirmar programación' : 'Continuar'}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
