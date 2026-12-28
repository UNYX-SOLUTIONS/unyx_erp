// frontend/src/features/logistics/components/control-center/ReportIncidentSheet.tsx

'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Info,
  Package,
  X,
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
import { useControlCenterStore } from '../../stores/control-center-store';
import type {
  Dispatch,
  DispatchDeliveryEvidencePhoto,
  IncidentReportPayload,
} from '../../types/logistics.types';
import {
  addMinutesToTime,
  formatLongDate,
  formatNumericDate,
  startTimeOf,
} from '../../utils/logistics-format';
import { DispatchStatusBadge } from './DispatchStatusBadge';

type Step = 1 | 2;

interface Props {
  dispatch: Dispatch | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBackToDetail?: (dispatch: Dispatch) => void;
  onConfirm: (dispatch: Dispatch, payload: IncidentReportPayload) => void;
}

const STEPS: Array<{ value: Step; label: string }> = [
  { value: 1, label: 'Incidencia' },
  { value: 2, label: 'Evidencias y confirmación' },
];

const INCIDENT_MOTIVES = [
  'Cliente no disponible',
  'Producto dañado',
  'Faltante de mercadería',
  'Producto incorrecto',
  'Dirección incorrecta',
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

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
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

export function ReportIncidentSheet({
  dispatch,
  open,
  onOpenChange,
  onBackToDetail,
  onConfirm,
}: Props) {
  const routes = useControlCenterStore((state) => state.routes);

  const [step, setStep] = useState<Step>(1);
  const [motive, setMotive] = useState('');
  const [description, setDescription] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [affectedQuantities, setAffectedQuantities] = useState<
    Record<string, number>
  >({});
  const [photos, setPhotos] = useState<DispatchDeliveryEvidencePhoto[]>([]);

  useEffect(() => {
    if (!open || !dispatch) {
      return;
    }
    setStep(1);
    setMotive('');
    setDescription('');
    setSelectedProductIds([]);
    setAffectedQuantities(
      Object.fromEntries(
        dispatch.products.map((product) => [product.id, 0])
      )
    );
    setPhotos([]);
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

  const totalUnits = dispatch.products.reduce(
    (sum, product) => sum + product.quantity,
    0
  );
  const affectsWhole = motive === 'Cliente no disponible';
  const affectedTotal = affectsWhole
    ? totalUnits
    : dispatch.products.reduce((sum, product) => {
        if (!selectedProductIds.includes(product.id)) {
          return sum;
        }
        const quantity = Math.trunc(
          affectedQuantities[product.id] ?? 0
        );
        return sum + Math.max(0, Math.min(product.quantity, quantity));
      }, 0);
  const unaffectedUnits = Math.max(0, totalUnits - affectedTotal);
  const affectedProducts = dispatch.products.filter(
    (product) => affectsWhole || selectedProductIds.includes(product.id)
  );
  const registrationTime = addMinutesToTime(
    startTimeOf(dispatch.timeWindow),
    15
  );

  const canContinue =
    step === 1
      ? Boolean(motive && description.trim()) &&
        (affectsWhole || affectedTotal > 0)
      : photos.length > 0;

  const handleBack = () => {
    if (step === 1) {
      onOpenChange(false);
      onBackToDetail?.(dispatch);
      return;
    }
    setStep(1);
  };

  const toggleProduct = (productId: string) => {
    setSelectedProductIds((current) => {
      const selected = current.includes(productId);
      if (selected) {
        setAffectedQuantities((quantities) => ({
          ...quantities,
          [productId]: 0,
        }));
        return current.filter((id) => id !== productId);
      }
      const product = dispatch.products.find(
        (candidate) => candidate.id === productId
      );
      setAffectedQuantities((quantities) => ({
        ...quantities,
        [productId]: Math.min(1, product?.quantity ?? 1),
      }));
      return [...current, productId];
    });
  };

  const handleAddPhoto = () => {
    if (photos.length >= 4) {
      return;
    }
    const label =
      affectedProducts[photos.length % Math.max(1, affectedProducts.length)]
        ?.name ?? 'Evidencia fotográfica';
    setPhotos((current) => [
      ...current,
      {
        id: `incident-photo-${Date.now()}-${current.length}`,
        label,
        time: addMinutesToTime(
          startTimeOf(dispatch.timeWindow),
          14
        ),
      },
    ]);
  };

  const handleConfirm = () => {
    const payload: IncidentReportPayload = {
      motive: motive.trim(),
      description: description.trim(),
      affectsWholeDispatch: affectsWhole,
      affectedProducts: affectsWhole
        ? dispatch.products.map((product) => ({
            productId: product.id,
            quantity: product.quantity,
          }))
        : dispatch.products
            .filter(
              (product) =>
                selectedProductIds.includes(product.id) &&
                (affectedQuantities[product.id] ?? 0) > 0
            )
            .map((product) => ({
              productId: product.id,
              quantity: Math.min(
                product.quantity,
                Math.trunc(affectedQuantities[product.id] ?? 0)
              ),
            })),
      photos,
    };
    onConfirm(dispatch, payload);
    onOpenChange(false);
  };

  const renderSummaryHeader = () => (
    <div className="border-b border-gray-100 pb-3 dark:border-slate-800">
      <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
        {dispatch.clientName}
      </p>
      <p className="mt-1 text-[10px] text-gray-600 dark:text-slate-300">
        {zoneCityLabel(dispatch)} · {dispatch.addressLine}
      </p>
      <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
        Referencia: {dispatch.addressReference}
      </p>
      <p className="mt-1.5 text-[10px] text-gray-600 dark:text-slate-300">
        Fecha: {formatLongDate(dispatch.date)} · Horario previsto:{' '}
        {timeWindowLabel(dispatch.timeWindow)}
      </p>
      <p className="mt-0.5 text-[10px] text-gray-600 dark:text-slate-300">
        Responsable: {dispatch.teamName ?? 'Sin asignar'} —{' '}
        {dispatch.vehicleName ?? 'Sin vehículo'}
        {route ? ` · ${route.name} — ${route.code}` : ''}
      </p>
    </div>
  );

  const renderProductRows = (mode: 'plain' | 'whole' | 'selectable') => (
    <div className="mt-2 divide-y divide-gray-100 dark:divide-slate-800">
      {dispatch.products.map((product) => {
        const selected = selectedProductIds.includes(product.id);
        const quantity = affectedQuantities[product.id] ?? 0;
        return (
          <div
            key={product.id}
            className="flex items-center gap-2.5 py-2.5"
          >
            {mode === 'selectable' && (
              <input
                type="checkbox"
                checked={selected}
                onChange={() => toggleProduct(product.id)}
                className="h-3.5 w-3.5 rounded border-gray-300 accent-blue-600"
              />
            )}
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-gray-200 bg-gray-50 text-gray-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
              <Package className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold text-gray-900 dark:text-slate-100">
                {product.name}
              </p>
              <p
                className={cn(
                  'text-[9px]',
                  mode === 'whole'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-gray-500 dark:text-slate-400'
                )}
              >
                {mode === 'whole'
                  ? `${product.sku} · ${product.quantity} de ${product.quantity} unidades afectadas.`
                  : mode === 'selectable'
                    ? `${product.sku} · Bajo custodia: ${product.quantity} unidades`
                    : `${product.sku} · ${product.quantity} unidades`}
              </p>
            </div>
            {mode === 'selectable' && (
              <input
                type="number"
                min={0}
                max={product.quantity}
                disabled={!selected}
                value={selected ? quantity : 0}
                onChange={(event) =>
                  setAffectedQuantities((current) => ({
                    ...current,
                    [product.id]: Math.max(
                      0,
                      Math.min(
                        product.quantity,
                        Math.trunc(Number(event.target.value) || 0)
                      )
                    ),
                  }))
                }
                className="h-7 w-14 shrink-0 rounded-md border border-gray-200 bg-white px-2 text-center text-xs text-gray-800 outline-none focus:border-blue-500 disabled:bg-gray-50 disabled:text-gray-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:disabled:bg-slate-800/60"
              />
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
      >
        <SheetHeader className="border-b border-gray-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2 pr-6">
            <SheetTitle className="text-base">Reportar incidencia</SheetTitle>
            <DispatchStatusBadge status="IN_ROUTE" />
          </div>
          <SheetDescription className="text-[10px]">
            {dispatch.code} · {dispatch.orderNumber} · {dispatch.orderCode}
          </SheetDescription>
        </SheetHeader>

        <StepIndicator step={step} />

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
          {step === 1 && (
            <div className="space-y-4">
              {renderSummaryHeader()}

              <div className="space-y-3">
                <SectionLabel>Información de la incidencia</SectionLabel>
                <div>
                  <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
                    Motivo de la incidencia
                    <span className="ml-0.5 text-red-500">*</span>
                  </p>
                  <select
                    value={motive}
                    onChange={(event) => setMotive(event.target.value)}
                    className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <option value="">Seleccionar motivo de la incidencia</option>
                    {INCIDENT_MOTIVES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
                    Descripción de lo ocurrido
                    <span className="ml-0.5 text-red-500">*</span>
                  </p>
                  <textarea
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    rows={3}
                    placeholder="Describe brevemente el inconveniente presentado durante la entrega..."
                    className="w-full resize-none rounded-md border border-gray-200 bg-white px-3 py-2 text-xs text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  />
                </div>
              </div>

              {!motive && (
                <>
                  <div>
                    <SectionLabel>Mercadería del despacho</SectionLabel>
                    {renderProductRows('plain')}
                    <p className="mt-1 text-right text-[10px] text-gray-500 dark:text-slate-400">
                      {dispatch.products.length}{' '}
                      {dispatch.products.length === 1
                        ? 'variante'
                        : 'variantes'}{' '}
                      · {unitLabel(totalUnits)}.
                    </p>
                  </div>
                  <p className="flex items-start gap-2 rounded-md border border-gray-200 bg-gray-50/70 px-3 py-2 text-[10px] text-gray-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    La incidencia será registrada en el expediente del despacho
                    para su posterior gestión. La fecha, hora y responsable se
                    registrarán automáticamente.
                  </p>
                </>
              )}

              {motive && (
                <>
                  <p className="flex items-center gap-1.5 text-[10px] text-gray-500 dark:text-slate-400">
                    <Info className="h-3.5 w-3.5" />
                    {affectsWhole
                      ? 'Esta incidencia afecta a la totalidad del despacho.'
                      : 'Seleccione los productos afectados e indique las cantidades correspondientes.'}
                  </p>

                  <div>
                    <SectionLabel>Mercadería afectada</SectionLabel>
                    {renderProductRows(
                      affectsWhole ? 'whole' : 'selectable'
                    )}
                    {affectsWhole && (
                      <p className="mt-1 text-right text-[10px] text-gray-500 dark:text-slate-400">
                        {dispatch.products.length}{' '}
                        {dispatch.products.length === 1
                          ? 'variante'
                          : 'variantes'}{' '}
                        · {unitLabel(totalUnits)}.
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {affectsWhole ? (
                      <>
                        <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                          <p className="text-[9px] text-gray-400 dark:text-slate-500">
                            Total esperado
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-gray-800 dark:text-slate-200">
                            {unitLabel(totalUnits)}
                          </p>
                        </div>
                        <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                          <p className="text-[9px] text-gray-400 dark:text-slate-500">
                            Total entregado
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-gray-800 dark:text-slate-200">
                            0 unidades
                          </p>
                        </div>
                        <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                          <p className="text-[9px] text-gray-400 dark:text-slate-500">
                            No entregado
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-red-600 dark:text-red-400">
                            {unitLabel(totalUnits)}
                          </p>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                          <p className="text-[9px] text-gray-400 dark:text-slate-500">
                            Bajo custodia
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-gray-800 dark:text-slate-200">
                            {unitLabel(totalUnits)}
                          </p>
                        </div>
                        <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                          <p className="text-[9px] text-gray-400 dark:text-slate-500">
                            Sin afectación
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-gray-800 dark:text-slate-200">
                            {unitLabel(unaffectedUnits)}
                          </p>
                        </div>
                        <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                          <p className="text-[9px] text-gray-400 dark:text-slate-500">
                            Afectadas
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-red-600 dark:text-red-400">
                            {unitLabel(affectedTotal)}
                          </p>
                        </div>
                      </>
                    )}
                  </div>

                  {affectsWhole ? (
                    <p className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        No se ha realizado la entrega. Las {totalUnits}{' '}
                        unidades permanecerán bajo custodia del equipo de
                        entrega hasta que se determine la resolución de la
                        incidencia.
                      </span>
                    </p>
                  ) : affectedTotal > 0 ? (
                    <p className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        Se reportará una incidencia por {unitLabel(affectedTotal)}{' '}
                        {motive === 'Producto dañado'
                          ? affectedTotal === 1
                            ? 'dañada'
                            : 'dañadas'
                          : affectedTotal === 1
                            ? 'afectada'
                            : 'afectadas'}
                        . La mercadería permanecerá bajo custodia del equipo de
                        entrega hasta que se registre su entrega o se determine
                        la resolución correspondiente.
                      </span>
                    </p>
                  ) : null}
                </>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              {renderSummaryHeader()}

              <div>
                <SectionLabel>Resumen de la incidencia</SectionLabel>
                <div className="mt-1.5 rounded-md border border-gray-200 bg-gray-50/60 px-3 py-2.5 text-[10px] dark:border-slate-700 dark:bg-slate-800/40">
                  <p className="text-gray-600 dark:text-slate-300">
                    <span className="text-gray-400 dark:text-slate-500">
                      Motivo:
                    </span>{' '}
                    <span className="font-semibold text-gray-800 dark:text-slate-200">
                      {motive}
                    </span>
                  </p>
                  <p className="mt-1 text-gray-600 dark:text-slate-300">
                    <span className="text-gray-400 dark:text-slate-500">
                      Descripción:
                    </span>{' '}
                    {description.trim()}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {affectedProducts.map((product) => {
                  const affected = affectsWhole
                    ? product.quantity
                    : Math.min(
                        product.quantity,
                        Math.trunc(affectedQuantities[product.id] ?? 0)
                      );
                  return (
                    <div
                      key={product.id}
                      className="flex items-center gap-2.5 rounded-md border border-gray-200 px-3 py-2 dark:border-slate-700"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-gray-200 bg-gray-50 text-gray-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
                        <Package className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-gray-900 dark:text-slate-100">
                          {product.name}
                        </p>
                        <p className="text-[9px] font-medium text-red-600 dark:text-red-400">
                          {product.sku} · {affected} de {product.quantity}{' '}
                          unidades afectadas.
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {affectsWhole ? (
                  <>
                    <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                      <p className="text-[9px] text-gray-400 dark:text-slate-500">
                        Total esperado
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-gray-800 dark:text-slate-200">
                        {unitLabel(totalUnits)}
                      </p>
                    </div>
                    <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                      <p className="text-[9px] text-gray-400 dark:text-slate-500">
                        Total entregado
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-gray-800 dark:text-slate-200">
                        0 unidades
                      </p>
                    </div>
                    <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                      <p className="text-[9px] text-gray-400 dark:text-slate-500">
                        No entregado
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-red-600 dark:text-red-400">
                        {unitLabel(totalUnits)}
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                      <p className="text-[9px] text-gray-400 dark:text-slate-500">
                        Bajo custodia
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-gray-800 dark:text-slate-200">
                        {unitLabel(totalUnits)}
                      </p>
                    </div>
                    <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                      <p className="text-[9px] text-gray-400 dark:text-slate-500">
                        Sin afectación
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-gray-800 dark:text-slate-200">
                        {unitLabel(unaffectedUnits)}
                      </p>
                    </div>
                    <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
                      <p className="text-[9px] text-gray-400 dark:text-slate-500">
                        Afectadas
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-red-600 dark:text-red-400">
                        {unitLabel(affectedTotal)}
                      </p>
                    </div>
                  </>
                )}
              </div>

              <div>
                <p className="text-[10px] font-medium text-gray-600 dark:text-slate-300">
                  Evidencias fotográficas
                  <span className="ml-0.5 text-red-500">*</span>
                </p>
                <p className="mt-0.5 text-[9px] text-gray-400 dark:text-slate-500">
                  Registre fotografías que permitan documentar la incidencia.
                </p>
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
                          aria-label="Quitar evidencia"
                          className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-gray-600 shadow-sm hover:bg-gray-100"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                      <p className="mt-1 text-center text-[8px] text-gray-400 dark:text-slate-500">
                        {photo.time}
                      </p>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={handleAddPhoto}
                    disabled={photos.length >= 4}
                    className="flex h-24 flex-col items-center justify-center gap-1 rounded-md border border-dashed border-gray-300 text-[10px] font-medium text-gray-500 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-600 dark:text-slate-400 dark:hover:bg-slate-800/50"
                  >
                    <Camera className="h-4 w-4" />
                    Agregar foto
                  </button>
                </div>
              </div>

              <div className="rounded-md border border-gray-200 px-3 py-2.5 text-[10px] dark:border-slate-700">
                <SectionLabel>Custodia de mercadería</SectionLabel>
                <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
                  <p className="text-gray-600 dark:text-slate-300">
                    <span className="text-gray-400 dark:text-slate-500">
                      Responsable:
                    </span>{' '}
                    {dispatch.teamName ?? 'Sin asignar'}
                  </p>
                  <p className="text-gray-600 dark:text-slate-300">
                    <span className="text-gray-400 dark:text-slate-500">
                      Vehículo:
                    </span>{' '}
                    {dispatch.vehicleName ?? 'Sin vehículo'}
                  </p>
                  <p className="col-span-2 text-gray-600 dark:text-slate-300">
                    <span className="text-gray-400 dark:text-slate-500">
                      Ruta:
                    </span>{' '}
                    {route ? `${route.name} — ${route.code}` : 'Sin ruta asignada'}
                  </p>
                  <p className="text-gray-600 dark:text-slate-300">
                    <span className="text-gray-400 dark:text-slate-500">
                      Mercadería bajo custodia:
                    </span>{' '}
                    {unitLabel(totalUnits)}
                  </p>
                  <p className="text-gray-600 dark:text-slate-300">
                    <span className="text-gray-400 dark:text-slate-500">
                      Unidades afectadas:
                    </span>{' '}
                    <span className="font-medium text-red-600 dark:text-red-400">
                      {unitLabel(affectedTotal)}
                    </span>
                  </p>
                  <p className="col-span-2 text-gray-600 dark:text-slate-300">
                    <span className="text-gray-400 dark:text-slate-500">
                      Unidades entregadas:
                    </span>{' '}
                    0 unidades
                  </p>
                </div>
                <p className="mt-2 text-[9px] text-gray-500 dark:text-slate-400">
                  La mercadería continúa bajo custodia del equipo de entrega.
                </p>
              </div>

              <div className="rounded-md border border-gray-200 px-3 py-2.5 text-[10px] dark:border-slate-700">
                <SectionLabel>Información del registro</SectionLabel>
                <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
                  <p className="text-gray-600 dark:text-slate-300">
                    <span className="text-gray-400 dark:text-slate-500">
                      Responsable:
                    </span>{' '}
                    {dispatch.teamName ?? 'Sin asignar'}
                  </p>
                  <p className="text-gray-600 dark:text-slate-300">
                    <span className="text-gray-400 dark:text-slate-500">
                      Fecha:
                    </span>{' '}
                    {formatNumericDate(dispatch.date)}
                  </p>
                  <p className="text-gray-600 dark:text-slate-300">
                    <span className="text-gray-400 dark:text-slate-500">
                      Hora:
                    </span>{' '}
                    {registrationTime}
                  </p>
                </div>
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
            onClick={() => {
              if (step === 1) {
                setStep(2);
              } else {
                handleConfirm();
              }
            }}
            className="h-8 bg-blue-600 text-xs text-gray-50 hover:bg-blue-700 disabled:opacity-50 dark:text-slate-100"
          >
            {step === 1 ? 'Continuar' : 'Registrar incidencia'}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
