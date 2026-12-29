'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import type { Incident, IncidentAction } from '../../types/incidents.types';
import {
  buildReplacementObservations,
  getReplaceableQuantity,
  nextOrderCode,
  REPLACEMENT_WAREHOUSES,
  unitLabel,
} from '../../utils/incidents';
import { IncidentStatusBadge } from './IncidentStatusBadge';
import {
  IncidentInfoNote,
  IncidentMiniStat,
  IncidentProductAvatar,
  IncidentQuantityInput,
  IncidentSectionLabel,
  IncidentSummaryGrid,
} from './IncidentSheetAtoms';

interface Props {
  incident: Incident;
  initialAction?: IncidentAction | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBack: () => void;
  onConfirm: (action: IncidentAction) => void;
}

function defaultWarehouseCode(incident: Incident): string {
  return REPLACEMENT_WAREHOUSES.some(
    (warehouse) => warehouse.code === incident.warehouse.code
  )
    ? incident.warehouse.code
    : REPLACEMENT_WAREHOUSES[0].code;
}

export function IncidentReplacementSheet({
  incident,
  initialAction,
  open,
  onOpenChange,
  onBack,
  onConfirm,
}: Props) {
  const affectedProducts = useMemo(
    () =>
      incident.products.filter(
        (product) => getReplaceableQuantity(incident, product) > 0
      ),
    [incident]
  );
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [warehouseCode, setWarehouseCode] = useState(
    defaultWarehouseCode(incident)
  );
  const [observations, setObservations] = useState('');

  useEffect(() => {
    if (!open) {
      return;
    }
    const savedQuantities = new Map(
      (initialAction?.quantities ?? []).map((item) => [
        item.productId,
        item.quantity,
      ])
    );
    const nextQuantities: Record<string, number> = {};
    for (const product of incident.products) {
      const max = getReplaceableQuantity(incident, product);
      if (max === 0) {
        continue;
      }
      const saved = savedQuantities.get(product.id);
      nextQuantities[product.id] = Math.max(
        0,
        Math.min(max, saved ?? max)
      );
    }
    setQuantities(nextQuantities);
    setWarehouseCode(
      initialAction?.warehouseCode ?? defaultWarehouseCode(incident)
    );
    setObservations(
      initialAction?.observations ??
        buildReplacementObservations(incident)
    );
  }, [incident, initialAction, open]);

  const affectedTotal = affectedProducts.reduce(
    (sum, product) => sum + getReplaceableQuantity(incident, product),
    0
  );
  const replacementTotal = affectedProducts.reduce((sum, product) => {
    const value = Math.max(
      0,
      Math.min(
        getReplaceableQuantity(incident, product),
        quantities[product.id] ?? 0
      )
    );
    return sum + value;
  }, 0);
  const pendingAssignment = Math.max(0, affectedTotal - replacementTotal);
  const selectedWarehouse =
    REPLACEMENT_WAREHOUSES.find(
      (warehouse) => warehouse.code === warehouseCode
    ) ?? REPLACEMENT_WAREHOUSES[0];
  const sufficientStock =
    selectedWarehouse.stock >= replacementTotal;
  const canConfirm = replacementTotal > 0 && sufficientStock;

  const handleConfirm = () => {
    if (!canConfirm) {
      return;
    }
    const payloadQuantities = affectedProducts
      .map((product) => ({
        productId: product.id,
        quantity: Math.max(
          0,
          Math.min(
            getReplaceableQuantity(incident, product),
            quantities[product.id] ?? 0
          )
        ),
      }))
      .filter((item) => item.quantity > 0);
    onConfirm({
      id:
        initialAction?.id ??
        `${incident.code}-action-replacement-${Date.now()}`,
      type: 'REPLACEMENT',
      status: 'PENDING',
      quantities: payloadQuantities,
      observations: observations.trim(),
      orderCode: initialAction?.orderCode ?? nextOrderCode(incident, 'REP'),
      warehouseCode,
      replacementStage:
        initialAction?.replacementStage ?? 'PREPARACION',
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl"
      >
        <SheetHeader className="border-b border-gray-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2 pr-6">
            <SheetTitle className="text-lg">
              Reposición de productos
            </SheetTitle>
            <IncidentStatusBadge status={incident.status} />
          </div>
          <SheetDescription className="text-xs">
            {incident.code} · {incident.dispatchCode} ·{' '}
            {incident.orderCode}
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-4 pt-4">
          <IncidentSummaryGrid
            items={[
              { label: 'Cliente', value: incident.client.name },
              { label: 'Motivo original', value: incident.motive },
              {
                label: 'Responsable de resolución',
                value: incident.resolution.responsible ?? 'Sin asignar',
              },
              { label: 'Pedido original', value: incident.orderCode },
            ]}
          />

          <section>
            <IncidentSectionLabel>Productos a reponer</IncidentSectionLabel>
            <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
              Seleccione los productos afectados que requieren reposición.
            </p>

            {affectedProducts.length === 0 ? (
              <div className="mt-2 rounded-lg border border-dashed border-gray-300 px-3 py-6 text-center text-xs text-gray-500 dark:border-slate-700 dark:text-slate-400">
                Esta incidencia no tiene unidades afectadas para reponer.
              </div>
            ) : (
              <div className="mt-2 divide-y divide-gray-100 rounded-lg border border-gray-200 dark:divide-slate-800 dark:border-slate-700">
                {affectedProducts.map((product) => (
                  <div
                    key={product.id}
                    className="flex items-start gap-2.5 p-3"
                  >
                    <IncidentProductAvatar />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                        {product.name}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-slate-400">
                        SKU: {product.sku}
                      </p>
                      <div className="mt-1 space-y-0.5 text-xs text-gray-500 dark:text-slate-400">
                        <p>
                          Cantidad original: {unitLabel(product.quantity)}
                        </p>
                        <p>
                          Cantidad afectada:{' '}
                          <span className="font-medium text-red-600 dark:text-red-400">
                            {unitLabel(
                              getReplaceableQuantity(incident, product)
                            )}
                          </span>
                        </p>
                        <p>Reposiciones anteriores: 0 unidades</p>
                        <p>
                          Motivo: {product.affectedNote ?? incident.motive}.
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs text-gray-500 dark:text-slate-400">
                        Cantidad a reponer
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <IncidentQuantityInput
                          value={quantities[product.id] ?? 0}
                          max={getReplaceableQuantity(incident, product)}
                          onChange={(value) =>
                            setQuantities((current) => ({
                              ...current,
                              [product.id]: value,
                            }))
                          }
                          ariaLabel={`Cantidad a reponer de ${product.name}`}
                        />
                        <span className="text-xs text-gray-400 dark:text-slate-500">
                          Máx: {getReplaceableQuantity(incident, product)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section>
            <IncidentSectionLabel>
              Disponibilidad de bodega
            </IncidentSectionLabel>
            <div className="mt-2 overflow-hidden rounded-lg border border-gray-200 dark:border-slate-700">
              <div className="grid grid-cols-[1fr_96px_70px] items-center gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2 text-xs font-medium uppercase tracking-wide text-gray-500 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400">
                <span>Bodega</span>
                <span>Stock disponible</span>
                <span className="text-center">Selección</span>
              </div>
              {REPLACEMENT_WAREHOUSES.map((warehouse) => {
                const selected = warehouseCode === warehouse.code;
                return (
                  <label
                    key={warehouse.code}
                    className={cn(
                      'grid cursor-pointer grid-cols-[1fr_96px_70px] items-center gap-2 border-b border-gray-100 px-3 py-2.5 text-xs last:border-0 dark:border-slate-800',
                      selected
                        ? 'bg-blue-50/40 dark:bg-blue-500/10'
                        : 'hover:bg-gray-50 dark:hover:bg-slate-800/50'
                    )}
                  >
                    <span className="font-medium text-gray-800 dark:text-slate-200">
                      {warehouse.city} — {warehouse.code}
                    </span>
                    <span className="font-medium text-emerald-600 dark:text-emerald-400">
                      {warehouse.stock} unidades
                    </span>
                    <span className="flex justify-center">
                      <input
                        type="radio"
                        name="replacement-warehouse"
                        checked={selected}
                        onChange={() =>
                          setWarehouseCode(warehouse.code)
                        }
                        aria-label={`Seleccionar bodega ${warehouse.city}`}
                        className="h-3.5 w-3.5 accent-blue-600"
                      />
                    </span>
                  </label>
                );
              })}
            </div>
            <div className="mt-2 rounded-md border border-gray-200 px-3 py-2 text-xs dark:border-slate-700">
              <p className="font-medium text-gray-800 dark:text-slate-200">
                Bodega seleccionada: {selectedWarehouse.city} —{' '}
                {selectedWarehouse.code}
              </p>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-gray-600 dark:text-slate-300">
                <span>Cantidad requerida: {unitLabel(replacementTotal)}</span>
                <span
                  className={cn(
                    'font-medium',
                    sufficientStock
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  )}
                >
                  {sufficientStock
                    ? 'Disponibilidad suficiente'
                    : 'Disponibilidad insuficiente'}
                </span>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-3 gap-2">
            <IncidentMiniStat
              label="Unidades afectadas"
              value={unitLabel(affectedTotal)}
            />
            <IncidentMiniStat
              label="Unidades a reponer"
              value={unitLabel(replacementTotal)}
              tone="blue"
            />
            <IncidentMiniStat
              label="Pendientes de asignación"
              value={unitLabel(pendingAssignment)}
            />
          </div>

          <section>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-gray-200 p-3 text-xs dark:border-slate-700">
              <p className="text-gray-700 dark:text-slate-300">
                <span className="text-gray-400 dark:text-slate-500">
                  Pedido:{' '}
                </span>
                <span className="font-medium text-gray-800 dark:text-slate-200">
                  {incident.orderCode}
                </span>
              </p>
              <p className="text-gray-700 dark:text-slate-300">
                <span className="text-gray-400 dark:text-slate-500">
                  Despacho original:{' '}
                </span>
                <span className="font-medium text-gray-800 dark:text-slate-200">
                  {incident.dispatchCode}
                </span>
              </p>
              <p className="text-gray-700 dark:text-slate-300">
                <span className="text-gray-400 dark:text-slate-500">
                  Tipo de operación:{' '}
                </span>
                <span className="font-medium text-gray-800 dark:text-slate-200">
                  Reposición por incidencia
                </span>
              </p>
              <p className="text-gray-700 dark:text-slate-300">
                <span className="text-gray-400 dark:text-slate-500">
                  Valor comercial adicional:{' '}
                </span>
                <span className="font-medium text-gray-800 dark:text-slate-200">
                  $0,00
                </span>
              </p>
              <p className="col-span-2 text-xs text-gray-500 dark:text-slate-400">
                La reposición se gestionará como parte del pedido original,
                sin generar una nueva venta.
              </p>
            </div>
          </section>

          <section>
            <label
              htmlFor="incident-replacement-observations"
              className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400"
            >
              Observaciones
            </label>
            <textarea
              id="incident-replacement-observations"
              value={observations}
              onChange={(event) => setObservations(event.target.value)}
              rows={3}
              className="mt-1.5 w-full resize-none rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            />
          </section>

          <IncidentInfoNote>
            Al confirmar se generará una solicitud de reposición vinculada al
            pedido y a la incidencia. La unidad deberá reservarse y
            prepararse mediante el módulo de Bodega antes de programar su
            despacho. La incidencia permanecerá abierta hasta verificar la
            ejecución de las acciones de resolución.
          </IncidentInfoNote>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-gray-100 px-5 py-3 dark:border-slate-800">
          <Button
            variant="outline"
            size="sm"
            onClick={onBack}
            className="h-8 text-sm"
          >
            Anterior
          </Button>
          <Button
            size="sm"
            disabled={!canConfirm}
            onClick={handleConfirm}
            className="h-8 bg-blue-600 text-sm text-gray-50 hover:bg-blue-700 disabled:opacity-50 dark:text-slate-100"
          >
            Generar reposición
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
