'use client';

import { Fragment, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileDown,
  History,
  RefreshCw,
  RotateCcw,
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
  Incident,
  IncidentAction,
  IncidentActionType,
} from '../../types/incidents.types';
import { formatNumericDate } from '../../utils/logistics-format';
import {
  actionStageLabel,
  buildResolutionObservation,
  computeIncidentTotals,
  computeProductProgress,
  getIncidentRequirements,
  INCIDENT_ACTION_LABEL,
  INCIDENT_WAREHOUSES,
  isDeliveryFailureMotive,
  isIncidentResolvable,
  isPlanProjectedResolvable,
  nextOrderCode,
  unitLabel,
} from '../../utils/incidents';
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
  onOpenDetail: (incident: Incident) => void;
  onExecuteAction: (incident: Incident, actionId: string) => void;
  onResolve: (incident: Incident) => void;
}

const ACTION_ICON: Record<IncidentActionType, typeof Truck> = {
  CONTINUE_DELIVERY: Truck,
  RESCHEDULE: CalendarDays,
  RETURN_TO_WAREHOUSE: RotateCcw,
  REPLACEMENT: RefreshCw,
};

const ACTIVITY_DOT: Record<string, string> = {
  neutral: 'bg-gray-400',
  info: 'bg-blue-500',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
};

const REPLACEMENT_STAGES = [
  'Reserva',
  'Preparación',
  'Despacho',
  'Entrega',
] as const;

function FieldInline({ label, value }: { label: string; value: string }) {
  return (
    <p className="text-xs text-gray-600 dark:text-slate-300">
      <span className="text-gray-400 dark:text-slate-500">{label}: </span>
      <span className="font-medium text-gray-800 dark:text-slate-200">
        {value}
      </span>
    </p>
  );
}

function ActionStatusChip({ action }: { action: IncidentAction }) {
  const executed = action.status === 'EXECUTED';
  const bluePending =
    !executed &&
    action.type === 'REPLACEMENT' &&
    action.replacementStage !== 'DESPACHO';
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-medium leading-none',
        executed
          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
          : bluePending
            ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300'
            : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
      )}
    >
      {actionStageLabel(action)}
    </span>
  );
}

function ReplacementSteps({ action }: { action: IncidentAction }) {
  const executed = action.status === 'EXECUTED';
  const states: Array<'done' | 'current' | 'pending'> = executed
    ? ['done', 'done', 'done', 'done']
    : action.replacementStage === 'DESPACHO'
      ? ['done', 'done', 'current', 'pending']
      : ['done', 'current', 'pending', 'pending'];
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {REPLACEMENT_STAGES.map((stage, index) => (
        <Fragment key={stage}>
          {index > 0 && (
            <span className="text-xs text-gray-300 dark:text-slate-600">
              →
            </span>
          )}
          <span
            className={cn(
              'rounded-md border px-2 py-0.5 text-xs font-medium',
              states[index] === 'done'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                : states[index] === 'current'
                  ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/40 dark:bg-blue-500/10 dark:text-blue-300'
                  : 'border-gray-200 bg-gray-50 text-gray-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
            )}
          >
            {stage}
          </span>
        </Fragment>
      ))}
    </div>
  );
}

function ProductCheckMarks({ action }: { action: IncidentAction }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-emerald-700 dark:text-emerald-300">
      {action.evidenceRegistered !== false && (
        <span className="inline-flex items-center gap-1">
          <CheckCircle2 className="h-3 w-3" />
          Evidencias fotográficas registradas
        </span>
      )}
      {action.signatureRegistered !== false && (
        <span className="inline-flex items-center gap-1">
          <CheckCircle2 className="h-3 w-3" />
          Firma del receptor registrada
        </span>
      )}
    </div>
  );
}

export function IncidentTrackingSheet({
  incident,
  open,
  onOpenChange,
  onOpenDetail,
  onExecuteAction,
  onResolve,
}: Props) {
  const [showActivity, setShowActivity] = useState(false);

  useEffect(() => {
    setShowActivity(false);
  }, [incident?.id]);

  if (!incident) {
    return null;
  }

  const isResolved = incident.status === 'RESOLVED';
  const totals = computeIncidentTotals(incident);
  const progress = computeProductProgress(incident);
  const actions = incident.resolution.actions;
  const plannedCount = actions.length;
  const executedCount = actions.filter(
    (action) => action.status === 'EXECUTED'
  ).length;
  const pendingCount = plannedCount - executedCount;
  const executionPercent =
    plannedCount === 0 ? 0 : (executedCount / plannedCount) * 100;
  const requirements = getIncidentRequirements(incident);
  const resolvable = isIncidentResolvable(incident);

  const originalDenominator = Math.max(1, totals.original);
  const deliveredPercent = Math.min(
    100,
    (totals.deliveredToClient / originalDenominator) * 100
  );
  const pendingPercent = Math.min(
    100,
    (totals.pendingDelivery / originalDenominator) * 100
  );
  const damagedPercent = Math.min(
    100,
    (totals.damagedUnderCustody / originalDenominator) * 100
  );
  const finalCompletionPercent = Math.min(
    100,
    ((totals.deliveredToClient + totals.rescheduled) / originalDenominator) *
      100
  );

  const findProduct = (productId: string) =>
    incident.products.find((product) => product.id === productId) ?? null;

  const actionLines = (action: IncidentAction) =>
    action.quantities.map((item) => ({
      product: findProduct(item.productId),
      quantity: item.quantity,
    }));

  const actionTotal = (action: IncidentAction) =>
    action.quantities.reduce((sum, item) => sum + item.quantity, 0);

  const warehouseFor = (code: string | undefined) =>
    INCIDENT_WAREHOUSES.find((warehouse) => warehouse.code === code) ??
    incident.warehouse;

  const openRelatedDocument = (label: string) => {
    toast(label, {
      description: `${incident.code} · ${incident.client.name}`,
    });
  };

  const exportExpediente = () => {
    const blob = new Blob([JSON.stringify(incident, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `expediente-${incident.code}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Expediente exportado.', {
      description: `${incident.code} · ${incident.client.name}`,
    });
  };

  const renderActionCard = (action: IncidentAction, index: number) => {
    const Icon = ACTION_ICON[action.type];
    const executed = action.status === 'EXECUTED';
    const lines = actionLines(action);
    const total = actionTotal(action);

    return (
      <div
        key={action.id}
        className="rounded-lg border border-gray-200 p-3 dark:border-slate-700"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <Icon className="h-3.5 w-3.5 shrink-0 text-gray-500 dark:text-slate-400" />
            <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
              Acción {String(index + 1).padStart(2, '0')} —{' '}
              {INCIDENT_ACTION_LABEL[action.type]}
            </p>
          </div>
          <ActionStatusChip action={action} />
        </div>

        {action.type === 'CONTINUE_DELIVERY' && executed && (
          <>
            <p className="mt-1.5 text-xs text-gray-600 dark:text-slate-300">
              {lines
                .map(
                  (line) =>
                    `${line.product?.name ?? 'Producto'}: ${unitLabel(
                      line.quantity
                    )} entregadas`
                )
                .join(' · ')}{' '}
              ·{' '}
              <span className="font-medium text-gray-800 dark:text-slate-200">
                Total entregado:{' '}
                {unitLabel(action.totalDelivered ?? total)}
              </span>
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
              Responsable: {action.executedBy ?? incident.team.driverName} ·
              Fecha de ejecución:{' '}
              {action.executedAt ??
                `${formatNumericDate(incident.date)} — ${incident.time}`}
            </p>
            <ProductCheckMarks action={action} />
            <button
              type="button"
              onClick={() => openRelatedDocument('Ver comprobante de entrega')}
              className="mt-2 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              Ver comprobante de entrega
            </button>
          </>
        )}

        {action.type === 'CONTINUE_DELIVERY' && !executed && (
          <>
            <p className="mt-1.5 text-xs text-gray-600 dark:text-slate-300">
              {lines
                .map(
                  (line) =>
                    `${line.product?.name ?? 'Producto'}: ${unitLabel(
                      line.quantity
                    )} autorizadas`
                )
                .join(' · ')}
            </p>
            <p className="mt-0.5 text-xs text-gray-600 dark:text-slate-300">
              Total autorizado: {unitLabel(total)}
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
              Responsable: {incident.team.driverName} —{' '}
              {incident.team.vehicleName}
            </p>
            {action.instructions && (
              <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                Instrucciones: {action.instructions}
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => openRelatedDocument('Ver orden de entrega')}
                className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                Ver orden de entrega
              </button>
              <Button
                size="sm"
                onClick={() => onExecuteAction(incident, action.id)}
                className="h-7 bg-blue-600 px-2.5 text-xs text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                Registrar entrega
              </Button>
            </div>
          </>
        )}

        {action.type === 'RESCHEDULE' && (
          <>
            <p className="mt-1.5 text-xs text-gray-600 dark:text-slate-300">
              {unitLabel(total)} a reprogramar · Nueva fecha:{' '}
              {formatNumericDate(action.newDate ?? incident.date)} · Horario:{' '}
              {action.timeFrom ?? '—'}–{action.timeTo ?? '—'}
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
              Responsable: {action.teamName ?? incident.team.driverName}
              {action.vehicleName ? ` — ${action.vehicleName}` : ''} · Ruta:{' '}
              {action.routeName ?? 'Ruta individual'}
              {action.routeCode ? ` — ${action.routeCode}` : ''}
            </p>
            {executed ? (
              <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                Fecha de ejecución: {action.executedAt ?? '—'}
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    openRelatedDocument('Ver programación de entrega')
                  }
                  className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  Ver programación
                </button>
                <Button
                  size="sm"
                  onClick={() => onExecuteAction(incident, action.id)}
                  className="h-7 bg-blue-600 px-2.5 text-xs text-gray-50 hover:bg-blue-700 dark:text-slate-100"
                >
                  Confirmar reprogramación
                </Button>
              </div>
            )}
          </>
        )}

        {action.type === 'RETURN_TO_WAREHOUSE' && !executed && (
          <>
            {lines.map((line, lineIndex) => (
              <p
                key={`${action.id}-line-${lineIndex}`}
                className="mt-1.5 text-xs text-gray-600 dark:text-slate-300"
              >
                Orden de retorno: {action.orderCode ?? nextOrderCode(incident, 'OR')}{' '}
                · Producto: {line.product?.name ?? 'Producto'} (SKU:{' '}
                {line.product?.sku ?? '—'}) · Cantidad:{' '}
                {unitLabel(line.quantity)} · Condición:{' '}
                {line.product?.affectedNote ?? 'Producto dañado'}
              </p>
            ))}
            <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
              Bodega de destino:{' '}
              {warehouseFor(action.destinationWarehouseCode).city} —{' '}
              {warehouseFor(action.destinationWarehouseCode).code} · Custodia
              actual: {incident.custody.responsible} —{' '}
              {incident.custody.vehicle} · Fecha prevista:{' '}
              {formatNumericDate(action.expectedDate ?? incident.date)} ·
              Horario previsto: {action.expectedTimeFrom ?? '—'}–
              {action.expectedTimeTo ?? '—'}
            </p>
            <div className="mt-2">
              <IncidentInfoNote
                tone="warning"
                icon={<AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />}
              >
                {total === 1
                  ? 'La unidad permanece bajo custodia del transportista hasta que bodega confirme su recepción.'
                  : 'Las unidades permanecen bajo custodia del transportista hasta que bodega confirme su recepción.'}
              </IncidentInfoNote>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => openRelatedDocument('Ver orden de retorno')}
                className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                Ver orden de retorno
              </button>
              <Button
                size="sm"
                onClick={() => onExecuteAction(incident, action.id)}
                className="h-7 bg-blue-600 px-2.5 text-xs text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                Confirmar recepción
              </Button>
            </div>
          </>
        )}

        {action.type === 'RETURN_TO_WAREHOUSE' && executed && (
          <>
            <p className="mt-1.5 text-xs text-gray-600 dark:text-slate-300">
              Orden de retorno: {action.orderCode ?? nextOrderCode(incident, 'OR')}{' '}
              · Producto:{' '}
              {lines
                .map((line) => line.product?.name ?? 'Producto')
                .join(', ')}{' '}
              · Cantidad retornada: {unitLabel(total)}
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
              Bodega receptora:{' '}
              {warehouseFor(action.destinationWarehouseCode).city} —{' '}
              {warehouseFor(action.destinationWarehouseCode).code} · Fecha de
              recepción: {action.receivedAt ?? action.executedAt ?? '—'}
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
              Recepción confirmada por Bodega · Condición:{' '}
              {action.receivedCondition ?? 'Producto dañado'} · Estado de
              inventario:{' '}
              {action.inventoryStatus ??
                'No disponible — pendiente de evaluación'}
            </p>
            <div className="mt-2">
              <IncidentInfoNote>
                {action.receivedCondition
                  ?.toLowerCase()
                  .includes('dañado') ||
                action.inventoryStatus?.startsWith('No disponible')
                  ? total === 1
                    ? 'La unidad dañada no se encuentra disponible para venta.'
                    : 'Las unidades dañadas no se encuentran disponibles para venta.'
                  : 'La mercadería retornada quedó disponible para venta tras la verificación en bodega.'}
              </IncidentInfoNote>
            </div>
            <button
              type="button"
              onClick={() => openRelatedDocument('Ver orden de retorno')}
              className="mt-2 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              Ver orden de retorno
            </button>
          </>
        )}

        {action.type === 'REPLACEMENT' && !executed && (
          <>
            {lines.map((line, lineIndex) => {
              const origin = warehouseFor(action.warehouseCode);
              return (
                <p
                  key={`${action.id}-line-${lineIndex}`}
                  className="mt-1.5 text-xs text-gray-600 dark:text-slate-300"
                >
                  Orden de reposición:{' '}
                  {action.orderCode ?? nextOrderCode(incident, 'REP')} ·
                  Producto: {line.product?.name ?? 'Producto'} (SKU:{' '}
                  {line.product?.sku ?? '—'}) · Cantidad:{' '}
                  {unitLabel(line.quantity)} · Bodega de origen: {origin.city}{' '}
                  — {origin.code} · Valor comercial adicional: $0,00
                </p>
              );
            })}
            <ReplacementSteps action={action} />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => openRelatedDocument('Ver orden de reposición')}
                className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                Ver orden de reposición
              </button>
              <Button
                size="sm"
                onClick={() => onExecuteAction(incident, action.id)}
                className="h-7 bg-blue-600 px-2.5 text-xs text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                {action.replacementStage === 'DESPACHO'
                  ? 'Confirmar entrega'
                  : 'Pasar a despacho'}
              </Button>
            </div>
          </>
        )}

        {action.type === 'REPLACEMENT' && executed && (
          <>
            <p className="mt-1.5 text-xs text-gray-600 dark:text-slate-300">
              Orden de reposición:{' '}
              {action.orderCode ?? nextOrderCode(incident, 'REP')} · Producto:{' '}
              {lines
                .map((line) => line.product?.name ?? 'Producto')
                .join(', ')}{' '}
              · Cantidad entregada: {unitLabel(total)}
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
              Bodega de origen:{' '}
              {warehouseFor(action.warehouseCode).city} —{' '}
              {warehouseFor(action.warehouseCode).code} · Fecha de entrega:{' '}
              {action.deliveredAt ?? action.executedAt ?? '—'}
            </p>
            <ReplacementSteps action={action} />
            <ProductCheckMarks action={action} />
            <button
              type="button"
              onClick={() =>
                openRelatedDocument('Ver comprobante de reposición')
              }
              className="mt-2 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              Ver comprobante de reposición
            </button>
          </>
        )}
      </div>
    );
  };

  const renderActivityHistory = () => (
    <section className="py-3">
      <button
        type="button"
        onClick={() => setShowActivity((value) => !value)}
        className="flex w-full items-center justify-between gap-2 py-1 text-left"
      >
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-700 dark:text-slate-300">
          <History className="h-3.5 w-3.5 text-gray-400" />
          Historial de actividad ({incident.activity.length} eventos)
        </span>
        {showActivity ? (
          <ChevronUp className="h-3.5 w-3.5 text-gray-400" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
        )}
      </button>

      {showActivity && (
        <ul className="mt-2 space-y-2.5">
          {incident.activity.map((entry) => (
            <li key={entry.id} className="flex gap-2">
              <span
                className={cn(
                  'mt-1 h-1.5 w-1.5 shrink-0 rounded-full',
                  ACTIVITY_DOT[entry.tone] ?? 'bg-gray-400'
                )}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-x-2">
                  <p className="text-xs font-medium text-gray-800 dark:text-slate-200">
                    {entry.title}
                  </p>
                  <span className="whitespace-nowrap text-xs text-gray-400 dark:text-slate-500">
                    {entry.at}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                  {entry.description}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  const renderActionsSection = () => (
    <section>
      <IncidentSectionLabel>
        {isResolved
          ? 'Acciones de resolución ejecutadas'
          : 'Acciones de resolución'}
      </IncidentSectionLabel>
      {actions.length === 0 ? (
        <div className="mt-2 rounded-lg border border-dashed border-gray-300 px-3 py-6 text-center text-xs text-gray-500 dark:border-slate-700 dark:text-slate-400">
          No hay acciones de resolución registradas.
        </div>
      ) : (
        <div className="mt-2 space-y-2">
          {actions.map((action, index) => renderActionCard(action, index))}
        </div>
      )}
    </section>
  );

  const validationItems: string[] = [];
  if (actions.some((action) => action.type === 'CONTINUE_DELIVERY')) {
    validationItems.push(
      isDeliveryFailureMotive(incident.motive)
        ? 'Mercadería original entregada'
        : 'Mercadería original sin afectación entregada'
    );
  }
  if (actions.some((action) => action.type === 'RESCHEDULE')) {
    validationItems.push('Entrega reprogramada confirmada');
  }
  if (actions.some((action) => action.type === 'RETURN_TO_WAREHOUSE')) {
    validationItems.push(
      totals.damaged > 0
        ? 'Mercadería dañada recibida en bodega'
        : 'Mercadería retornada recibida en bodega'
    );
  }
  if (actions.some((action) => action.type === 'REPLACEMENT')) {
    validationItems.push('Producto de reposición entregado');
  }
  validationItems.push(
    'Custodia del transportista regularizada',
    'Todas las acciones ejecutadas',
    'Evidencias y documentos registrados'
  );

  const projectedResolvable = isPlanProjectedResolvable(incident, actions);
  const canResolveNow = resolvable || projectedResolvable;
  const resolveLabel =
    pendingCount > 0 ? 'Completar y resolver' : 'Resolver incidencia';

  const finalStats: Array<{
    label: string;
    value: string;
    tone?: 'default' | 'success';
  }> = [
    {
      label: 'Unidades del despacho original',
      value: `${totals.original}`,
    },
    {
      label: 'Entregadas al cliente',
      value: `${totals.deliveredToClient}`,
      tone: 'success',
    },
    {
      label: 'Pendientes de entrega',
      value: `${totals.pendingDelivery}`,
    },
    {
      label: 'Bajo custodia del transportista',
      value: `${totals.custodyUnderTransporter}`,
    },
    ...(totals.rescheduled > 0
      ? [
          {
            label: 'Unidades reprogramadas',
            value: `${totals.rescheduled}`,
          },
        ]
      : [
          {
            label: 'Unidades dañadas retornadas',
            value: `${totals.returned}`,
          },
        ]),
  ];

  const hasReturnAction = actions.some(
    (action) => action.type === 'RETURN_TO_WAREHOUSE'
  );
  const hasReplacementAction = actions.some(
    (action) => action.type === 'REPLACEMENT'
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl"
      >
        <SheetHeader className="border-b border-gray-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2 pr-6">
            <SheetTitle className="text-lg">
              {isResolved
                ? 'Incidencia resuelta'
                : 'Seguimiento de incidencia'}
            </SheetTitle>
            <IncidentStatusBadge status={incident.status} />
          </div>
          <SheetDescription className="text-xs">
            {incident.code} · {incident.dispatchCode} ·{' '}
            {incident.orderCode}
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-4 pt-4">
          {isResolved && (
            <section className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                    Incidencia resuelta correctamente
                  </p>
                  <p className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-300">
                    Todas las acciones de resolución han sido ejecutadas y la
                    mercadería se encuentra regularizada.
                  </p>
                </div>
              </div>
              <div className="mt-3 border-t border-emerald-200 pt-2 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:text-emerald-200">
                Fecha de resolución:{' '}
                {incident.resolution.resolvedAt ?? '—'} | Hora:{' '}
                {incident.resolution.resolvedTime ?? '—'} | Resuelto por:{' '}
                {incident.resolution.resolvedBy ?? '—'}
              </div>
            </section>
          )}

          <section className="rounded-lg border border-gray-200 p-3 dark:border-slate-700">
            <div className="grid grid-cols-2 gap-x-4 gap-y-2">
              <FieldInline label="Cliente" value={incident.client.name} />
              <FieldInline label="Motivo original" value={incident.motive} />
              <FieldInline
                label="Reportado por"
                value={incident.reportedBy}
              />
              <FieldInline
                label="Responsable de resolución"
                value={incident.resolution.responsible ?? 'Sin asignar'}
              />
              <div className="col-span-2">
                <FieldInline
                  label="Fecha de registro"
                  value={`${formatNumericDate(incident.date)} — ${incident.time}`}
                />
              </div>
            </div>
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={() => onOpenDetail(incident)}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                {isResolved
                  ? 'Ver expediente original'
                  : 'Ver expediente'}
                <ExternalLink className="h-3 w-3" />
              </button>
            </div>
          </section>

          <section>
            <IncidentSectionLabel>
              Progreso de resolución
            </IncidentSectionLabel>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <IncidentMiniStat
                label="Acciones planificadas"
                value={`${plannedCount}`}
              />
              <IncidentMiniStat
                label="Acciones ejecutadas"
                value={`${executedCount}`}
                tone={executedCount > 0 ? 'success' : 'default'}
              />
              <IncidentMiniStat
                label="Acciones pendientes"
                value={`${pendingCount}`}
                tone={pendingCount > 0 ? 'warning' : 'default'}
              />
            </div>
            <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
              <span
                className="h-full bg-emerald-500"
                style={{ width: `${executionPercent}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs text-gray-500 dark:text-slate-400">
              {executedCount} de {plannedCount} acciones completadas.
            </p>
          </section>

          {!isResolved && (
            <section>
              <IncidentSectionLabel>
                Estado actual de la mercadería
              </IncidentSectionLabel>
              <div className="mt-2 grid grid-cols-4 gap-2">
                <IncidentMiniStat
                  label="Unidades del despacho original"
                  value={`${totals.original}`}
                />
                <IncidentMiniStat
                  label="Entregadas al cliente"
                  value={`${totals.deliveredToClient}`}
                  tone="success"
                />
                <IncidentMiniStat
                  label="Pendientes de entrega"
                  value={`${totals.pendingDelivery}`}
                  tone={totals.pendingDelivery > 0 ? 'warning' : 'default'}
                />
                <IncidentMiniStat
                  label="Mercadería dañada bajo custodia"
                  value={`${totals.damagedUnderCustody}`}
                  tone={
                    totals.damagedUnderCustody > 0 ? 'danger' : 'default'
                  }
                />
              </div>
              <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
                <span
                  className="h-full bg-emerald-500"
                  style={{ width: `${deliveredPercent}%` }}
                />
                <span
                  className="h-full bg-amber-400"
                  style={{ width: `${pendingPercent}%` }}
                />
                <span
                  className="h-full bg-red-500"
                  style={{ width: `${damagedPercent}%` }}
                />
              </div>
            </section>
          )}

          {!isResolved && renderActionsSection()}

          {!isResolved && renderActivityHistory()}

          {!isResolved && (
            <section>
              <IncidentSectionLabel>
                Requisitos de resolución
              </IncidentSectionLabel>
              <div className="mt-2 space-y-1.5">
                {requirements.map((requirement) => (
                  <div
                    key={requirement.id}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs',
                      requirement.completed
                        ? 'border-emerald-200 bg-emerald-50/60 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                        : 'border-amber-200 bg-amber-50/60 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
                    )}
                  >
                    <span className="font-medium">{requirement.label}</span>
                    <span className="font-medium">
                      {requirement.completed ? 'Completada' : 'Pendiente'}
                    </span>
                  </div>
                ))}
              </div>
              {!resolvable && (
                <div className="mt-2">
                  <IncidentInfoNote
                    tone="warning"
                    icon={
                      <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                    }
                  >
                    La incidencia no puede cerrarse mientras existan acciones
                    pendientes de ejecución, mercadería bajo custodia sin
                    regularizar o unidades pendientes de entrega.
                  </IncidentInfoNote>
                </div>
              )}
            </section>
          )}

          {isResolved && (
            <>
              <section>
                <IncidentSectionLabel>
                  Estado final de la mercadería
                </IncidentSectionLabel>
                <div
                  className={cn(
                    'mt-2 grid gap-2',
                    totals.rescheduled > 0
                      ? 'grid-cols-2 sm:grid-cols-3'
                      : 'grid-cols-2 sm:grid-cols-5'
                  )}
                >
                  {finalStats.map((stat) => (
                    <IncidentMiniStat
                      key={stat.label}
                      label={stat.label}
                      value={stat.value}
                      tone={stat.tone ?? 'default'}
                    />
                  ))}
                </div>
                <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
                  <span
                    className="h-full bg-emerald-500"
                    style={{ width: `${finalCompletionPercent}%` }}
                  />
                </div>
                <div className="mt-3 space-y-2">
                  {incident.products.map((product) => {
                    const productProgress = progress[product.id];
                    const continueQty = productProgress?.continueQty ?? 0;
                    const replacementQty =
                      productProgress?.replacementQty ?? 0;
                    const rescheduledQty =
                      productProgress?.rescheduledQty ?? 0;
                    const received = continueQty + replacementQty;
                    const parts: string[] = [
                      `Cantidad original: ${unitLabel(product.quantity)}`,
                    ];
                    if (continueQty > 0) {
                      parts.push(
                        `Entrega inicial: ${unitLabel(continueQty)}`
                      );
                    }
                    if (replacementQty > 0) {
                      parts.push(
                        `Reposición entregada: ${unitLabel(replacementQty)}`
                      );
                    }
                    if (rescheduledQty > 0) {
                      parts.push(
                        `Reprogramación: ${unitLabel(rescheduledQty)}`
                      );
                    }
                    const statusText =
                      received > 0 || rescheduledQty === 0
                        ? `Total recibido por el cliente: ${received} de ${product.quantity} unidades.`
                        : `Entrega reprogramada: ${rescheduledQty} de ${product.quantity} unidades.`;
                    return (
                      <div
                        key={product.id}
                        className="rounded-lg border border-gray-200 p-3.5 dark:border-slate-700"
                      >
                        <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                          {product.name} — {product.sku}
                        </p>
                        <p className="mt-1 text-xs text-gray-600 dark:text-slate-300">
                          {parts.join(' | ')} |{' '}
                          <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                            {statusText}
                          </span>
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>

              {renderActionsSection()}

              <section>
                <IncidentSectionLabel>
                  Validaciones de cierre
                </IncidentSectionLabel>
                <div className="mt-2 space-y-1.5">
                  {validationItems.map((item) => (
                    <div
                      key={item}
                      className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-xs font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                    >
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <IncidentSectionLabel>
                  Observaciones de resolución
                </IncidentSectionLabel>
                <div className="mt-2 rounded-md border border-gray-200 bg-gray-50/70 px-3 py-2.5 text-xs leading-relaxed text-gray-700 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
                  {incident.resolution.resolutionObservations ??
                    buildResolutionObservation(incident)}
                </div>
              </section>

              <section>
                <IncidentSectionLabel>
                  Documentos relacionados
                </IncidentSectionLabel>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5 text-xs font-medium text-blue-600 dark:text-blue-400">
                  {[
                    'Ver pedido original',
                    'Ver despacho original',
                    ...(hasReturnAction ? ['Ver orden de retorno'] : []),
                    ...(hasReplacementAction
                      ? ['Ver orden de reposición']
                      : []),
                    'Ver comprobantes de entrega',
                    'Consultar evidencias',
                  ].map((label) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => openRelatedDocument(label)}
                      className="hover:underline"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </section>

              {renderActivityHistory()}
            </>
          )}
        </div>

        {isResolved ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-5 py-3 dark:border-slate-800">
            <Button
              variant="outline"
              size="sm"
              onClick={exportExpediente}
              className="h-8 gap-1.5 text-sm"
            >
              <FileDown className="h-3.5 w-3.5" />
              Exportar expediente
            </Button>
            <Button
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8 bg-blue-600 text-sm text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              Cerrar
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-100 px-5 py-3 dark:border-slate-800">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8 text-sm"
            >
              Cerrar
            </Button>
            <Button
              size="sm"
              disabled={!canResolveNow}
              onClick={() => onResolve(incident)}
              className="h-9 bg-blue-600 px-4 text-sm text-gray-50 hover:bg-blue-700 disabled:opacity-50 dark:text-slate-100"
            >
              {resolveLabel}
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
