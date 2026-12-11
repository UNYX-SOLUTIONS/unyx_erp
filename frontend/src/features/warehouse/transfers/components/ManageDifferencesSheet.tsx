// frontend/src/features/warehouse/transfers/components/ManageDifferencesSheet.tsx

'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  Info,
  Package,
  Paperclip,
  AlertTriangle,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type {
  TransferIncident,
  TransferIncidentResolutionInput,
  TransferIncidentResolutionType,
  WarehouseTransfer,
} from '../types/transfer.types';
import {
  TRANSFER_INCIDENT_RESOLUTION_LABEL,
  TRANSFER_INCIDENT_TYPE_LABEL,
  computeOrderDeficit,
  formatUnits,
  pendingIncidentsCount,
  totalReceivedUnits,
  totalSentUnits,
} from '../utils/transfer-incidents';

interface Props {
  transfer: WarehouseTransfer;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialIncidentId?: string | null;
  onResolve: (
    incidentId: string,
    resolution: TransferIncidentResolutionInput
  ) => void;
}

const LOCATION_OPTIONS = [
  'A01-R02-N01',
  'A02-R01-N02',
  'A01-R03-N01',
  'A02-R02-N01',
  'A03-R01-N01',
];

const numberFormatter = new Intl.NumberFormat('es-EC');

function IncidentStatusBadge({ incident }: { incident: TransferIncident }) {
  const pending = incident.status === 'PENDING';
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium',
        pending
          ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
          : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
      )}
    >
      {pending ? (
        <Clock className="h-3 w-3" />
      ) : (
        <CheckCircle2 className="h-3 w-3" />
      )}
      {pending ? 'Pendiente de resolución' : 'Resuelta'}
    </span>
  );
}

function ProductIdentity({ incident }: { incident: TransferIncident }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded border border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800">
        {incident.imageUrl ? (
          <span
            className="h-full w-full bg-cover bg-center"
            style={{ backgroundImage: `url("${incident.imageUrl}")` }}
          />
        ) : (
          <Package className="h-4 w-4 text-gray-400 dark:text-slate-500" />
        )}
      </span>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
          {incident.productName}
        </p>
        <p className="text-[10px] text-gray-500 dark:text-slate-400">
          SKU: {incident.sku}
        </p>
      </div>
    </div>
  );
}

function FieldLabel({
  children,
  required,
}: {
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
      {children}
      {required && <span className="ml-0.5 text-red-500">*</span>}
    </p>
  );
}

export function ManageDifferencesSheet({
  transfer,
  open,
  onOpenChange,
  initialIncidentId,
  onResolve,
}: Props) {
  const [activeIncidentId, setActiveIncidentId] = useState<string | null>(null);
  const [resolutionType, setResolutionType] =
    useState<TransferIncidentResolutionType>('RECOVER');
  const [quantity, setQuantity] = useState('');
  const [destinationLocation, setDestinationLocation] = useState(
    LOCATION_OPTIONS[0]
  );
  const [receivedAt, setReceivedAt] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [justification, setJustification] = useState('');
  const [evidenceName, setEvidenceName] = useState<string | null>(null);

  const activeIncident = useMemo(
    () =>
      transfer.incidents.find(
        (incident) => incident.id === activeIncidentId
      ) ?? null,
    [activeIncidentId, transfer.incidents]
  );
  const activeItem = activeIncident
    ? transfer.items.find((item) => item.id === activeIncident.itemId)
    : null;

  const locationOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...LOCATION_OPTIONS,
          ...transfer.items.map((item) => item.originLocation),
        ])
      ),
    [transfer.items]
  );

  useEffect(() => {
    setActiveIncidentId(open ? (initialIncidentId ?? null) : null);
  }, [open, initialIncidentId]);

  useEffect(() => {
    if (!activeIncident) {
      return;
    }
    const defaultType: TransferIncidentResolutionType =
      activeIncident.type === 'DAMAGED' ? 'RECOVER' : 'RECEIVE_LATER';
    const item = transfer.items.find(
      (candidate) => candidate.id === activeIncident.itemId
    );
    setResolutionType(defaultType);
    setQuantity(String(activeIncident.affected));
    setDestinationLocation(item?.originLocation ?? LOCATION_OPTIONS[0]);
    setReceivedAt(new Date().toISOString().slice(0, 10));
    setJustification('');
    setEvidenceName(null);
  }, [activeIncident, transfer.items]);

  const pending = pendingIncidentsCount(transfer);
  const sent = totalSentUnits(transfer);
  const received = totalReceivedUnits(transfer);
  const deficit = computeOrderDeficit(transfer);

  const rawQuantity = Math.floor(Number(quantity));
  const quantityValue = Number.isFinite(rawQuantity)
    ? Math.max(0, rawQuantity)
    : 0;
  const effectiveQuantity = Math.min(
    quantityValue,
    activeIncident?.affected ?? 0
  );
  const requiresQuantity =
    resolutionType === 'RECOVER' || resolutionType === 'RECEIVE_LATER';
  const requiresLocation =
    resolutionType === 'RECOVER' || resolutionType === 'RECEIVE_LATER';
  const requiresDate = resolutionType === 'RECEIVE_LATER';
  const restoresUnits =
    resolutionType === 'RECOVER' || resolutionType === 'RECEIVE_LATER';
  const assignedToOrder =
    restoresUnits && transfer.orderNumber
      ? Math.min(effectiveQuantity, deficit)
      : 0;
  const releasedForSale = restoresUnits
    ? Math.max(0, effectiveQuantity - assignedToOrder)
    : 0;
  const remainingDeficit = Math.max(0, deficit - assignedToOrder);

  const formValid =
    Boolean(activeIncident) &&
    justification.trim().length > 0 &&
    (!requiresQuantity ||
      (quantityValue > 0 &&
        quantityValue <= (activeIncident?.affected ?? 0))) &&
    (!requiresLocation || destinationLocation.length > 0) &&
    (!requiresDate || receivedAt.length > 0);

  const resolutionOptions: Array<{
    value: TransferIncidentResolutionType;
    label: string;
  }> =
    activeIncident?.type === 'DAMAGED'
      ? [
          { value: 'RECOVER', label: 'Recuperar unidades' },
          { value: 'WRITE_OFF', label: 'Dar de baja unidades' },
        ]
      : [
          { value: 'RECEIVE_LATER', label: 'Registrar recepción posterior' },
          { value: 'CANCEL', label: 'Cancelar faltante' },
        ];

  const impactRows: Array<{ label: string; value: number }> = [];
  if (activeIncident) {
    if (activeIncident.type === 'DAMAGED') {
      if (resolutionType === 'RECOVER') {
        impactRows.push(
          { label: 'Unidades recuperadas', value: effectiveQuantity },
          {
            label: 'Unidades que dejarán de estar bloqueadas',
            value: effectiveQuantity,
          }
        );
        if (transfer.orderNumber) {
          impactRows.push({
            label: `Unidades asignadas nuevamente a la reserva ${transfer.orderNumber}`,
            value: assignedToOrder,
          });
        }
        impactRows.push({
          label: 'Unidades liberadas para venta',
          value: releasedForSale,
        });
      } else {
        impactRows.push(
          { label: 'Unidades dadas de baja', value: activeIncident.affected },
          {
            label: 'Unidades que permanecerán bloqueadas',
            value: activeIncident.affected,
          },
          { label: 'Unidades liberadas para venta', value: 0 }
        );
      }
    } else if (resolutionType === 'RECEIVE_LATER') {
      impactRows.push(
        {
          label: `Unidades adicionales que ingresarán a ${transfer.destination.city}`,
          value: effectiveQuantity,
        }
      );
      if (transfer.orderNumber) {
        impactRows.push({
          label: `Unidades asignadas a la reserva ${transfer.orderNumber}`,
          value: assignedToOrder,
        });
      }
      impactRows.push({
        label: 'Unidades liberadas para venta',
        value: releasedForSale,
      });
    } else {
      impactRows.push({
        label: 'Unidades del faltante canceladas',
        value: activeIncident.affected,
      });
    }
  }

  const resetToList = () => {
    setActiveIncidentId(null);
  };

  const handleConfirm = () => {
    if (!activeIncident) {
      return;
    }
    if (!formValid) {
      toast.error('Completa la justificación y las cantidades de la resolución.');
      return;
    }

    const resolutionQuantity = requiresQuantity
      ? quantityValue
      : activeIncident.affected;

    onResolve(activeIncident.id, {
      type: resolutionType,
      quantity: resolutionQuantity,
      destinationLocation: requiresLocation ? destinationLocation : null,
      receivedAt: requiresDate ? receivedAt : null,
      justification: justification.trim(),
      evidenceName,
    });

    const remaining = transfer.incidents.filter(
      (incident) =>
        incident.status === 'PENDING' && incident.id !== activeIncident.id
    ).length;

    if (remaining === 0) {
      toast.success('Transferencia completada correctamente', {
        description:
          'Todas las incidencias fueron resueltas y el inventario fue conciliado.',
      });
      onOpenChange(false);
      setActiveIncidentId(null);
    } else {
      toast.success('Incidencia resuelta correctamente', {
        description: `Quedan ${remaining} incidencia${
          remaining === 1 ? '' : 's'
        } pendiente${remaining === 1 ? '' : 's'} de resolución.`,
      });
      resetToList();
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-xl">
        <SheetHeader className="border-b border-gray-100 dark:border-slate-800">
          <SheetTitle>
            {activeIncident ? 'Resolver incidencia' : 'Gestionar diferencias'}
          </SheetTitle>
          <SheetDescription>
            {activeIncident
              ? `${activeIncident.id} · ${
                  TRANSFER_INCIDENT_TYPE_LABEL[activeIncident.type]
                }`
              : `Transferencia ${transfer.code}${
                  transfer.orderNumber ? ` · ${transfer.orderNumber}` : ''
                }`}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {!activeIncident && (
            <>
              <div className="rounded-md border border-gray-100 bg-gray-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                      Origen
                    </p>
                    <p className="mt-1 text-xs font-semibold text-gray-900 dark:text-slate-100">
                      {transfer.source.city} — {transfer.source.code}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                      Destino
                    </p>
                    <p className="mt-1 text-xs font-semibold text-gray-900 dark:text-slate-100">
                      {transfer.destination.city} — {transfer.destination.code}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                      Unidades enviadas
                    </p>
                    <p className="mt-1 text-xs font-semibold text-gray-900 dark:text-slate-100">
                      {numberFormatter.format(sent)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                      Unidades recibidas
                    </p>
                    <p className="mt-1 text-xs font-semibold text-gray-900 dark:text-slate-100">
                      {numberFormatter.format(received)}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-gray-200 pt-3 dark:border-slate-700">
                  <span className="text-[10px] font-medium text-gray-600 dark:text-slate-300">
                    Incidencias pendientes
                  </span>
                  <span className="text-xs font-semibold text-amber-600 dark:text-amber-300">
                    {pending}
                  </span>
                </div>
              </div>

              <div>
                <p className="mb-2 text-[9px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  Incidencias registradas
                </p>
                <div className="space-y-3">
                  {transfer.incidents.map((incident) => {
                    const pendingIncident = incident.status === 'PENDING';
                    return (
                      <div
                        key={incident.id}
                        className="space-y-3 rounded-md border border-gray-200 p-3 dark:border-slate-700"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                            {incident.id} —{' '}
                            {TRANSFER_INCIDENT_TYPE_LABEL[incident.type]}
                          </p>
                          <IncidentStatusBadge incident={incident} />
                        </div>

                        <ProductIdentity incident={incident} />

                        <div className="grid grid-cols-2 gap-2 text-[10px]">
                          <div>
                            <p className="text-gray-400 dark:text-slate-500">
                              Cantidad afectada
                            </p>
                            <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                              {formatUnits(incident.affected)}
                            </p>
                          </div>
                          {incident.location && (
                            <div>
                              <p className="text-gray-400 dark:text-slate-500">
                                Ubicación
                              </p>
                              <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                                {incident.location}
                              </p>
                            </div>
                          )}
                        </div>

                        {incident.resolution && (
                          <div className="rounded-md border border-emerald-100 bg-emerald-50/60 px-2.5 py-2 text-[10px] dark:border-emerald-500/20 dark:bg-emerald-500/10">
                            <p className="font-medium text-emerald-700 dark:text-emerald-300">
                              Resolución:{' '}
                              {TRANSFER_INCIDENT_RESOLUTION_LABEL[
                                incident.resolution.type
                              ]}{' '}
                              · {formatUnits(incident.resolution.quantity)}
                            </p>
                            <p className="mt-1 text-emerald-700/80 dark:text-emerald-300/80">
                              {incident.resolution.justification}
                            </p>
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2">
                          {incident.evidenceName ? (
                            <button
                              type="button"
                              onClick={() =>
                                toast('Evidencia de la incidencia', {
                                  description: incident.evidenceName ?? '',
                                })
                              }
                              className="inline-flex items-center gap-1 text-[10px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                            >
                              <Eye className="h-3 w-3" />
                              Ver evidencia
                            </button>
                          ) : (
                            <span />
                          )}
                          {pendingIncident && (
                            <Button
                              size="sm"
                              onClick={() =>
                                setActiveIncidentId(incident.id)
                              }
                              className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
                            >
                              Resolver incidencia
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {deficit > 0 && transfer.orderNumber && (
                <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    El pedido {transfer.orderNumber} presenta un déficit de{' '}
                    {deficit} unidad{deficit === 1 ? '' : 'es'} apta
                    {deficit === 1 ? '' : 's'} para preparación.
                  </span>
                </div>
              )}

              {pending === 0 && (
                <div className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-[10px] text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Todas las incidencias de recepción han sido resueltas.
                </div>
              )}
            </>
          )}

          {activeIncident && (
            <>
              <div className="rounded-md border border-gray-200 p-3 dark:border-slate-700">
                <div className="flex items-start justify-between gap-3">
                  <ProductIdentity incident={activeIncident} />
                  {activeIncident.type === 'MISSING' && (
                    <div className="text-right">
                      <p className="text-[8px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-300">
                        Faltante
                      </p>
                      <p className="mt-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        {formatUnits(activeIncident.affected)}
                      </p>
                    </div>
                  )}
                </div>

                {activeIncident.type === 'DAMAGED' ? (
                  <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-gray-100 pt-3 text-[10px] dark:border-slate-800">
                    <div>
                      <p className="text-gray-400 dark:text-slate-500">
                        Unidades afectadas
                      </p>
                      <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                        {numberFormatter.format(activeIncident.affected)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-gray-400 dark:text-slate-500">
                        Bodega
                      </p>
                      <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                        {transfer.destination.city} —{' '}
                        {transfer.destination.code}
                      </p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-gray-400 dark:text-slate-500">
                        Ubicación
                      </p>
                      <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                        {activeIncident.location ?? '—'}
                      </p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-gray-400 dark:text-slate-500">
                        Descripción de la incidencia
                      </p>
                      <p className="mt-0.5 text-gray-700 dark:text-slate-300">
                        {activeIncident.description}
                      </p>
                    </div>
                    {activeIncident.evidenceName && (
                      <button
                        type="button"
                        onClick={() =>
                          toast('Evidencia de la incidencia', {
                            description: activeIncident.evidenceName ?? '',
                          })
                        }
                        className="col-span-2 inline-flex items-center gap-1 text-left text-[10px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        <Eye className="h-3 w-3" />
                        Ver evidencia fotográfica
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="mt-3 grid grid-cols-2 gap-4 border-t border-gray-100 pt-3 text-[10px] dark:border-slate-800">
                    <div>
                      <p className="text-gray-400 dark:text-slate-500">
                        Origen
                      </p>
                      <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                        {transfer.source.city} — {transfer.source.code}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-400 dark:text-slate-500">
                        Destino
                      </p>
                      <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                        {transfer.destination.city} —{' '}
                        {transfer.destination.code}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {activeIncident.status === 'RESOLVED' && activeIncident.resolution ? (
                <div className="space-y-3 rounded-md border border-emerald-200 bg-emerald-50/50 p-4 text-[11px] dark:border-emerald-500/30 dark:bg-emerald-500/10">
                  <p className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    Incidencia resuelta
                  </p>
                  <div className="grid grid-cols-2 gap-3 text-[10px]">
                    <div>
                      <p className="text-emerald-700/70 dark:text-emerald-300/70">
                        Resolución
                      </p>
                      <p className="mt-0.5 font-medium text-emerald-800 dark:text-emerald-200">
                        {
                          TRANSFER_INCIDENT_RESOLUTION_LABEL[
                            activeIncident.resolution.type
                          ]
                        }
                      </p>
                    </div>
                    <div>
                      <p className="text-emerald-700/70 dark:text-emerald-300/70">
                        Cantidad
                      </p>
                      <p className="mt-0.5 font-medium text-emerald-800 dark:text-emerald-200">
                        {formatUnits(activeIncident.resolution.quantity)}
                      </p>
                    </div>
                    {activeIncident.resolution.destinationLocation && (
                      <div>
                        <p className="text-emerald-700/70 dark:text-emerald-300/70">
                          Ubicación de destino
                        </p>
                        <p className="mt-0.5 font-medium text-emerald-800 dark:text-emerald-200">
                          {activeIncident.resolution.destinationLocation}
                        </p>
                      </div>
                    )}
                    {activeIncident.resolution.receivedAt && (
                      <div>
                        <p className="text-emerald-700/70 dark:text-emerald-300/70">
                          Fecha de recepción
                        </p>
                        <p className="mt-0.5 font-medium text-emerald-800 dark:text-emerald-200">
                          {activeIncident.resolution.receivedAt}
                        </p>
                      </div>
                    )}
                    <div className="col-span-2">
                      <p className="text-emerald-700/70 dark:text-emerald-300/70">
                        Justificación
                      </p>
                      <p className="mt-0.5 text-emerald-800 dark:text-emerald-200">
                        {activeIncident.resolution.justification}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <FieldLabel required>Resolución</FieldLabel>
                    <select
                      value={resolutionType}
                      onChange={(event) =>
                        setResolutionType(
                          event.target.value as TransferIncidentResolutionType
                        )
                      }
                      className="h-9 w-full rounded-md border border-gray-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      {resolutionOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {resolutionType === 'RECOVER' && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <FieldLabel required>Cantidad recuperada</FieldLabel>
                        <Input
                          type="number"
                          min={0}
                          max={activeIncident.affected}
                          value={quantity}
                          onChange={(event) =>
                            setQuantity(event.target.value)
                          }
                          className="h-9 text-xs"
                        />
                      </div>
                      <div>
                        <FieldLabel required>Ubicación de destino</FieldLabel>
                        <select
                          value={destinationLocation}
                          onChange={(event) =>
                            setDestinationLocation(event.target.value)
                          }
                          className="h-9 w-full rounded-md border border-gray-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                        >
                          {locationOptions.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {resolutionType === 'WRITE_OFF' && (
                    <div>
                      <FieldLabel>Cantidad dada de baja</FieldLabel>
                      <Input
                        readOnly
                        value={activeIncident.affected}
                        className="h-9 bg-gray-50 text-xs dark:bg-slate-800/60"
                      />
                    </div>
                  )}

                  {resolutionType === 'RECEIVE_LATER' && (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <FieldLabel required>Cantidad recibida</FieldLabel>
                          <Input
                            type="number"
                            min={0}
                            max={activeIncident.affected}
                            value={quantity}
                            onChange={(event) =>
                              setQuantity(event.target.value)
                            }
                            className="h-9 text-xs"
                          />
                        </div>
                        <div>
                          <FieldLabel required>Fecha de recepción</FieldLabel>
                          <Input
                            type="date"
                            value={receivedAt}
                            onChange={(event) =>
                              setReceivedAt(event.target.value)
                            }
                            className="h-9 text-xs"
                          />
                        </div>
                      </div>
                      <div>
                        <FieldLabel required>Ubicación de destino</FieldLabel>
                        <select
                          value={destinationLocation}
                          onChange={(event) =>
                            setDestinationLocation(event.target.value)
                          }
                          className="h-9 w-full rounded-md border border-gray-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                        >
                          {locationOptions.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}

                  {resolutionType === 'CANCEL' && (
                    <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      El faltante se cancelará y el déficit del pedido no se
                      recuperará.
                    </div>
                  )}

                  <div>
                    <FieldLabel required>
                      Justificación de la resolución
                    </FieldLabel>
                    <Textarea
                      value={justification}
                      onChange={(event) =>
                        setJustification(event.target.value)
                      }
                      placeholder="Ej. Las unidades fueron reparadas y limpiadas en bodega, quedando aptas para despacho."
                      rows={3}
                      className="text-xs"
                      maxLength={1000}
                    />
                  </div>

                  <div>
                    <FieldLabel>Adjuntar evidencia (opcional)</FieldLabel>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-gray-200 px-3 py-1.5 text-[10px] font-medium text-gray-600 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                      <Paperclip className="h-3 w-3" />
                      {evidenceName ?? 'Adjuntar evidencia'}
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        className="hidden"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          setEvidenceName(file?.name ?? null);
                          event.target.value = '';
                        }}
                      />
                    </label>
                  </div>

                  <div className="rounded-md border border-gray-200 px-3 py-2 dark:border-slate-700">
                    <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                      Impacto en inventario
                    </p>
                    <div className="space-y-1 text-[10px]">
                      {impactRows.map((row) => (
                        <div
                          key={row.label}
                          className="flex justify-between gap-3"
                        >
                          <span className="text-gray-500 dark:text-slate-400">
                            {row.label}
                          </span>
                          <span className="font-medium text-gray-800 dark:text-slate-200">
                            {numberFormatter.format(row.value)}
                          </span>
                        </div>
                      ))}
                      {transfer.orderNumber && (
                        <div className="flex justify-between gap-3">
                          <span className="text-gray-500 dark:text-slate-400">
                            Déficit restante del pedido
                          </span>
                          <span className="font-medium text-amber-600 dark:text-amber-300">
                            {formatUnits(remainingDeficit)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {resolutionType === 'RECEIVE_LATER' && (
                    <p className="flex items-start gap-2 rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      Se registrará la recepción adicional y se procesará la
                      conciliación de inventario correspondiente.
                    </p>
                  )}
                </>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-gray-100 px-6 py-3 dark:border-slate-800">
          {activeIncident ? (
            <>
              <Button variant="outline" onClick={resetToList} className="gap-1.5">
                <ArrowLeft className="h-3.5 w-3.5" />
                Atrás
              </Button>
              {activeIncident.status === 'PENDING' ? (
                <Button
                  onClick={handleConfirm}
                  disabled={!formValid}
                  className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
                >
                  Confirmar resolución
                </Button>
              ) : (
                <Button variant="outline" onClick={() => onOpenChange(false)}>
                  Cerrar
                </Button>
              )}
            </>
          ) : (
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="ml-auto"
            >
              Cerrar
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
