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
import { cn } from '@/lib/utils';
import type { Incident, IncidentAction } from '../../types/incidents.types';
import {
  buildContinueInstructions,
  computeIncidentTotals,
  getDeliverableQuantity,
  isDeliveryFailureMotive,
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

function InfoField({ label, value }: { label: string; value: string }) {
  return (
    <p className="text-xs text-gray-700 dark:text-slate-300">
      <span className="text-gray-400 dark:text-slate-500">{label}: </span>
      <span className="font-medium text-gray-800 dark:text-slate-200">
        {value}
      </span>
    </p>
  );
}

export function IncidentContinueDeliverySheet({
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
  const [instructions, setInstructions] = useState('');

  useEffect(() => {
    if (!open) {
      return;
    }
    const initialQuantities = new Map(
      (initialAction?.quantities ?? []).map((item) => [
        item.productId,
        item.quantity,
      ])
    );
    let total = 0;
    const nextQuantities: Record<string, number> = {};
    for (const product of incident.products) {
      const max = getDeliverableQuantity(incident, product);
      const saved = initialQuantities.get(product.id);
      const value = Math.max(0, Math.min(max, saved ?? max));
      nextQuantities[product.id] = value;
      total += value;
    }
    setQuantities(nextQuantities);
    setInstructions(
      initialAction?.instructions ??
        buildContinueInstructions(incident, total)
    );
  }, [incident, initialAction, open]);

  const authorizedTotal = incident.products.reduce((sum, product) => {
    const max = getDeliverableQuantity(incident, product);
    const value = Math.max(
      0,
      Math.min(max, quantities[product.id] ?? 0)
    );
    return sum + value;
  }, 0);
  const notAuthorized = Math.max(
    0,
    totals.unaffected + totals.affected - authorizedTotal
  );
  const custodyTotal = Math.max(1, totals.unaffected + totals.affected);
  const authorizedPercent = Math.min(
    100,
    (authorizedTotal / custodyTotal) * 100
  );
  const notAuthorizedPercent = Math.max(0, 100 - authorizedPercent);
  const canContinue = authorizedTotal > 0;
  const hasDamage = totals.damaged > 0;

  const selectAll = () => {
    setQuantities(
      Object.fromEntries(
        incident.products.map((product) => [
          product.id,
          getDeliverableQuantity(incident, product),
        ])
      )
    );
  };

  const handleConfirm = () => {
    const payloadQuantities = incident.products
      .map((product) => ({
        productId: product.id,
        quantity: Math.max(
          0,
          Math.min(
            getDeliverableQuantity(incident, product),
            quantities[product.id] ?? 0
          )
        ),
      }))
      .filter((item) => item.quantity > 0);
    onConfirm({
      id:
        initialAction?.id ??
        `${incident.code}-action-continue-${Date.now()}`,
      type: 'CONTINUE_DELIVERY',
      status: 'PENDING',
      quantities: payloadQuantities,
      observations: initialAction?.observations ?? '',
      instructions:
        instructions.trim() ||
        buildContinueInstructions(incident, authorizedTotal),
      evidenceRegistered: false,
      signatureRegistered: false,
    });
  };

  const routeLabel = incident.route
    ? `${incident.route.name} — ${incident.route.code}`
    : 'Sin ruta asignada';

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl"
      >
        <SheetHeader className="border-b border-gray-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2 pr-6">
            <SheetTitle className="text-lg">
              Continuar entrega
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
            <IncidentSectionLabel>
              Mercadería autorizada para entrega
            </IncidentSectionLabel>
            <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
              Seleccione los productos y cantidades que pueden continuar con
              el proceso de entrega.
            </p>
            <button
              type="button"
              onClick={selectAll}
              className="mt-1.5 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              {deliveryFailure
                ? 'Seleccionar todas las unidades pendientes'
                : 'Seleccionar todas las unidades sin afectación'}
            </button>

            <div className="mt-2 divide-y divide-gray-100 rounded-lg border border-gray-200 dark:divide-slate-800 dark:border-slate-700">
              {incident.products.map((product) => {
                const deliverable = getDeliverableQuantity(incident, product);
                return (
                  <div
                    key={product.id}
                    className="flex items-start gap-2.5 p-3.5"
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
                      {deliveryFailure ? (
                        <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                          Pendientes de entrega: {unitLabel(deliverable)}
                        </p>
                      ) : (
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
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs text-gray-500 dark:text-slate-400">
                        Cantidad a autorizar
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <IncidentQuantityInput
                          value={quantities[product.id] ?? 0}
                          max={deliverable}
                          onChange={(value) =>
                            setQuantities((current) => ({
                              ...current,
                              [product.id]: value,
                            }))
                          }
                          ariaLabel={`Cantidad a autorizar de ${product.name}`}
                        />
                        <span className="text-xs text-gray-400 dark:text-slate-500">
                          Máx: {deliverable}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section>
            <IncidentSectionLabel>Resumen de autorización</IncidentSectionLabel>
            <div className="mt-2 grid grid-cols-4 gap-2">
              <IncidentMiniStat
                label="Bajo custodia"
                value={unitLabel(totals.custodyUnderTransporter)}
              />
              <IncidentMiniStat
                label="Autorizadas para entrega"
                value={unitLabel(authorizedTotal)}
                tone="success"
              />
              <IncidentMiniStat
                label="No autorizadas"
                value={unitLabel(notAuthorized)}
                tone={notAuthorized > 0 ? 'warning' : 'default'}
              />
              <IncidentMiniStat
                label="Entregadas"
                value={unitLabel(totals.deliveredToClient)}
              />
            </div>
            <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
              <span
                className="h-full bg-emerald-500"
                style={{ width: `${authorizedPercent}%` }}
              />
              <span
                className="h-full bg-amber-400"
                style={{ width: `${notAuthorizedPercent}%` }}
              />
            </div>
          </section>

          {notAuthorized > 0 && (
            <IncidentInfoNote
              tone="warning"
              icon={<AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />}
            >
              {notAuthorized === 1
                ? `La unidad ${
                    hasDamage ? 'dañada' : 'afectada'
                  } no está autorizada para entrega. Deberá permanecer bajo custodia hasta ejecutar la acción de resolución correspondiente.`
                : `Las ${notAuthorized} unidades ${
                    hasDamage ? 'dañadas' : 'afectadas'
                  } no están autorizadas para entrega. Deberán permanecer bajo custodia hasta ejecutar la acción de resolución correspondiente.`}
            </IncidentInfoNote>
          )}

          <section>
            <IncidentSectionLabel>Información del despacho</IncidentSectionLabel>
            <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-gray-200 p-3 dark:border-slate-700">
              <InfoField label="Despacho" value={incident.dispatchCode} />
              <InfoField
                label="Responsable"
                value={incident.team.driverName}
              />
              <InfoField
                label="Vehículo"
                value={incident.team.vehicleName}
              />
              <InfoField label="Ruta" value={routeLabel} />
              <InfoField
                label="Destino"
                value={`${incident.client.zone}, ${incident.client.city}`}
              />
              <InfoField
                label="Estado operativo"
                value="Pendiente de autorización para continuar"
              />
            </div>
          </section>

          <section>
            <label
              htmlFor="incident-continue-instructions"
              className={cn(
                'text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400'
              )}
            >
              Instrucciones para el transportista
            </label>
            <textarea
              id="incident-continue-instructions"
              value={instructions}
              onChange={(event) => setInstructions(event.target.value)}
              rows={3}
              className="mt-1.5 w-full resize-none rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            />
          </section>

          <IncidentInfoNote>
            Al autorizar esta operación, el equipo de entrega podrá continuar
            con el despacho de las unidades seleccionadas. La entrega deberá
            confirmarse mediante el flujo existente L-05, incluyendo las
            evidencias fotográficas y la firma del receptor. La incidencia
            permanecerá abierta hasta completar las acciones de resolución
            pendientes.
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
            disabled={!canContinue}
            onClick={handleConfirm}
            className="h-8 bg-blue-600 text-sm text-gray-50 hover:bg-blue-700 disabled:opacity-50 dark:text-slate-100"
          >
            Autorizar continuación
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
