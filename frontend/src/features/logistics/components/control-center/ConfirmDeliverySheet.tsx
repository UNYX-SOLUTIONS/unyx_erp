// frontend/src/features/logistics/components/control-center/ConfirmDeliverySheet.tsx

'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Info,
  Package,
  Pencil,
  X,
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
import { useControlCenterStore } from '../../stores/control-center-store';
import type {
  DeliveryConfirmationPayload,
  Dispatch,
  DispatchDeliveryEvidencePhoto,
} from '../../types/logistics.types';
import {
  addMinutesToTime,
  formatLongDate,
  formatNumericDate,
  startTimeOf,
} from '../../utils/logistics-format';
import { DispatchStatusBadge } from './DispatchStatusBadge';
import { SignatureCaptureDialog } from './SignatureCaptureDialog';

type Step = 1 | 2 | 3;

interface Props {
  dispatch: Dispatch | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBackToDetail?: (dispatch: Dispatch) => void;
  onConfirm: (
    dispatch: Dispatch,
    payload: DeliveryConfirmationPayload
  ) => void;
}

const STEPS: Array<{ value: Step; label: string }> = [
  { value: 1, label: 'Mercadería' },
  { value: 2, label: 'Evidencias' },
  { value: 3, label: 'Confirmación' },
];

const DIFFERENCE_REASONS = [
  'Producto dañado',
  'Faltante de mercadería',
  'Producto incorrecto',
  'Otro',
];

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
                'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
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
                'text-sm font-medium',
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

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
      {children}
    </p>
  );
}

function zoneCityLabel(dispatch: Dispatch): string {
  return `${dispatch.zone}, ${dispatch.warehouseCity}`;
}

function timeWindowLabel(timeWindow: string | null): string {
  return timeWindow ? timeWindow.replace('-', '–') : 'Por definir';
}

function unitLabel(count: number): string {
  return `${count} ${count === 1 ? 'unidad' : 'unidades'}`;
}

export function ConfirmDeliverySheet({
  dispatch,
  open,
  onOpenChange,
  onBackToDetail,
  onConfirm,
}: Props) {
  const routes = useControlCenterStore((state) => state.routes);

  const [step, setStep] = useState<Step>(1);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [differenceReason, setDifferenceReason] = useState('');
  const [observations, setObservations] = useState('');
  const [differenceEvidenceName, setDifferenceEvidenceName] = useState<
    string | null
  >(null);
  const [photos, setPhotos] = useState<DispatchDeliveryEvidencePhoto[]>([]);
  const [receivesClient, setReceivesClient] = useState(true);
  const [receiverName, setReceiverName] = useState('');
  const [receptionConfirmed, setReceptionConfirmed] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [signatureOpen, setSignatureOpen] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open || !dispatch) {
      return;
    }
    setStep(1);
    setQuantities(
      Object.fromEntries(
        dispatch.products.map((product) => [product.id, product.quantity])
      )
    );
    setDifferenceReason('');
    setObservations('');
    setDifferenceEvidenceName(null);
    setPhotos([]);
    setReceivesClient(true);
    setReceiverName(dispatch.clientName);
    setReceptionConfirmed(false);
    setSignatureDataUrl(null);
    setSignatureOpen(false);
  }, [dispatch, open]);

  const route = useMemo(
    () =>
      dispatch?.routeId
        ? routes.find((candidate) => candidate.id === dispatch.routeId) ?? null
        : null,
    [dispatch?.routeId, routes]
  );

  if (!dispatch) {
    return null;
  }

  const totalExpected = dispatch.products.reduce(
    (sum, product) => sum + product.quantity,
    0
  );
  const totalDelivered = dispatch.products.reduce(
    (sum, product) => sum + (quantities[product.id] ?? 0),
    0
  );
  const missingUnits = Math.max(0, totalExpected - totalDelivered);
  const isPartial = missingUnits > 0;
  const affectedProduct =
    dispatch.products.find(
      (product) => (quantities[product.id] ?? 0) < product.quantity
    ) ?? null;
  const percent =
    totalExpected > 0
      ? Math.min(100, (totalDelivered / totalExpected) * 100)
      : 100;
  const percentLabel = `${percent.toLocaleString('es-EC', {
    maximumFractionDigits: 1,
  })}%`;
  const signedAtTime = addMinutesToTime(
    startTimeOf(dispatch.timeWindow),
    18
  );
  const signedAtLabel = `${formatNumericDate(dispatch.date)} · ${signedAtTime}`;

  const canContinue =
    step === 1
      ? !isPartial || differenceReason.trim().length > 0
      : step === 2
        ? photos.length > 0 &&
          receiverName.trim().length > 0 &&
          receptionConfirmed &&
          Boolean(signatureDataUrl)
        : true;

  const handleBack = () => {
    if (step === 1) {
      onOpenChange(false);
      onBackToDetail?.(dispatch);
      return;
    }
    setStep((current) => (current - 1) as Step);
  };

  const handlePhotoFilesSelected = (files: FileList | null) => {
    if (!files || files.length === 0) {
      return;
    }
    const slots = Math.max(0, 4 - photos.length);
    const selected = Array.from(files)
      .filter((file) => file.type.startsWith('image/'))
      .slice(0, slots);
    if (selected.length === 0) {
      toast('Evidencias fotográficas', {
        description: 'Puedes adjuntar hasta 4 fotografías como evidencia.',
      });
      return;
    }
    for (const file of selected) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl =
          typeof reader.result === 'string' ? reader.result : null;
        setPhotos((current) => {
          if (current.length >= 4) {
            return current;
          }
          const time = addMinutesToTime(
            startTimeOf(dispatch.timeWindow),
            16 + current.length
          );
          return [
            ...current,
            {
              id: `photo-${Date.now()}-${current.length}`,
              label: file.name,
              time,
              dataUrl,
            },
          ];
        });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleConfirm = () => {
    const payload: DeliveryConfirmationPayload = {
      quantities: dispatch.products.map((product) => ({
        productId: product.id,
        delivered: quantities[product.id] ?? 0,
      })),
      evidencePhotos: photos,
      recipient: {
        isClient: receivesClient,
        name: receiverName.trim(),
      },
      observations: observations.trim(),
      differenceReason: isPartial ? differenceReason.trim() : null,
      differenceEvidenceName: isPartial ? differenceEvidenceName : null,
      signatureDataUrl,
    };
    onConfirm(dispatch, payload);
    onOpenChange(false);
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl"
        >
          <SheetHeader className="border-b border-gray-100 px-5 py-4 dark:border-slate-800">
            <div className="flex items-center gap-2 pr-6">
              <SheetTitle className="text-xl">Confirmar entrega</SheetTitle>
              <DispatchStatusBadge status="IN_ROUTE" />
            </div>
            <SheetDescription className="text-xs">
              {dispatch.code} · {dispatch.orderNumber} · {dispatch.orderCode}
            </SheetDescription>
          </SheetHeader>

          <StepIndicator step={step} />

          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
            {/* PASO 1 · MERCADERÍA */}
            {step === 1 && (
              <div className="space-y-4">
                <div className="border-b border-gray-100 pb-3 dark:border-slate-800">
                  <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                    {dispatch.clientName}
                  </p>
                  <p className="mt-1 text-xs text-gray-600 dark:text-slate-300">
                    {zoneCityLabel(dispatch)} · {dispatch.addressLine}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                    Referencia: {dispatch.addressReference}
                  </p>
                  <p className="mt-1.5 text-xs text-gray-600 dark:text-slate-300">
                    Fecha: {formatLongDate(dispatch.date)} · Horario previsto:{' '}
                    {timeWindowLabel(dispatch.timeWindow)}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-600 dark:text-slate-300">
                    Responsable: {dispatch.teamName ?? 'Sin asignar'} —{' '}
                    {dispatch.vehicleName ?? 'Sin vehículo'}
                    {route ? ` · ${route.name} — ${route.code}` : ''}
                  </p>
                </div>

                <div>
                  <SectionLabel>Cantidades entregadas</SectionLabel>
                  <div className="mt-2 divide-y divide-gray-100 dark:divide-slate-800">
                    {dispatch.products.map((product) => {
                      const delivered = quantities[product.id] ?? 0;
                      const difference = delivered - product.quantity;
                      return (
                        <div
                          key={product.id}
                          className="flex items-start gap-2.5 py-3"
                        >
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-gray-200 bg-gray-50 text-gray-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
                            <Package className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                                  {product.name}
                                </p>
                                <p className="text-xs text-gray-500 dark:text-slate-400">
                                  {product.sku}
                                </p>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="text-xs text-gray-400 dark:text-slate-500">
                                  Entregado
                                </p>
                                <input
                                  type="number"
                                  min={0}
                                  max={product.quantity}
                                  value={delivered}
                                  onChange={(event) =>
                                    setQuantities((current) => ({
                                      ...current,
                                      [product.id]: Math.max(
                                        0,
                                        Math.min(
                                          product.quantity,
                                          Math.trunc(
                                            Number(event.target.value) || 0
                                          )
                                        )
                                      ),
                                    }))
                                  }
                                  className="mt-0.5 h-7 w-16 rounded-md border border-gray-200 bg-white px-2 text-center text-sm text-gray-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                />
                                <p
                                  className={cn(
                                    'mt-0.5 text-xs font-medium',
                                    difference === 0
                                      ? 'text-gray-400 dark:text-slate-500'
                                      : 'text-red-600 dark:text-red-400'
                                  )}
                                >
                                  Diferencia:{' '}
                                  {difference === 0
                                    ? '0'
                                    : `${difference > 0 ? '+' : ''}${unitLabel(
                                        Math.abs(difference)
                                      )}`}
                                </p>
                              </div>
                            </div>
                            <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                              Esperado: {unitLabel(product.quantity)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                    <p className="text-xs text-gray-400 dark:text-slate-500">
                      Total esperado
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-gray-800 dark:text-slate-200">
                      {unitLabel(totalExpected)}
                    </p>
                  </div>
                  <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                    <p className="text-xs text-gray-400 dark:text-slate-500">
                      Total entregado
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-gray-800 dark:text-slate-200">
                      {unitLabel(totalDelivered)}
                    </p>
                  </div>
                  <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                    <p className="text-xs text-gray-400 dark:text-slate-500">
                      No entregado
                    </p>
                    <p
                      className={cn(
                        'mt-0.5 text-sm font-semibold',
                        isPartial
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-gray-500 dark:text-slate-400'
                      )}
                    >
                      {unitLabel(missingUnits)}
                    </p>
                  </div>
                </div>

                {isPartial && (
                  <div>
                    <p className="mb-1 text-xs font-medium text-gray-600 dark:text-slate-300">
                      Motivo de la diferencia
                      <span className="ml-0.5 text-red-500">*</span>
                    </p>
                    <select
                      value={differenceReason}
                      onChange={(event) =>
                        setDifferenceReason(event.target.value)
                      }
                      className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <option value="">Selecciona un motivo...</option>
                      {DIFFERENCE_REASONS.map((reason) => (
                        <option key={reason} value={reason}>
                          {reason}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <p className="mb-1 text-xs font-medium text-gray-600 dark:text-slate-300">
                    Observaciones
                  </p>
                  <textarea
                    value={observations}
                    onChange={(event) => setObservations(event.target.value)}
                    rows={2}
                    placeholder="Indica observaciones sobre la entrega (opcional)..."
                    className="w-full resize-none rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  />
                </div>

                {isPartial && (
                  <>
                    <div>
                      <p className="mb-1 text-xs font-medium text-gray-600 dark:text-slate-300">
                        Evidencia del producto afectado
                      </p>
                      <label className="flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border border-gray-200 bg-white text-xs font-medium text-gray-600 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">
                        <Camera className="h-3.5 w-3.5" />
                        {differenceEvidenceName ??
                          'Adjuntar evidencia fotográfica'}
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png"
                          className="hidden"
                          onChange={(event) => {
                            setDifferenceEvidenceName(
                              event.target.files?.[0]?.name ?? null
                            );
                            event.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                    <p className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        Se registrará una incidencia por {unitLabel(missingUnits)}{' '}
                        no entregada
                        {missingUnits === 1 ? '' : 's'}. La mercadería
                        pendiente deberá permanecer bajo custodia hasta su
                        resolución.
                      </span>
                    </p>
                  </>
                )}
              </div>
            )}

            {/* PASO 2 · EVIDENCIAS */}
            {step === 2 && (
              <div className="space-y-4">
                <div className="border-b border-gray-100 pb-3 dark:border-slate-800">
                  <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                    {dispatch.clientName}
                  </p>
                  <p className="mt-1 text-xs text-gray-600 dark:text-slate-300">
                    {zoneCityLabel(dispatch)} · {dispatch.addressLine}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                    {dispatch.teamName ?? 'Sin asignar'} —{' '}
                    {dispatch.vehicleName ?? 'Sin vehículo'}
                    {route ? ` · ${route.name} — ${route.code}` : ''}
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    {totalDelivered} de {totalExpected} unidades verificadas
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium text-gray-600 dark:text-slate-300">
                    Evidencias fotográficas
                    <span className="ml-0.5 text-red-500">*</span>
                  </p>
                  <p className="mt-0.5 text-xs text-gray-400 dark:text-slate-500">
                    Adjunta fotografías de la mercadería entregada en el
                    destino (máx. 4)
                  </p>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(event) => {
                      handlePhotoFilesSelected(event.target.files);
                      event.target.value = '';
                    }}
                  />
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {photos.map((photo) => (
                      <div key={photo.id}>
                        <div className="relative flex h-24 items-center justify-center overflow-hidden rounded-md border border-gray-200 bg-gray-100 text-gray-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-600">
                          {photo.dataUrl ? (
                            <img
                              src={photo.dataUrl}
                              alt={photo.label}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Camera className="h-5 w-5" />
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setPhotos((current) =>
                                current.filter(
                                  (candidate) => candidate.id !== photo.id
                                )
                              )
                            }
                            aria-label={`Quitar foto ${photo.label}`}
                            className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-gray-600 shadow-sm hover:bg-gray-100"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                        <p className="mt-1 truncate text-xs font-medium text-gray-700 dark:text-slate-300">
                          {photo.label}
                        </p>
                        <p className="text-xs text-gray-400 dark:text-slate-500">
                          {photo.time}
                        </p>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      disabled={photos.length >= 4}
                      className="flex h-24 flex-col items-center justify-center gap-1 rounded-md border border-dashed border-gray-300 text-xs font-medium text-gray-500 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-600 dark:text-slate-400 dark:hover:bg-slate-800/50"
                    >
                      <Camera className="h-4 w-4" />
                      Agregar foto
                    </button>
                  </div>
                </div>

                <div className="border-t border-gray-100 pt-3 dark:border-slate-800">
                  <SectionLabel>Datos del receptor</SectionLabel>
                  <label className="mt-2 flex cursor-pointer items-start gap-2 text-xs text-gray-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={receivesClient}
                      onChange={(event) => {
                        const checked = event.target.checked;
                        setReceivesClient(checked);
                        setReceiverName(
                          checked ? dispatch.clientName : ''
                        );
                      }}
                      className="mt-0.5 h-3.5 w-3.5 rounded border-gray-300 accent-blue-600"
                    />
                    <span className="font-medium">
                      Recibe el titular del pedido
                    </span>
                  </label>
                  <p className="mb-1 mt-2 text-xs font-medium text-gray-600 dark:text-slate-300">
                    Nombre completo
                    <span className="ml-0.5 text-red-500">*</span>
                  </p>
                  <input
                    value={receiverName}
                    onChange={(event) => setReceiverName(event.target.value)}
                    placeholder="Nombre de quien recibe"
                    className="h-9 w-full rounded-md border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  />
                  <p className="mt-1 text-xs text-gray-400 dark:text-slate-500">
                    Si otra persona recibe la mercadería, desmarque esta opción
                  </p>
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-emerald-200 bg-emerald-50/50 px-3 py-2.5 text-xs text-gray-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={receptionConfirmed}
                    onChange={(event) =>
                      setReceptionConfirmed(event.target.checked)
                    }
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 accent-blue-600"
                  />
                  <span>
                    <span className="block font-semibold text-gray-900 dark:text-slate-100">
                      {isPartial
                        ? 'Confirmo recepción exitosa de los productos entregados'
                        : 'Confirmo recepción exitosa de los productos de la orden'}
                    </span>
                    <span className="mt-0.5 block text-gray-500 dark:text-slate-400">
                      El receptor confirma que verificó la mercadería y
                      recibió las cantidades indicadas.
                    </span>
                  </span>
                </label>

                <div className="border-t border-gray-100 pt-3 dark:border-slate-800">
                  <p className="text-xs font-medium text-gray-600 dark:text-slate-300">
                    Firma del receptor
                    <span className="ml-0.5 text-red-500">*</span>
                  </p>
                  {signatureDataUrl ? (
                    <div className="mt-2 rounded-md border border-gray-200 p-2 dark:border-slate-700">
                      <div className="flex h-16 items-center justify-center rounded bg-white">
                        <img
                          src={signatureDataUrl}
                          alt="Firma del receptor"
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <div className="mt-2 flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-gray-800 dark:text-slate-200">
                            {receiverName}
                          </p>
                          <p className="text-xs text-gray-400 dark:text-slate-500">
                            {signedAtLabel}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            Firma registrada
                          </p>
                          <div className="mt-1 flex justify-end gap-3 text-xs font-medium text-blue-600 dark:text-blue-400">
                            <button
                              type="button"
                              onClick={() => setSignatureOpen(true)}
                            >
                              Ver firma
                            </button>
                            <button
                              type="button"
                              onClick={() => setSignatureOpen(true)}
                            >
                              Volver a firmar
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSignatureOpen(true)}
                      className="mt-2 flex h-24 w-full flex-col items-center justify-center gap-1 rounded-md border border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800/50"
                    >
                      <Pencil className="h-4 w-4" />
                      <span className="text-xs font-semibold">
                        Capturar firma
                      </span>
                      <span className="text-xs text-gray-400 dark:text-slate-500">
                        Firmar directamente en el dispositivo
                      </span>
                    </button>
                  )}
                </div>

                <p className="flex items-start gap-2 text-xs text-gray-500 dark:text-slate-400">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  La fecha, hora y responsable de la entrega se registrarán
                  automáticamente
                </p>
              </div>
            )}

            {/* PASO 3 · CONFIRMACIÓN */}
            {step === 3 && (
              <div className="space-y-4">
                <div className="border-b border-gray-100 pb-3 dark:border-slate-800">
                  <SectionLabel>Información de entrega</SectionLabel>
                  <p className="mt-1.5 text-sm font-semibold text-gray-900 dark:text-slate-100">
                    {dispatch.clientName}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-600 dark:text-slate-300">
                    {zoneCityLabel(dispatch)} · {dispatch.addressLine}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                    Referencia: {dispatch.addressReference}
                  </p>
                  <p className="mt-1 text-xs text-gray-600 dark:text-slate-300">
                    Fecha: {formatNumericDate(dispatch.date)} · Horario
                    previsto: {timeWindowLabel(dispatch.timeWindow)}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-600 dark:text-slate-300">
                    Responsable: {dispatch.teamName ?? 'Sin asignar'} —{' '}
                    {dispatch.vehicleName ?? 'Sin vehículo'}
                    {route ? ` · ${route.name} — ${route.code}` : ''}
                  </p>
                </div>

                <div>
                  <SectionLabel>Resultado de la entrega</SectionLabel>
                  <div
                    className={cn(
                      'mt-2 rounded-md border px-3 py-2.5',
                      isPartial
                        ? 'border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10'
                        : 'border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={cn(
                          'inline-flex items-center gap-1.5 text-sm font-semibold',
                          isPartial
                            ? 'text-amber-800 dark:text-amber-300'
                            : 'text-emerald-700 dark:text-emerald-300'
                        )}
                      >
                        {isPartial ? (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        {isPartial
                          ? 'Entrega con diferencia'
                          : 'Entrega completa'}
                      </p>
                      <span
                        className={cn(
                          'text-xs font-semibold',
                          isPartial
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-emerald-700 dark:text-emerald-300'
                        )}
                      >
                        {percentLabel}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-xs">
                      <span
                        className={cn(
                          isPartial
                            ? 'text-amber-800 dark:text-amber-300'
                            : 'text-emerald-700 dark:text-emerald-300'
                        )}
                      >
                        {totalDelivered} de {totalExpected} unidades
                        entregadas
                      </span>
                      {isPartial && (
                        <span className="font-medium text-red-600 dark:text-red-400">
                          {unitLabel(missingUnits)} no entregada
                          {missingUnits === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>
                    <div
                      className={cn(
                        'mt-1.5 h-1.5 overflow-hidden rounded-full',
                        isPartial
                          ? 'bg-amber-100 dark:bg-amber-500/20'
                          : 'bg-emerald-100 dark:bg-emerald-500/20'
                      )}
                    >
                      <div
                        className={cn(
                          'h-full rounded-full',
                          isPartial ? 'bg-amber-500' : 'bg-emerald-500'
                        )}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <SectionLabel>Productos entregados</SectionLabel>
                  <div className="mt-2 divide-y divide-gray-100 rounded-md border border-gray-200 px-3 dark:divide-slate-800 dark:border-slate-700">
                    {dispatch.products.map((product) => {
                      const delivered = quantities[product.id] ?? 0;
                      const missing = product.quantity - delivered;
                      return (
                        <div
                          key={product.id}
                          className="flex items-center gap-2.5 py-2.5"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-gray-200 bg-gray-50 text-gray-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
                            <Package className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                              {product.name}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-slate-400">
                              {product.sku}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-xs font-medium text-gray-700 dark:text-slate-300">
                              {delivered} de {product.quantity} unidades
                            </p>
                            {missing > 0 && (
                              <p className="mt-0.5 text-xs font-medium text-red-600 dark:text-red-400">
                                {unitLabel(missing)} faltante
                                {missing === 1 ? '' : 's'}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-xs">
                    <span className="font-semibold text-gray-800 dark:text-slate-200">
                      Total
                    </span>
                    <span className="font-semibold text-gray-800 dark:text-slate-200">
                      {isPartial
                        ? `${totalDelivered} de ${totalExpected} unidades entregadas`
                        : `${totalDelivered} unidades entregadas`}
                    </span>
                  </div>
                </div>

                {isPartial && (
                  <div>
                    <SectionLabel>Incidencia asociada</SectionLabel>
                    <div className="mt-2 rounded-md border border-gray-200 p-3 dark:border-slate-700">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1 text-xs">
                          <p className="text-gray-600 dark:text-slate-300">
                            <span className="text-gray-400 dark:text-slate-500">
                              Motivo:
                            </span>{' '}
                            <span className="font-medium text-gray-800 dark:text-slate-200">
                              {differenceReason}
                            </span>
                          </p>
                          <p className="text-gray-600 dark:text-slate-300">
                            <span className="text-gray-400 dark:text-slate-500">
                              Producto:
                            </span>{' '}
                            {affectedProduct?.name ?? '—'}
                          </p>
                          <p className="text-gray-600 dark:text-slate-300">
                            <span className="text-gray-400 dark:text-slate-500">
                              Cantidad afectada:
                            </span>{' '}
                            <span className="font-medium text-red-600 dark:text-red-400">
                              {unitLabel(missingUnits)}
                            </span>
                          </p>
                          <p className="text-gray-600 dark:text-slate-300">
                            <span className="text-gray-400 dark:text-slate-500">
                              Observación:
                            </span>{' '}
                            {observations.trim() || 'Sin observaciones.'}
                          </p>
                          <p className="text-gray-600 dark:text-slate-300">
                            <span className="text-gray-400 dark:text-slate-500">
                              Estado de la mercadería pendiente:
                            </span>{' '}
                            Bajo custodia del equipo de entrega
                          </p>
                        </div>
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-gray-200 bg-gray-100 text-gray-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
                          <Camera className="h-4 w-4" />
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <div className="border-t border-gray-100 pt-3 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <SectionLabel>Evidencias y recepción</SectionLabel>
                    <button
                      type="button"
                      onClick={() =>
                        toast('Evidencias de entrega', {
                          description: `${photos.length} ${
                            photos.length === 1
                              ? 'fotografía registrada'
                              : 'fotografías registradas'
                          } y firma del receptor.`,
                        })
                      }
                      className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      Ver evidencias
                    </button>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    {photos.map((photo) => (
                      <span
                        key={photo.id}
                        className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border border-gray-200 bg-gray-100 text-gray-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-600"
                      >
                        {photo.dataUrl ? (
                          <img
                            src={photo.dataUrl}
                            alt={photo.label}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Camera className="h-4 w-4" />
                        )}
                      </span>
                    ))}
                  </div>
                  <div className="mt-2 flex items-center gap-2 rounded-md border border-gray-200 px-2.5 py-2 dark:border-slate-700">
                    <span className="flex h-8 w-14 shrink-0 items-center justify-center overflow-hidden rounded border border-gray-200 bg-white">
                      {signatureDataUrl ? (
                        <img
                          src={signatureDataUrl}
                          alt="Firma del receptor"
                          className="max-h-full max-w-full object-contain"
                        />
                      ) : (
                        <Pencil className="h-3.5 w-3.5 text-gray-400" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-gray-500 dark:text-slate-400">
                        Recibido por:{' '}
                        <span className="font-semibold text-gray-800 dark:text-slate-200">
                          {receiverName}
                        </span>
                      </p>
                      <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Firma registrada
                      </p>
                      {receptionConfirmed && (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Recepción confirmada
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSignatureOpen(true)}
                      className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      Ver firma
                    </button>
                  </div>
                </div>

                <div className="border-t border-gray-100 pt-3 dark:border-slate-800">
                  <SectionLabel>Observaciones</SectionLabel>
                  <p className="mt-1 text-sm text-gray-600 dark:text-slate-300">
                    {observations.trim() ||
                      'Sin observaciones adicionales.'}
                  </p>
                </div>

                <p className="flex items-start gap-2 rounded-md border border-gray-200 bg-gray-50/70 px-3 py-2 text-xs text-gray-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Al confirmar, se registrará la entrega, se actualizará el
                  estado del despacho y se conservarán las evidencias en su
                  expediente.
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-gray-100 px-5 py-3 dark:border-slate-800">
            <Button
              variant="outline"
              size="sm"
              onClick={handleBack}
              className="h-9 text-sm"
            >
              Anterior
            </Button>
            <Button
              size="sm"
              disabled={!canContinue}
              onClick={() => {
                if (step === 1) {
                  setStep(2);
                } else if (step === 2) {
                  setStep(3);
                } else {
                  handleConfirm();
                }
              }}
              className="h-8 bg-blue-600 text-sm text-gray-50 hover:bg-blue-700 disabled:opacity-50 dark:text-slate-100"
            >
              {step === 3
                ? isPartial
                  ? 'Confirmar entrega parcial'
                  : 'Confirmar entrega'
                : 'Continuar'}
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      <SignatureCaptureDialog
        open={signatureOpen}
        onOpenChange={setSignatureOpen}
        dispatch={dispatch}
        deliveredUnits={totalDelivered}
        totalUnits={totalExpected}
        initialSignature={signatureDataUrl}
        onSave={(dataUrl) => setSignatureDataUrl(dataUrl)}
      />
    </>
  );
}
