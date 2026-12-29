'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import type { Incident, IncidentAction } from '../../types/incidents.types';
import {
  buildReturnObservations,
  buildReturnReason,
  computeIncidentTotals,
  INCIDENT_RETURN_REASONS,
  INCIDENT_WAREHOUSES,
  isDamagedProduct,
  isDeliveryFailureMotive,
  nextOrderCode,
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

export function IncidentReturnSheet({
  incident,
  initialAction,
  open,
  onOpenChange,
  onBack,
  onConfirm,
}: Props) {
  const totals = useMemo(() => computeIncidentTotals(incident), [incident]);
  const deliveryFailure = isDeliveryFailureMotive(incident.motive);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [destinationWarehouse, setDestinationWarehouse] = useState(
    incident.warehouse.code
  );
  const [expectedDate, setExpectedDate] = useState(incident.date);
  const [timeFrom, setTimeFrom] = useState('16:00');
  const [timeTo, setTimeTo] = useState('17:00');
  const [reason, setReason] = useState(INCIDENT_RETURN_REASONS[0]);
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
      const saved = savedQuantities.get(product.id);
      nextQuantities[product.id] = Math.max(
        0,
        Math.min(product.underCustody, saved ?? product.affected)
      );
    }
    setQuantities(nextQuantities);
    setDestinationWarehouse(
      initialAction?.destinationWarehouseCode ?? incident.warehouse.code
    );
    setExpectedDate(initialAction?.expectedDate ?? incident.date);
    setTimeFrom(initialAction?.expectedTimeFrom ?? '16:00');
    setTimeTo(initialAction?.expectedTimeTo ?? '17:00');
    setReason(initialAction?.reason ?? buildReturnReason(incident.motive));
    setObservations(
      initialAction?.observations ?? buildReturnObservations(incident)
    );
  }, [incident, initialAction, open]);

  const custodyTotal = totals.underCustodyInitial;
  const returnTotal = incident.products.reduce((sum, product) => {
    const value = Math.max(
      0,
      Math.min(product.underCustody, quantities[product.id] ?? 0)
    );
    return sum + value;
  }, 0);
  const outsideTotal = Math.max(0, custodyTotal - returnTotal);
  const damagedReturnQty = incident.products.reduce((sum, product) => {
    const requested = quantities[product.id] ?? 0;
    return isDamagedProduct(incident, product)
      ? sum + Math.min(product.affected, requested)
      : sum;
  }, 0);
  const invalidTimeRange = Boolean(
    timeFrom && timeTo && timeTo <= timeFrom
  );
  const canConfirm =
    returnTotal > 0 &&
    Boolean(destinationWarehouse && expectedDate && timeFrom && timeTo) &&
    !invalidTimeRange &&
    Boolean(reason);

  const handleConfirm = () => {
    if (!canConfirm) {
      return;
    }
    const payloadQuantities = incident.products
      .map((product) => ({
        productId: product.id,
        quantity: Math.max(
          0,
          Math.min(product.underCustody, quantities[product.id] ?? 0)
        ),
      }))
      .filter((item) => item.quantity > 0);
    onConfirm({
      id:
        initialAction?.id ??
        `${incident.code}-action-return-${Date.now()}`,
      type: 'RETURN_TO_WAREHOUSE',
      status: 'PENDING',
      quantities: payloadQuantities,
      observations: observations.trim(),
      orderCode: initialAction?.orderCode ?? nextOrderCode(incident, 'OR'),
      destinationWarehouseCode: destinationWarehouse,
      expectedDate,
      expectedTimeFrom: timeFrom,
      expectedTimeTo: timeTo,
      transportResponsible: `${incident.custody.responsible} — ${incident.custody.vehicle}`,
      reason,
      receivedAt: null,
      receivedCondition: null,
      inventoryStatus: null,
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
              Retornar a bodega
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
              {
                label: 'Custodia actual',
                value: `${incident.custody.responsible} — ${incident.custody.vehicle}`,
              },
            ]}
          />

          <section>
            <IncidentSectionLabel>Mercadería a retornar</IncidentSectionLabel>
            <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
              Seleccione los productos y cantidades que deberán retornar
              físicamente a bodega.
            </p>

            <div className="mt-2 divide-y divide-gray-100 rounded-lg border border-gray-200 dark:divide-slate-800 dark:border-slate-700">
              {incident.products.map((product) => (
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
                      SKU: {product.sku} · Bajo custodia:{' '}
                      {unitLabel(product.underCustody)}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                      Sin afectación: {unitLabel(product.unaffected)}
                      {product.affected > 0 && (
                        <>
                          {' · '}
                          <span className="font-medium text-red-600 dark:text-red-400">
                            Afectadas: {unitLabel(product.affected)}
                          </span>
                        </>
                      )}
                    </p>
                    {product.affected > 0 &&
                      product.affectedNote &&
                      (!deliveryFailure ||
                        isDamagedProduct(incident, product)) && (
                        <p className="mt-0.5 text-xs font-medium text-gray-600 dark:text-slate-300">
                          Condición reportada: {product.affectedNote}
                        </p>
                      )}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xs text-gray-500 dark:text-slate-400">
                      Cantidad a retornar
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                      <IncidentQuantityInput
                        value={quantities[product.id] ?? 0}
                        max={product.underCustody}
                        onChange={(value) =>
                          setQuantities((current) => ({
                            ...current,
                            [product.id]: value,
                          }))
                        }
                        ariaLabel={`Cantidad a retornar de ${product.name}`}
                      />
                      <span className="text-xs text-gray-400 dark:text-slate-500">
                        Máx: {product.underCustody}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-3 gap-2">
            <IncidentMiniStat
              label="Bajo custodia"
              value={unitLabel(custodyTotal)}
            />
            <IncidentMiniStat
              label="A retornar"
              value={unitLabel(returnTotal)}
              tone="blue"
            />
            <IncidentMiniStat
              label="Fuera de este retorno"
              value={unitLabel(outsideTotal)}
            />
          </div>

          <section>
            <IncidentSectionLabel>
              Información del retorno
            </IncidentSectionLabel>
            <div className="mt-2 space-y-3 rounded-lg border border-gray-200 p-3 dark:border-slate-700">
              <div>
                <label
                  htmlFor="incident-return-warehouse"
                  className="text-xs font-medium text-gray-600 dark:text-slate-300"
                >
                  Bodega de destino
                </label>
                <select
                  id="incident-return-warehouse"
                  value={destinationWarehouse}
                  onChange={(event) =>
                    setDestinationWarehouse(event.target.value)
                  }
                  className="mt-1 h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {INCIDENT_WAREHOUSES.map((warehouse) => (
                    <option key={warehouse.code} value={warehouse.code}>
                      {warehouse.city} — {warehouse.code}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="incident-return-date"
                    className="text-xs font-medium text-gray-600 dark:text-slate-300"
                  >
                    Fecha prevista de retorno
                  </label>
                  <input
                    id="incident-return-date"
                    type="date"
                    value={expectedDate}
                    onChange={(event) =>
                      setExpectedDate(event.target.value)
                    }
                    className="mt-1 h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  />
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-600 dark:text-slate-300">
                    Horario previsto
                  </p>
                  <div className="mt-1 flex items-center gap-1">
                    <input
                      type="time"
                      value={timeFrom}
                      onChange={(event) => setTimeFrom(event.target.value)}
                      aria-label="Hora prevista de inicio"
                      className="h-9 min-w-0 flex-1 rounded-md border border-gray-200 bg-white px-2 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    />
                    <span className="text-xs text-gray-400">–</span>
                    <input
                      type="time"
                      value={timeTo}
                      onChange={(event) => setTimeTo(event.target.value)}
                      aria-label="Hora prevista de fin"
                      className="h-9 min-w-0 flex-1 rounded-md border border-gray-200 bg-white px-2 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    />
                  </div>
                </div>
              </div>
              {invalidTimeRange && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  El horario de fin debe ser posterior al horario de inicio.
                </p>
              )}

              <div>
                <p className="text-xs text-gray-600 dark:text-slate-300">
                  <span className="text-gray-400 dark:text-slate-500">
                    Responsable del transporte:{' '}
                  </span>
                  <span className="font-medium text-gray-800 dark:text-slate-200">
                    {incident.custody.responsible} —{' '}
                    {incident.custody.vehicle}
                  </span>
                </p>
              </div>

              <div>
                <label
                  htmlFor="incident-return-reason"
                  className="text-xs font-medium text-gray-600 dark:text-slate-300"
                >
                  Motivo del retorno
                </label>
                <select
                  id="incident-return-reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  className="mt-1 h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {INCIDENT_RETURN_REASONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          <IncidentInfoNote
            tone="warning"
            icon={<AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />}
          >
            {damagedReturnQty > 0 ? (
              <>
                <span className="font-semibold">
                  Mercadería pendiente de evaluación —{' '}
                </span>
                {damagedReturnQty === 1
                  ? 'La unidad presenta daños reportados durante el transporte. El responsable de bodega deberá verificar su condición física al recibirla. La unidad no deberá incorporarse al inventario disponible para venta sin la validación correspondiente.'
                  : `Las ${damagedReturnQty} unidades presentan daños reportados durante el transporte. El responsable de bodega deberá verificar su condición física al recibirlas. Las unidades no deberán incorporarse al inventario disponible para venta sin la validación correspondiente.`}
              </>
            ) : (
              <>
                <span className="font-semibold">
                  Verificación en bodega —{' '}
                </span>
                El responsable de bodega deberá verificar la condición física
                de la mercadería retornada antes de reincorporarla al
                inventario disponible para venta.
              </>
            )}
          </IncidentInfoNote>

          <section>
            <label
              htmlFor="incident-return-observations"
              className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400"
            >
              Observaciones
            </label>
            <textarea
              id="incident-return-observations"
              value={observations}
              onChange={(event) => setObservations(event.target.value)}
              rows={3}
              className="mt-1.5 w-full resize-none rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            />
          </section>

          <IncidentInfoNote>
            Al confirmar se generará una orden de retorno vinculada al
            despacho y a la incidencia. La mercadería continuará bajo
            custodia del transportista hasta que el responsable de bodega
            confirme su recepción física.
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
            Generar orden de retorno
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
