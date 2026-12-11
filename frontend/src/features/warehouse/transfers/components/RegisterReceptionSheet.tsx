// frontend/src/features/warehouse/transfers/components/RegisterReceptionSheet.tsx

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Info,
  Package,
  Paperclip,
  Plus,
  Trash2,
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
  TransferReception,
  TransferReceptionItem,
  WarehouseTransfer,
} from '../types/transfer.types';

interface Props {
  transfer: WarehouseTransfer;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reception: TransferReception, hasDifferences: boolean) => void;
}

type Step = 1 | 2 | 3;

interface VerificationRow {
  received: string;
  good: string;
  damaged: string;
  description: string;
  evidenceName: string | null;
}

interface LocationRow {
  id: string;
  code: string;
  quantity: string;
}

const STEP_LABELS = ['Verificación', 'Ubicaciones', 'Confirmación'];

const LOCATION_OPTIONS = [
  'A01-R02-N01',
  'A02-R01-N02',
  'A01-R03-N01',
  'A02-R02-N01',
  'A03-R01-N01',
];

const numberFormatter = new Intl.NumberFormat('es-EC');

function numeric(value: string, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function RegisterReceptionSheet({
  transfer,
  open,
  onOpenChange,
  onConfirm,
}: Props) {
  const [step, setStep] = useState<Step>(1);
  const [verification, setVerification] = useState<Record<string, VerificationRow>>(
    {}
  );
  const [locations, setLocations] = useState<Record<string, LocationRow[]>>({});
  const [receptionNotes, setReceptionNotes] = useState('');
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const next: Record<string, VerificationRow> = {};
      for (const item of transfer.items) {
        next[item.id] = {
          received: String(item.sent),
          good: String(item.sent),
          damaged: '0',
          description: '',
          evidenceName: null,
        };
      }
      setVerification(next);
      setLocations({});
      setReceptionNotes('');
      setStep(1);
    }
    wasOpenRef.current = open;
  }, [open, transfer]);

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

  const rows = transfer.items.map((item) => {
    const row = verification[item.id] ?? {
      received: String(item.sent),
      good: String(item.sent),
      damaged: '0',
      description: '',
      evidenceName: null,
    };
    const received = Math.max(0, Math.min(item.sent, numeric(row.received)));
    const damaged = Math.max(0, Math.min(received, numeric(row.damaged)));
    const good = Math.max(0, received - damaged);
    const missing = Math.max(0, item.sent - received);
    const hasDifference = damaged > 0 || missing > 0;
    const valid =
      received <= item.sent &&
      good + damaged === received &&
      (!hasDifference || row.description.trim().length > 0);
    return {
      item,
      row,
      received,
      damaged,
      good,
      missing,
      hasDifference,
      valid,
    };
  });

  const totals = rows.reduce(
    (sum, row) => ({
      sent: sum.sent + row.item.sent,
      received: sum.received + row.received,
      good: sum.good + row.good,
      damaged: sum.damaged + row.damaged,
      missing: sum.missing + row.missing,
    }),
    { sent: 0, received: 0, good: 0, damaged: 0, missing: 0 }
  );
  const hasDifferences = totals.damaged > 0 || totals.missing > 0;
  const step1Valid = rows.every((row) => row.valid);

  const updateVerification = (
    itemId: string,
    sent: number,
    patch: Partial<VerificationRow>
  ) => {
    setVerification((current) => {
      const previous = current[itemId] ?? {
        received: String(sent),
        good: String(sent),
        damaged: '0',
        description: '',
        evidenceName: null,
      };
      const next = { ...previous, ...patch };
      const received = Math.max(0, Math.min(sent, numeric(next.received)));
      const damaged = Math.max(0, Math.min(received, numeric(next.damaged)));
      return {
        ...current,
        [itemId]: {
          ...next,
          received: String(received),
          damaged: String(damaged),
          good: String(Math.max(0, received - damaged)),
        },
      };
    });
  };

  const prepareLocations = () => {
    const next: Record<string, LocationRow[]> = {};
    for (const row of rows) {
      next[row.item.id] =
        row.good > 0
          ? [
              {
                id: `${row.item.id}-0`,
                code: row.item.originLocation,
                quantity: String(row.good),
              },
            ]
          : [];
    }
    setLocations(next);
  };

  const handleContinueVerification = () => {
    if (!step1Valid) {
      toast.error('Revisa las cantidades y la descripción de las diferencias.');
      return;
    }
    prepareLocations();
    setStep(2);
  };

  const locationSummary = rows.map((row) => {
    const itemLocations = locations[row.item.id] ?? [];
    const assigned = itemLocations.reduce(
      (sum, location) => sum + Math.max(0, numeric(location.quantity)),
      0
    );
    return { ...row, itemLocations, assigned, pending: row.good - assigned };
  });
  const step2Valid = locationSummary.every(
    (row) => row.pending === 0 && row.assigned <= row.good
  );

  const updateLocation = (
    itemId: string,
    locationId: string,
    patch: Partial<LocationRow>
  ) => {
    setLocations((current) => ({
      ...current,
      [itemId]: (current[itemId] ?? []).map((location) =>
        location.id === locationId ? { ...location, ...patch } : location
      ),
    }));
  };

  const addLocation = (itemId: string) => {
    setLocations((current) => {
      const itemLocations = current[itemId] ?? [];
      const used = new Set(itemLocations.map((location) => location.code));
      const code = locationOptions.find((option) => !used.has(option));
      if (!code) {
        toast.error('No hay más ubicaciones disponibles.');
        return current;
      }
      return {
        ...current,
        [itemId]: [
          ...itemLocations,
          {
            id: `${itemId}-${Date.now()}`,
            code,
            quantity: '0',
          },
        ],
      };
    });
  };

  const removeLocation = (itemId: string, locationId: string) => {
    setLocations((current) => ({
      ...current,
      [itemId]: (current[itemId] ?? []).filter(
        (location) => location.id !== locationId
      ),
    }));
  };

  const handleConfirm = () => {
    if (!step2Valid) {
      toast.error('Asigna todas las unidades en buen estado a una ubicación.');
      return;
    }
    const receptionItems: TransferReceptionItem[] = rows.map((row) => ({
      itemId: row.item.id,
      received: row.received,
      good: row.good,
      damaged: row.damaged,
      missing: row.missing,
      locations: (locations[row.item.id] ?? [])
        .filter((location) => numeric(location.quantity) > 0)
        .map((location) => ({
          code: location.code,
          quantity: Math.max(0, numeric(location.quantity)),
        })),
      description: row.row.description.trim(),
      evidenceName: row.row.evidenceName,
    }));
    onConfirm(
      {
        items: receptionItems,
        receivedAt: new Date().toISOString(),
        notes: receptionNotes.trim(),
      },
      hasDifferences
    );
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-xl">
        <SheetHeader className="border-b border-gray-100 dark:border-slate-800">
          <SheetTitle>Registrar recepción</SheetTitle>
          <SheetDescription>
            Transferencia {transfer.code} · {transfer.orderNumber ?? 'Interna'}
          </SheetDescription>
        </SheetHeader>

        <div className="flex items-center gap-2 border-b border-gray-100 px-6 py-3 dark:border-slate-800">
          {STEP_LABELS.map((label, index) => {
            const number = (index + 1) as Step;
            const active = step === number;
            const done = step > number;
            return (
              <div key={label} className="flex flex-1 items-center gap-2">
                <span
                  className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[9px] font-semibold',
                    done && 'border-emerald-500 bg-emerald-500 text-white',
                    active && 'border-blue-600 bg-blue-600 text-white',
                    !done &&
                      !active &&
                      'border-gray-300 bg-white text-gray-400 dark:border-slate-600 dark:bg-slate-900'
                  )}
                >
                  {done ? <Check className="h-3 w-3" /> : number}
                </span>
                <span
                  className={cn(
                    'text-[10px] font-medium',
                    active
                      ? 'text-blue-700 dark:text-blue-300'
                      : 'text-gray-400 dark:text-slate-500'
                  )}
                >
                  {label}
                </span>
                {index < STEP_LABELS.length - 1 && (
                  <span className="h-px flex-1 bg-gray-200 dark:bg-slate-700" />
                )}
              </div>
            );
          })}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {step === 1 && (
            <>
              <div className="grid grid-cols-2 gap-4 rounded-md border border-gray-100 bg-gray-50/60 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                    Origen
                  </p>
                  <p className="mt-1 font-medium text-gray-900 dark:text-slate-100">
                    {transfer.source.city} — {transfer.source.code}
                  </p>
                  <p className="mt-1 text-[10px] text-gray-500 dark:text-slate-400">
                    Responsable: {transfer.source.responsible}
                  </p>
                </div>
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                    Destino
                  </p>
                  <p className="mt-1 font-medium text-gray-900 dark:text-slate-100">
                    {transfer.destination.city} — {transfer.destination.code}
                  </p>
                  <p className="mt-1 text-[10px] text-gray-500 dark:text-slate-400">
                    Unidades enviadas: {numberFormatter.format(totals.sent)}
                  </p>
                </div>
              </div>

              <div>
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  Verificación de productos
                </p>
                <div className="space-y-3">
                  {rows.map((row) => (
                    <div
                      key={row.item.id}
                      className="space-y-3 rounded-md border border-gray-200 p-3 dark:border-slate-700"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded border border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800">
                          {row.item.imageUrl ? (
                            <span
                              className="h-full w-full bg-cover bg-center"
                              style={{
                                backgroundImage: `url("${row.item.imageUrl}")`,
                              }}
                            />
                          ) : (
                            <Package className="h-4 w-4 text-gray-400 dark:text-slate-500" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                            {row.item.productName}
                          </p>
                          <p className="text-[10px] text-gray-500 dark:text-slate-400">
                            SKU: {row.item.sku}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                            Enviadas
                          </p>
                          <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                            {row.item.sent}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div className="space-y-1">
                          <p className="text-[10px] text-gray-500 dark:text-slate-400">
                            Recibidas
                          </p>
                          <Input
                            type="number"
                            min={0}
                            max={row.item.sent}
                            value={row.row.received}
                            onChange={(event) =>
                              updateVerification(row.item.id, row.item.sent, {
                                received: event.target.value,
                              })
                            }
                            className="h-8 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <p className="text-[10px] text-gray-500 dark:text-slate-400">
                            En buen estado
                          </p>
                          <Input
                            type="number"
                            value={row.good}
                            readOnly
                            className="h-8 bg-gray-50 text-xs dark:bg-slate-800/60"
                          />
                        </div>
                        <div className="space-y-1">
                          <p className="text-[10px] text-gray-500 dark:text-slate-400">
                            Dañadas
                          </p>
                          <Input
                            type="number"
                            min={0}
                            max={row.received}
                            value={row.row.damaged}
                            onChange={(event) =>
                              updateVerification(row.item.id, row.item.sent, {
                                damaged: event.target.value,
                              })
                            }
                            className="h-8 text-xs"
                          />
                        </div>
                      </div>

                      {row.hasDifference && (
                        <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50/70 p-2.5 text-[10px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                          <p className="flex items-center gap-1.5 font-medium">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            Se detectaron {row.damaged} dañada
                            {row.damaged === 1 ? '' : 's'} y {row.missing} faltante
                            {row.missing === 1 ? '' : 's'}.
                          </p>
                          <Textarea
                            value={row.row.description}
                            onChange={(event) =>
                              updateVerification(row.item.id, row.item.sent, {
                                description: event.target.value,
                              })
                            }
                            placeholder="Descripción de la incidencia..."
                            rows={2}
                            className="bg-white text-[11px] dark:bg-slate-900"
                            maxLength={1000}
                          />
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[10px] font-medium text-blue-600 dark:text-blue-400">
                            <Paperclip className="h-3 w-3" />
                            {row.row.evidenceName ?? 'Adjuntar evidencia fotográfica'}
                            <input
                              type="file"
                              accept=".pdf,.jpg,.jpeg,.png"
                              className="hidden"
                              onChange={(event) => {
                                const file = event.target.files?.[0];
                                updateVerification(row.item.id, row.item.sent, {
                                  evidenceName: file?.name ?? null,
                                });
                                event.target.value = '';
                              }}
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div
                className={cn(
                  'rounded-md border px-3 py-2 text-[10px]',
                  hasDifferences
                    ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                )}
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>Enviadas: {totals.sent}</span>
                  <span>Recibidas: {totals.received}</span>
                  <span>En buen estado: {totals.good}</span>
                  <span>Dañadas: {totals.damaged}</span>
                  <span>Faltantes: {totals.missing}</span>
                </div>
                <p className="mt-1 flex items-center gap-1.5 font-medium">
                  {hasDifferences ? (
                    <>
                      <AlertTriangle className="h-3 w-3" />
                      La recepción presenta diferencias que deberán ser gestionadas.
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3 w-3" />
                      Todos los productos fueron recibidos correctamente.
                    </>
                  )}
                </p>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="flex items-center justify-between gap-2 rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  Bodega de destino
                </p>
                <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                  {transfer.destination.city} — {transfer.destination.code}
                </p>
              </div>
              <p className="rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                <Info className="mr-1 inline h-3 w-3" />
                Asigne las ubicaciones físicas donde se almacenarán las unidades
                recibidas.
              </p>

              <div className="space-y-3">
                {locationSummary.map((row) => (
                  <div
                    key={row.item.id}
                    className="space-y-3 rounded-md border border-gray-200 p-3 dark:border-slate-700"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded border border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800">
                        {row.item.imageUrl ? (
                          <span
                            className="h-full w-full bg-cover bg-center"
                            style={{
                              backgroundImage: `url("${row.item.imageUrl}")`,
                            }}
                          />
                        ) : (
                          <Package className="h-4 w-4 text-gray-400 dark:text-slate-500" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                          {row.item.productName}
                        </p>
                        <p className="text-[10px] text-gray-500 dark:text-slate-400">
                          SKU: {row.item.sku}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                          Por ubicar
                        </p>
                        <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                          {row.received}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {row.itemLocations.map((location) => (
                        <div key={location.id} className="grid grid-cols-[1fr_100px_32px] gap-2">
                          <select
                            value={location.code}
                            onChange={(event) =>
                              updateLocation(row.item.id, location.id, {
                                code: event.target.value,
                              })
                            }
                            className="h-8 rounded-md border border-gray-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                          >
                            {locationOptions.map((option) => (
                              <option key={option} value={option}>
                                {option}
                              </option>
                            ))}
                          </select>
                          <Input
                            type="number"
                            min={0}
                            max={row.good}
                            value={location.quantity}
                            onChange={(event) =>
                              updateLocation(row.item.id, location.id, {
                                quantity: event.target.value,
                              })
                            }
                            className="h-8 text-right text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => removeLocation(row.item.id, location.id)}
                            aria-label="Quitar ubicación"
                            className="flex h-8 w-8 items-center justify-center rounded text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => addLocation(row.item.id)}
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-blue-600 dark:text-blue-400"
                      >
                        <Plus className="h-3 w-3" />
                        Agregar ubicación
                      </button>
                    </div>

                    {row.damaged > 0 && (
                      <div className="space-y-1.5 rounded-md border border-amber-200 bg-amber-50/60 p-2.5 dark:border-amber-500/30 dark:bg-amber-500/10">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[10px] font-medium text-amber-800 dark:text-amber-300">
                            Unidades dañadas
                          </p>
                          <span className="rounded-full border border-amber-300 bg-white px-2 py-0.5 text-[9px] font-medium text-amber-700 dark:border-amber-500/40 dark:bg-slate-900 dark:text-amber-300">
                            Unidades bloqueadas
                          </span>
                        </div>
                        <div className="grid grid-cols-[1fr_100px] gap-2 text-[10px]">
                          <div className="flex h-8 items-center rounded-md border border-amber-200 bg-white px-2 text-gray-500 dark:border-amber-500/30 dark:bg-slate-900 dark:text-slate-400">
                            Zona de productos no disponibles
                          </div>
                          <div className="flex h-8 items-center justify-end rounded-md border border-gray-200 bg-gray-50 px-2 font-medium dark:border-slate-700 dark:bg-slate-800/60">
                            {row.damaged}
                          </div>
                        </div>
                      </div>
                    )}

                    {row.missing > 0 && (
                      <p className="flex items-center gap-1.5 text-[10px] text-amber-700 dark:text-amber-300">
                        <Info className="h-3 w-3" />
                        {row.missing} unidad
                        {row.missing === 1 ? '' : 'es'} faltante
                        {row.missing === 1 ? '' : 's'} no requiere asignación de
                        ubicación.
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="rounded-md border border-gray-200 px-3 py-2 dark:border-slate-700">
                <div className="grid grid-cols-3 gap-2 text-center text-[10px]">
                  <div>
                    <p className="text-gray-400 dark:text-slate-500">Recibidas</p>
                    <p className="mt-0.5 text-sm font-semibold text-gray-900 dark:text-slate-100">
                      {totals.received}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-400 dark:text-slate-500">Ubicadas</p>
                    <p className="mt-0.5 text-sm font-semibold text-gray-900 dark:text-slate-100">
                      {locationSummary.reduce((sum, row) => sum + row.assigned, 0) +
                        totals.damaged}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-400 dark:text-slate-500">
                      Pendientes de ubicación
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-gray-900 dark:text-slate-100">
                      {locationSummary.reduce((sum, row) => sum + row.pending, 0)}
                    </p>
                  </div>
                </div>
                <p className="mt-2 flex items-start gap-1.5 text-[10px] text-gray-500 dark:text-slate-400">
                  <Info className="mt-0.5 h-3 w-3 shrink-0" />
                  {transfer.orderNumber
                    ? `Los productos asociados al pedido ${transfer.orderNumber} conservarán su reserva.`
                    : 'Los productos asociados a un pedido conservarán su reserva.'}
                </p>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="grid grid-cols-2 gap-4 rounded-md border border-gray-100 bg-gray-50/60 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                    Transferencia
                  </p>
                  <p className="mt-1 font-medium text-gray-900 dark:text-slate-100">
                    {transfer.code}
                  </p>
                  <p className="mt-1 text-[10px] text-gray-500 dark:text-slate-400">
                    Origen: {transfer.source.city} — {transfer.source.code}
                  </p>
                </div>
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                    Pedido asociado
                  </p>
                  <p className="mt-1 font-medium text-gray-900 dark:text-slate-100">
                    {transfer.orderNumber ?? 'Interna'}
                  </p>
                  <p className="mt-1 text-[10px] text-gray-500 dark:text-slate-400">
                    Destino: {transfer.destination.city} — {transfer.destination.code}
                  </p>
                </div>
                <div className="col-span-2 border-t border-gray-200 pt-2 dark:border-slate-700">
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                    Responsable de recepción
                  </p>
                  <p className="mt-1 font-medium text-gray-900 dark:text-slate-100">
                    {transfer.destination.responsible}
                  </p>
                </div>
              </div>

              {hasDifferences && (
                <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Esta recepción presenta diferencias.
                </div>
              )}

              <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
                <table className="w-full text-[10px]">
                  <thead className="bg-gray-50 uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">Producto</th>
                      <th className="px-2 py-2 text-right font-medium">Enviadas</th>
                      <th className="px-2 py-2 text-right font-medium">Recibidas</th>
                      <th className="px-2 py-2 text-right font-medium">Dañadas</th>
                      <th className="px-2 py-2 text-right font-medium">Faltantes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr
                        key={row.item.id}
                        className="border-t border-gray-100 dark:border-slate-800"
                      >
                        <td className="px-3 py-2 text-gray-700 dark:text-slate-300">
                          {row.item.productName}
                        </td>
                        <td className="px-2 py-2 text-right text-gray-600 dark:text-slate-300">
                          {row.item.sent}
                        </td>
                        <td className="px-2 py-2 text-right text-gray-600 dark:text-slate-300">
                          {row.received}
                        </td>
                        <td className="px-2 py-2 text-right text-gray-600 dark:text-slate-300">
                          {row.damaged}
                        </td>
                        <td className="px-2 py-2 text-right text-gray-600 dark:text-slate-300">
                          {row.missing}
                        </td>
                      </tr>
                    ))}
                    <tr className="border-t border-gray-200 bg-gray-50 font-semibold dark:border-slate-700 dark:bg-slate-800/60">
                      <td className="px-3 py-2 text-gray-900 dark:text-slate-100">
                        Total
                      </td>
                      <td className="px-2 py-2 text-right text-gray-900 dark:text-slate-100">
                        {totals.sent}
                      </td>
                      <td className="px-2 py-2 text-right text-gray-900 dark:text-slate-100">
                        {totals.received}
                      </td>
                      <td className="px-2 py-2 text-right text-gray-900 dark:text-slate-100">
                        {totals.damaged}
                      </td>
                      <td className="px-2 py-2 text-right text-gray-900 dark:text-slate-100">
                        {totals.missing}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="rounded-md border border-gray-200 px-3 py-2 dark:border-slate-700">
                <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                  Impacto en inventario
                </p>
                <div className="space-y-1 text-[10px]">
                  {[
                    {
                      label: `Unidades que ingresarán a ${transfer.destination.city}`,
                      value: totals.received,
                    },
                    {
                      label: 'Unidades que conservarán su reserva',
                      value: totals.good,
                    },
                    {
                      label: 'Unidades no disponibles por daños',
                      value: totals.damaged,
                    },
                    {
                      label: 'Unidades faltantes pendientes de conciliación',
                      value: totals.missing,
                    },
                    {
                      label: 'Unidades liberadas para venta',
                      value: Math.max(0, totals.received - totals.sent),
                    },
                  ].map((row) => (
                    <div key={row.label} className="flex justify-between gap-3">
                      <span className="text-gray-500 dark:text-slate-400">
                        {row.label}
                      </span>
                      <span className="font-medium text-gray-800 dark:text-slate-200">
                        {numberFormatter.format(row.value)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {hasDifferences && transfer.orderNumber && (
                <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  El pedido {transfer.orderNumber} presenta un déficit de{' '}
                  {Math.max(0, totals.sent - totals.good)} unidades aptas para
                  preparación.
                </div>
              )}

              <div className="rounded-md border border-gray-200 px-3 py-2 dark:border-slate-700">
                <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                  Documentos asociados
                </p>
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="text-gray-600 dark:text-slate-300">
                    Guía de remisión
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    {transfer.guide?.number ?? 'Sin generar'}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 text-[10px]">
                  <span className="text-gray-600 dark:text-slate-300">
                    Documento de ingreso
                  </span>
                  <span className="text-gray-500 dark:text-slate-400">
                    Pendiente de generación
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-[10px] text-gray-500 dark:text-slate-400">
                  Observaciones de recepción (opcional)
                </p>
                <Textarea
                  value={receptionNotes}
                  onChange={(event) => setReceptionNotes(event.target.value)}
                  placeholder="Agregar comentarios o novedades sobre la recepción..."
                  rows={2}
                  maxLength={1000}
                />
              </div>

              <p className="flex items-start gap-2 rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {hasDifferences
                  ? 'Al confirmar, se registrarán las unidades físicamente recibidas y se generarán las incidencias correspondientes. La transferencia permanecerá en estado Con diferencias hasta su resolución.'
                  : 'Al confirmar la recepción se registrará el ingreso de inventario, se conservarán las reservas del pedido y se procesará la sincronización con Contifico.'}
              </p>
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-gray-100 px-6 py-3 dark:border-slate-800">
          <Button
            variant="outline"
            onClick={() => {
              if (step > 1) {
                setStep((step - 1) as Step);
              } else {
                onOpenChange(false);
              }
            }}
          >
            {step > 1 ? (
              <>
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                Atrás
              </>
            ) : (
              'Cancelar'
            )}
          </Button>
          {step === 1 && (
            <Button
              onClick={handleContinueVerification}
              disabled={!step1Valid}
              className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              Continuar
            </Button>
          )}
          {step === 2 && (
            <Button
              onClick={() => setStep(3)}
              disabled={!step2Valid}
              className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              Continuar
            </Button>
          )}
          {step === 3 && (
            <Button
              onClick={handleConfirm}
              className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              Confirmar recepción
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
