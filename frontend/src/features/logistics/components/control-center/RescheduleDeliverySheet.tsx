'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  RotateCcw,
  ShieldCheck,
  UserCheck,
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
  CustodyOption,
  Dispatch,
  LogisticsRoute,
  RescheduleDeliveryPayload,
  RouteAssignmentMode,
} from '../../types/logistics.types';
import {
  addMinutesToTime,
  formatDateWithWeekday,
  formatLongDate,
} from '../../utils/logistics-format';
import { DispatchStatusBadge } from './DispatchStatusBadge';

type Step = 1 | 2 | 3;

interface Props {
  dispatch: Dispatch | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  routes: LogisticsRoute[];
  teamOptions: Array<{ value: string; label: string }>;
  onBackToDetail?: (dispatch: Dispatch) => void;
  onConfirm: (dispatch: Dispatch, payload: RescheduleDeliveryPayload) => void;
}

const STEPS: Array<{ value: Step; label: string }> = [
  { value: 1, label: 'Motivo' },
  { value: 2, label: 'Fecha y horario' },
  { value: 3, label: 'Asignación' },
];

const RESCHEDULE_REASONS = [
  'Solicitud del cliente',
  'Cliente no disponible en el horario',
  'Retraso del equipo de entrega',
  'Falta de disponibilidad de vehículo',
  'Condiciones climáticas',
  'Otro',
];

const CUSTODY_OPTIONS: Array<{
  value: CustodyOption;
  title: string;
  description: string;
  icon: typeof ShieldCheck;
}> = [
  {
    value: 'keep',
    title: 'Mantener custodia con el equipo actual',
    description:
      'El equipo conserva la mercadería y realizará la entrega en la nueva fecha.',
    icon: ShieldCheck,
  },
  {
    value: 'return',
    title: 'Devolver mercadería a bodega',
    description:
      'La mercadería regresa a bodega para su posterior preparación y despacho.',
    icon: RotateCcw,
  },
  {
    value: 'transfer',
    title: 'Transferir custodia a otro equipo',
    description:
      'Otro equipo recibe la mercadería y asume la entrega en la nueva fecha.',
    icon: UserCheck,
  },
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

function timeWindowLabel(timeWindow: string | null): string {
  if (!timeWindow) {
    return 'Por definir';
  }
  return timeWindow.replace('-', '–');
}

function parseTimeWindow(timeWindow: string | null): {
  from: string;
  to: string;
} {
  if (!timeWindow) {
    return { from: '', to: '' };
  }
  const [start, end] = timeWindow.split('-');
  const from = (start ?? '').trim();
  const to = (end ?? '').trim() || (from ? addMinutesToTime(from, 60) : '');
  return { from, to };
}

export function RescheduleDeliverySheet({
  dispatch,
  open,
  onOpenChange,
  routes,
  teamOptions,
  onBackToDetail,
  onConfirm,
}: Props) {
  const [step, setStep] = useState<Step>(1);
  const [reason, setReason] = useState('');
  const [reasonDescription, setReasonDescription] = useState('');
  const [newDate, setNewDate] = useState('');
  const [timeFrom, setTimeFrom] = useState('');
  const [timeTo, setTimeTo] = useState('');
  const [teamId, setTeamId] = useState<string | null>(null);
  const [routeMode, setRouteMode] =
    useState<RouteAssignmentMode>('existing');
  const [routeId, setRouteId] = useState<string | null>(null);
  const [custodyOption, setCustodyOption] = useState<CustodyOption | null>(
    null
  );

  useEffect(() => {
    if (!open || !dispatch) {
      return;
    }
    setStep(1);
    setReason('');
    setReasonDescription('');
    setNewDate(dispatch.date);
    const parsedWindow = parseTimeWindow(dispatch.timeWindow);
    setTimeFrom(parsedWindow.from);
    setTimeTo(parsedWindow.to);
    setTeamId(dispatch.teamId);
    setRouteMode(dispatch.routeId ? 'existing' : 'individual');
    setRouteId(dispatch.routeId);
    setCustodyOption(dispatch.status === 'IN_ROUTE' ? 'keep' : null);
  }, [dispatch, open]);

  const isInRoute = dispatch?.status === 'IN_ROUTE';
  const allowUnassigned = Boolean(
    dispatch && (!isInRoute || custodyOption === 'return')
  );

  const assignableTeams = useMemo(
    () => teamOptions.filter((team) => team.value !== 'unassigned'),
    [teamOptions]
  );

  const availableRoutes = useMemo(() => {
    if (!dispatch) {
      return [];
    }
    return routes.filter(
      (route) =>
        route.status !== 'COMPLETED' &&
        route.date === newDate &&
        route.warehouseCode === dispatch.warehouseCode &&
        (!teamId || route.teamId === teamId)
    );
  }, [dispatch, newDate, routes, teamId]);

  const selectedRoute = useMemo(
    () => availableRoutes.find((route) => route.id === routeId) ?? null,
    [availableRoutes, routeId]
  );

  const currentRoute = useMemo(
    () =>
      dispatch?.routeId
        ? routes.find((route) => route.id === dispatch.routeId) ?? null
        : null,
    [dispatch, routes]
  );

  const selectedTeamLabel =
    assignableTeams.find((team) => team.value === teamId)?.label ?? null;

  const currentTeamLabel = dispatch?.teamName
    ? `${dispatch.teamName}${
        dispatch.vehicleName ? ` · ${dispatch.vehicleName}` : ''
      }`
    : 'Sin asignar';

  const targetTeamLabel =
    routeMode === 'unassigned'
      ? 'Sin asignar'
      : selectedTeamLabel ?? (teamId ? 'Equipo seleccionado' : 'Por seleccionar');

  const currentRouteLabel = currentRoute
    ? `${currentRoute.name} · ${currentRoute.code}`
    : 'Sin ruta asignada';

  const targetRouteLabel =
    routeMode === 'unassigned'
      ? 'Sin ruta asignada'
      : routeMode === 'individual'
        ? 'Ruta individual'
        : selectedRoute
          ? `${selectedRoute.name} · ${selectedRoute.code}`
          : 'Por seleccionar';

  const invalidTimeRange = Boolean(
    timeFrom && timeTo && timeTo <= timeFrom
  );

  const step1Valid = Boolean(reason) && reasonDescription.trim().length > 0;
  const step2Valid =
    Boolean(newDate && timeFrom && timeTo) && !invalidTimeRange;

  const transferInvalid = Boolean(
    isInRoute &&
      custodyOption === 'transfer' &&
      dispatch &&
      (!teamId || teamId === dispatch.teamId)
  );
  const custodyValid = !isInRoute || custodyOption !== null;
  const routeSelectionValid =
    routeMode !== 'existing' || Boolean(selectedRoute);
  const step3Valid =
    custodyValid &&
    !transferInvalid &&
    (routeMode === 'unassigned'
      ? allowUnassigned
      : Boolean(teamId) && routeSelectionValid);

  const canContinue =
    step === 1 ? step1Valid : step === 2 ? step2Valid : step3Valid;

  const handleDateChange = (value: string) => {
    setNewDate(value);
    if (routeId) {
      const route = routes.find((candidate) => candidate.id === routeId);
      if (
        route &&
        (route.date !== value ||
          (dispatch && route.warehouseCode !== dispatch.warehouseCode))
      ) {
        setRouteId(null);
      }
    }
  };

  const handleTeamChange = (value: string) => {
    const nextTeamId = value || null;
    setTeamId(nextTeamId);
    if (routeId) {
      const route = routes.find((candidate) => candidate.id === routeId);
      if (route && route.teamId !== value) {
        setRouteId(null);
      }
    }
    if (dispatch && isInRoute) {
      if (custodyOption === 'keep' && nextTeamId !== dispatch.teamId) {
        setCustodyOption(nextTeamId ? 'transfer' : 'return');
      } else if (
        custodyOption === 'transfer' &&
        nextTeamId === dispatch.teamId
      ) {
        setCustodyOption('keep');
      }
    }
  };

  const handleCustodyChange = (value: CustodyOption) => {
    if (!dispatch) {
      return;
    }
    setCustodyOption(value);
    if (value === 'keep') {
      setTeamId(dispatch.teamId);
      if (routeId) {
        const route = routes.find((candidate) => candidate.id === routeId);
        if (route && route.teamId !== dispatch.teamId) {
          setRouteId(null);
        }
      }
      if (routeMode === 'unassigned') {
        setRouteMode('existing');
      }
    }
    if (value === 'transfer') {
      if (routeMode === 'unassigned') {
        setRouteMode('existing');
      }
      if (teamId === dispatch.teamId) {
        setTeamId(null);
        setRouteId(null);
      }
    }
  };

  const handleRouteModeChange = (mode: RouteAssignmentMode) => {
    setRouteMode(mode);
    if (mode === 'unassigned') {
      setRouteId(null);
      setTeamId(null);
    }
  };

  const handleRouteChange = (value: string) => {
    const nextRouteId = value || null;
    setRouteId(nextRouteId);
    if (nextRouteId) {
      const nextRoute = routes.find((route) => route.id === nextRouteId);
      if (nextRoute) {
        setTeamId(nextRoute.teamId);
        if (dispatch && isInRoute) {
          if (
            custodyOption === 'keep' &&
            nextRoute.teamId !== dispatch.teamId
          ) {
            setCustodyOption('transfer');
          } else if (
            custodyOption === 'transfer' &&
            nextRoute.teamId === dispatch.teamId
          ) {
            setCustodyOption('keep');
          }
        }
      }
    }
  };

  const handleNext = () => {
    if (!canContinue) {
      return;
    }
    if (step === 1) {
      setStep(2);
      return;
    }
    if (step === 2) {
      setStep(3);
      return;
    }
    if (step === 3 && dispatch) {
      onConfirm(dispatch, {
        dispatchId: dispatch.id,
        reason,
        reasonDescription: reasonDescription.trim(),
        newDate,
        timeFrom,
        timeTo,
        teamId: routeMode === 'unassigned' ? null : teamId,
        routeMode,
        routeId: routeMode === 'existing' ? routeId : null,
        custodyOption: isInRoute ? custodyOption : null,
      });
      onOpenChange(false);
    }
  };

  const handleBack = () => {
    if (step === 1) {
      if (dispatch && onBackToDetail) {
        onBackToDetail(dispatch);
      }
      onOpenChange(false);
      return;
    }
    setStep((current) => (current - 1) as Step);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
      >
        {dispatch && (
          <>
            <SheetHeader className="border-b border-gray-100 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2 pr-6">
                <SheetTitle className="text-base">
                  Reprogramar entrega
                </SheetTitle>
                <DispatchStatusBadge status={dispatch.status} />
              </div>
              <SheetDescription className="text-[10px]">
                {dispatch.code} · {dispatch.orderNumber} · {dispatch.orderCode}
              </SheetDescription>
            </SheetHeader>

            <StepIndicator step={step} />

            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
              {step === 1 && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-gray-200 bg-gray-50/60 p-3 dark:border-slate-700 dark:bg-slate-800/40">
                    <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                      {dispatch.clientName}
                    </p>
                    <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                      {dispatch.zone}, {dispatch.warehouseCity} ·{' '}
                      {dispatch.units} unidades
                    </p>
                    <p className="mt-1 text-[10px] text-gray-600 dark:text-slate-300">
                      Fecha actual: {formatLongDate(dispatch.date)} · Horario:{' '}
                      {timeWindowLabel(dispatch.timeWindow)}
                    </p>
                  </div>

                  <div>
                    <SectionLabel>Motivo de la reprogramación</SectionLabel>
                    <div
                      className="mt-2 space-y-2"
                      role="radiogroup"
                      aria-label="Motivo de la reprogramación"
                    >
                      {RESCHEDULE_REASONS.map((option) => {
                        const checked = reason === option;
                        return (
                          <label
                            key={option}
                            className={cn(
                              'flex cursor-pointer items-center gap-2 rounded-md border p-2.5 text-[11px] transition-colors',
                              checked
                                ? 'border-blue-500 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-500/10'
                                : 'border-gray-200 hover:border-blue-300 dark:border-slate-700 dark:hover:border-blue-500/50'
                            )}
                          >
                            <input
                              type="radio"
                              name="reschedule-reason"
                              checked={checked}
                              onChange={() => setReason(option)}
                              className="h-3 w-3 accent-blue-600"
                            />
                            <span className="font-medium text-gray-800 dark:text-slate-200">
                              {option}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="reschedule-reason-description"
                      className="text-[10px] font-medium text-gray-600 dark:text-slate-300"
                    >
                      Descripción del motivo
                    </label>
                    <textarea
                      id="reschedule-reason-description"
                      value={reasonDescription}
                      onChange={(event) =>
                        setReasonDescription(event.target.value)
                      }
                      rows={3}
                      placeholder="Describe brevemente el motivo de la reprogramación..."
                      className="mt-1 w-full resize-none rounded-md border border-gray-200 bg-white px-3 py-2 text-xs text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    />
                    <p className="mt-1 text-[10px] text-gray-500 dark:text-slate-400">
                      Obligatorio para registrar la trazabilidad de la
                      reprogramación.
                    </p>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-gray-200 bg-gray-50/60 p-3 dark:border-slate-700 dark:bg-slate-800/40">
                    <SectionLabel>Programación actual</SectionLabel>
                    <p className="mt-1 text-xs font-semibold text-gray-900 dark:text-slate-100">
                      {formatLongDate(dispatch.date)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                      Horario previsto: {timeWindowLabel(dispatch.timeWindow)}
                    </p>
                  </div>

                  <div>
                    <SectionLabel>Nueva fecha y horario</SectionLabel>
                    <label className="mt-2 block text-[10px] font-medium text-gray-600 dark:text-slate-300">
                      Nueva fecha de entrega
                    </label>
                    <input
                      type="date"
                      value={newDate}
                      onChange={(event) =>
                        handleDateChange(event.target.value)
                      }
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
                            onChange={(event) =>
                              setTimeFrom(event.target.value)
                            }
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

                  {newDate && (
                    <p className="rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                      Nueva programación: {formatDateWithWeekday(newDate)} de{' '}
                      {timeFrom || '—'} a {timeTo || '—'}.
                    </p>
                  )}
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-blue-100 bg-blue-50/40 p-3 dark:border-blue-500/30 dark:bg-blue-500/10">
                    <SectionLabel>Resumen de la reprogramación</SectionLabel>
                    <dl className="mt-2 space-y-1.5 text-[10px]">
                      <div className="flex items-start justify-between gap-3">
                        <dt className="text-gray-500 dark:text-slate-400">
                          Fecha
                        </dt>
                        <dd className="text-right font-medium text-gray-800 dark:text-slate-200">
                          {formatLongDate(dispatch.date)} →{' '}
                          {formatLongDate(newDate)}
                        </dd>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <dt className="text-gray-500 dark:text-slate-400">
                          Horario
                        </dt>
                        <dd className="text-right font-medium text-gray-800 dark:text-slate-200">
                          {timeWindowLabel(dispatch.timeWindow)} →{' '}
                          {timeFrom}–{timeTo}
                        </dd>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <dt className="text-gray-500 dark:text-slate-400">
                          Equipo
                        </dt>
                        <dd className="text-right font-medium text-gray-800 dark:text-slate-200">
                          {currentTeamLabel} → {targetTeamLabel}
                        </dd>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <dt className="text-gray-500 dark:text-slate-400">
                          Ruta
                        </dt>
                        <dd className="text-right font-medium text-gray-800 dark:text-slate-200">
                          {currentRouteLabel} → {targetRouteLabel}
                        </dd>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <dt className="text-gray-500 dark:text-slate-400">
                          Motivo
                        </dt>
                        <dd className="text-right font-medium text-gray-800 dark:text-slate-200">
                          {reason}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {isInRoute && (
                    <div>
                      <SectionLabel>Custodia de la mercadería</SectionLabel>
                      <div
                        className="mt-2 space-y-2"
                        role="radiogroup"
                        aria-label="Custodia de la mercadería"
                      >
                        {CUSTODY_OPTIONS.map((option) => {
                          const checked = custodyOption === option.value;
                          const Icon = option.icon;
                          return (
                            <label
                              key={option.value}
                              className={cn(
                                'flex cursor-pointer items-start gap-2 rounded-md border p-2.5 text-[11px] transition-colors',
                                checked
                                  ? 'border-blue-500 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-500/10'
                                  : 'border-gray-200 hover:border-blue-300 dark:border-slate-700 dark:hover:border-blue-500/50'
                              )}
                            >
                              <input
                                type="radio"
                                name="reschedule-custody"
                                checked={checked}
                                onChange={() =>
                                  handleCustodyChange(option.value)
                                }
                                className="mt-0.5 h-3 w-3 accent-blue-600"
                              />
                              <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" />
                              <span>
                                <span className="block font-medium text-gray-800 dark:text-slate-200">
                                  {option.title}
                                </span>
                                <span className="mt-0.5 block text-[10px] text-gray-500 dark:text-slate-400">
                                  {option.description}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                      {transferInvalid && (
                        <p className="mt-1.5 flex items-start gap-1.5 text-[10px] font-medium text-red-600 dark:text-red-400">
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                          Selecciona un equipo diferente al actual para
                          transferir la custodia.
                        </p>
                      )}
                    </div>
                  )}

                  <div className="border-t border-gray-100 pt-4 dark:border-slate-800">
                    <SectionLabel>Equipo y ruta de entrega</SectionLabel>

                    {routeMode !== 'unassigned' ? (
                      <div className="mt-2">
                        <label className="block text-[10px] font-medium text-gray-600 dark:text-slate-300">
                          {isInRoute && custodyOption === 'keep'
                            ? 'Equipo que conserva la custodia'
                            : isInRoute && custodyOption === 'transfer'
                              ? 'Equipo que recibe la custodia'
                              : 'Equipo de entrega'}
                        </label>
                        <select
                          value={teamId ?? ''}
                          disabled={Boolean(isInRoute && custodyOption === 'keep')}
                          onChange={(event) =>
                            handleTeamChange(event.target.value)
                          }
                          className="mt-1 h-8 w-full rounded-md border border-gray-200 bg-white px-2 text-xs text-gray-700 outline-none focus:border-blue-500 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:disabled:bg-slate-800"
                        >
                          <option value="">Selecciona un equipo...</option>
                          {assignableTeams.map((team) => (
                            <option key={team.value} value={team.value}>
                              {team.label}
                            </option>
                          ))}
                        </select>
                        {isInRoute && custodyOption === 'keep' && (
                          <p className="mt-1 text-[10px] text-gray-500 dark:text-slate-400">
                            Se mantiene el equipo actual para conservar la
                            custodia de la mercadería.
                          </p>
                        )}
                        {isInRoute && custodyOption === 'transfer' && (
                          <p className="mt-1 text-[10px] text-gray-500 dark:text-slate-400">
                            El nuevo equipo asumirá la custodia y la entrega en
                            la fecha reprogramada.
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="mt-2 rounded-md border border-gray-200 bg-gray-50/60 px-3 py-2 text-[10px] text-gray-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
                        El despacho quedará sin equipo ni ruta asignados para la
                        nueva fecha.
                      </p>
                    )}

                    <div
                      className="mt-3 space-y-2"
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
                          name="reschedule-route-mode"
                          checked={routeMode === 'existing'}
                          onChange={() => handleRouteModeChange('existing')}
                          className="h-3 w-3 accent-blue-600"
                        />
                        <span className="font-medium text-gray-800 dark:text-slate-200">
                          Asignar a una ruta existente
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
                                {route.id === dispatch.routeId
                                  ? ' (actual)'
                                  : ''}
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
                          ) : (
                            <p className="text-[10px] text-gray-500 dark:text-slate-400">
                              Selecciona una ruta para la nueva programación.
                            </p>
                          )}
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
                          name="reschedule-route-mode"
                          checked={routeMode === 'individual'}
                          onChange={() => handleRouteModeChange('individual')}
                          className="h-3 w-3 accent-blue-600"
                        />
                        <span className="font-medium text-gray-800 dark:text-slate-200">
                          Programar entrega individual
                        </span>
                      </label>

                      {allowUnassigned && (
                        <label
                          className={cn(
                            'flex cursor-pointer items-center gap-2 rounded-md border p-2.5 text-[11px]',
                            routeMode === 'unassigned'
                              ? 'border-blue-500 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-500/10'
                              : 'border-gray-200 dark:border-slate-700'
                          )}
                        >
                          <input
                            type="radio"
                            name="reschedule-route-mode"
                            checked={routeMode === 'unassigned'}
                            onChange={() =>
                              handleRouteModeChange('unassigned')
                            }
                            className="h-3 w-3 accent-blue-600"
                          />
                          <span className="font-medium text-gray-800 dark:text-slate-200">
                            Dejar sin asignar
                          </span>
                        </label>
                      )}
                    </div>

                    {routeMode === 'individual' && (
                      <p className="mt-1.5 text-[10px] text-gray-500 dark:text-slate-400">
                        Se creará una ruta dedicada para esta orden en la nueva
                        fecha.
                      </p>
                    )}
                    {routeMode === 'existing' &&
                      !selectedRoute &&
                      availableRoutes.length > 0 && (
                        <p className="mt-1.5 text-[10px] text-amber-600 dark:text-amber-300">
                          Debes seleccionar una ruta para continuar.
                        </p>
                      )}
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
                {step === 3 ? 'Confirmar reprogramación' : 'Continuar'}
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
