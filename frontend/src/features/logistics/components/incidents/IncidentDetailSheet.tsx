'use client';

import { useEffect, useState, type ReactNode } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  History,
  Info,
  MapPin,
  MessageCircle,
  Package,
  Phone,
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
import type { Incident } from '../../types/incidents.types';
import {
  computeIncidentTotals,
  INCIDENT_STATUS_META,
  unitLabel,
} from '../../utils/incidents';
import { formatLongDate } from '../../utils/logistics-format';
import { IncidentStatusBadge } from './IncidentStatusBadge';

interface Props {
  incident: Incident | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onManage: (incident: Incident) => void;
}

const ACTIVITY_DOT: Record<string, string> = {
  neutral: 'bg-gray-400',
  info: 'bg-blue-500',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
};

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
      {children}
    </p>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <p className="text-xs text-gray-700 dark:text-slate-300">
      <span className="text-gray-400 dark:text-slate-500">{label}: </span>
      <span className="font-medium text-gray-800 dark:text-slate-200">
        {value}
      </span>
    </p>
  );
}

export function IncidentDetailSheet({
  incident,
  open,
  onOpenChange,
  onManage,
}: Props) {
  const [showActivity, setShowActivity] = useState(false);

  useEffect(() => {
    setShowActivity(false);
  }, [incident?.id]);

  if (!incident) {
    return null;
  }

  const totals = computeIncidentTotals(incident);
  const totalUnits = totals.original;
  const deliveredUnits = totals.deliveredToClient;
  const custodyUnits = totals.custodyUnderTransporter;
  const affectedUnits = totals.affected;
  const statusMeta = INCIDENT_STATUS_META[incident.status];

  const custodyMessage =
    custodyUnits > 0
      ? deliveredUnits === 0
        ? `Las ${unitLabel(custodyUnits)} permanecen bajo custodia del equipo de entrega. No se ha registrado ninguna entrega al cliente.`
        : `${unitLabel(custodyUnits)} permanecen bajo custodia del equipo de entrega. Se han entregado ${unitLabel(deliveredUnits)} al cliente.`
      : 'No hay mercadería bajo custodia del equipo de entrega.';

  const resolutionNote =
    incident.status === 'PENDING'
      ? 'La incidencia requiere revisión por parte del responsable de Logística.'
      : incident.status === 'IN_PROGRESS'
        ? 'La incidencia está en gestión. Complete la configuración de las acciones de resolución.'
        : incident.status === 'TO_EXECUTE'
          ? 'Las acciones de resolución están planificadas y pendientes de ejecución.'
          : `Incidencia resuelta el ${
              incident.resolution.resolvedAt ?? '—'
            } a las ${incident.resolution.resolvedTime ?? '—'} por ${
              incident.resolution.resolvedBy ?? '—'
            }.`;

  const footerLabel =
    incident.status === 'PENDING' || incident.status === 'IN_PROGRESS'
      ? 'Resolver incidencia'
      : incident.status === 'TO_EXECUTE'
        ? 'Ver seguimiento'
        : 'Ver resolución';

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl"
      >
        <SheetHeader className="border-b border-gray-100 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2 pr-6">
            <SheetTitle className="text-lg">{incident.code}</SheetTitle>
            <IncidentStatusBadge status={incident.status} />
          </div>
          <SheetDescription className="text-xs">
            {incident.dispatchCode} · {incident.orderCode} ·{' '}
            {incident.preparationCode}
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
          <section className="border-b border-gray-100 py-4 dark:border-slate-800">
            <SectionLabel>Información de la incidencia</SectionLabel>
            <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
              <p className="text-gray-600 dark:text-slate-300">
                <span className="text-gray-400 dark:text-slate-500">
                  Motivo:{' '}
                </span>
                <span className="font-medium text-gray-800 dark:text-slate-200">
                  {incident.motive}
                </span>
              </p>
              <p className="text-gray-600 dark:text-slate-300">
                <span className="text-gray-400 dark:text-slate-500">
                  Fecha:{' '}
                </span>
                {formatLongDate(incident.date)}
              </p>
              <p className="text-gray-600 dark:text-slate-300">
                <span className="text-gray-400 dark:text-slate-500">
                  Reportado por:{' '}
                </span>
                {incident.reportedBy}
              </p>
              <p className="text-gray-600 dark:text-slate-300">
                <span className="text-gray-400 dark:text-slate-500">
                  Hora:{' '}
                </span>
                {incident.time}
              </p>
              <p className="col-span-2 text-gray-600 dark:text-slate-300">
                <span className="text-gray-400 dark:text-slate-500">
                  Origen del registro:{' '}
                </span>
                {incident.origin}
              </p>
            </div>
            <div className="mt-3 rounded-md border border-gray-200 bg-gray-50/70 px-3 py-2 text-xs italic text-gray-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
              “{incident.description}”
            </div>
          </section>

          <section className="border-b border-gray-100 py-4 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <SectionLabel>Información del cliente</SectionLabel>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    toast('Llamar al cliente', {
                      description: `${incident.client.name} · ${incident.client.phone}`,
                    })
                  }
                  aria-label="Llamar al cliente"
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-gray-200 text-gray-500 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <Phone className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    toast('WhatsApp', {
                      description: `Abrir conversación con ${incident.client.name}`,
                    })
                  }
                  aria-label="Abrir WhatsApp"
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-emerald-200 bg-emerald-50/60 text-emerald-600 hover:bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                >
                  <MessageCircle className="h-3 w-3" />
                </button>
              </div>
            </div>
            <p className="mt-2 text-sm font-semibold text-gray-900 dark:text-slate-100">
              {incident.client.name}
            </p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
              Teléfono: {incident.client.phone}
            </p>
            <p className="mt-2 flex items-start gap-1.5 text-xs text-gray-600 dark:text-slate-300">
              <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-gray-400" />
              <span>
                {incident.client.zone}, {incident.client.city} —{' '}
                {incident.client.addressLine}
              </span>
            </p>
            <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
              Referencia: {incident.client.addressReference}
            </p>
          </section>

          <section className="border-b border-gray-100 py-4 dark:border-slate-800">
            <SectionLabel>Estado de la mercadería</SectionLabel>
            <div className="mt-2 grid grid-cols-4 gap-2">
              <div className="rounded-md border border-gray-200 px-2.5 py-2 dark:border-slate-700">
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Total del despacho
                </p>
                <p className="mt-1 text-sm font-semibold text-gray-900 dark:text-slate-100">
                  {unitLabel(totalUnits)}
                </p>
              </div>
              <div className="rounded-md border border-gray-200 px-2.5 py-2 dark:border-slate-700">
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Entregadas
                </p>
                <p className="mt-1 text-sm font-semibold text-gray-900 dark:text-slate-100">
                  {unitLabel(deliveredUnits)}
                </p>
              </div>
              <div className="rounded-md border border-gray-200 px-2.5 py-2 dark:border-slate-700">
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Bajo custodia
                </p>
                <p className="mt-1 text-sm font-semibold text-gray-900 dark:text-slate-100">
                  {unitLabel(custodyUnits)}
                </p>
              </div>
              <div
                className={cn(
                  'rounded-md border px-2.5 py-2',
                  affectedUnits > 0
                    ? 'border-red-200 bg-red-50/60 dark:border-red-500/30 dark:bg-red-500/10'
                    : 'border-gray-200 dark:border-slate-700'
                )}
              >
                <p
                  className={cn(
                    'text-xs',
                    affectedUnits > 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-gray-500 dark:text-slate-400'
                  )}
                >
                  Afectadas
                </p>
                <p
                  className={cn(
                    'mt-1 text-sm font-semibold',
                    affectedUnits > 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-gray-900 dark:text-slate-100'
                  )}
                >
                  {unitLabel(affectedUnits)}
                </p>
              </div>
            </div>

            <div className="mt-3 space-y-2">
              {incident.products.map((product) => {
                const damaged =
                  product.affectedNote?.toLowerCase().includes('dañado') ||
                  incident.motive === 'Producto dañado';
                const affectedText =
                  product.affected > 0
                    ? ` · ${unitLabel(product.affected)} ${
                        damaged
                          ? product.affected === 1
                            ? 'dañada'
                            : 'dañadas'
                          : product.affected === 1
                            ? 'afectada'
                            : 'afectadas'
                      }`
                    : '';
                return (
                  <div
                    key={product.id}
                    className="flex items-start gap-3 rounded-lg border border-gray-200 p-2.5 dark:border-slate-700"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-gray-200 bg-gray-50 text-gray-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-600">
                      <Package className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                          {product.name}
                        </p>
                        <p className="shrink-0 text-xs text-gray-400 dark:text-slate-500">
                          SKU: {product.sku}
                        </p>
                      </div>
                      <p className="mt-1 text-xs text-gray-600 dark:text-slate-300">
                        {unitLabel(product.underCustody)} bajo custodia ·{' '}
                        {unitLabel(product.unaffected)} sin afectación
                        {affectedText && (
                          <>
                            {' '}
                            <span
                              className={cn(
                                'font-medium',
                                damaged
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              )}
                            >
                              {affectedText.replace(' · ', '· ')}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-3 flex items-start gap-2 rounded-md border border-gray-200 bg-gray-50/70 px-3 py-2 text-xs text-gray-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
              <Info className="mt-0.5 h-3 w-3 shrink-0 text-gray-400" />
              <span>{custodyMessage}</span>
            </div>
          </section>

          <section className="border-b border-gray-100 py-4 dark:border-slate-800">
            <SectionLabel>Evidencias de la incidencia</SectionLabel>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {incident.evidence.map((evidence) => (
                <div
                  key={evidence.id}
                  className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700"
                >
                  <div className="flex h-20 items-center justify-center bg-gray-50 text-gray-300 dark:bg-slate-800 dark:text-slate-600">
                    <Camera className="h-5 w-5" />
                  </div>
                  <div className="px-2 py-1.5">
                    <p className="text-xs font-medium text-gray-600 dark:text-slate-300">
                      {evidence.label}
                    </p>
                    <p className="text-xs text-gray-400 dark:text-slate-500">
                      Evidencia fotográfica · {evidence.time}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="border-b border-gray-100 py-4 dark:border-slate-800">
            <SectionLabel>Custodia actual</SectionLabel>
            <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2">
              <InfoRow
                label="Responsable"
                value={incident.custody.responsible}
              />
              <InfoRow label="Vehículo" value={incident.custody.vehicle} />
              <InfoRow label="Ruta" value={incident.custody.route} />
              <InfoRow
                label="Bodega de origen"
                value={incident.custody.originWarehouse}
              />
              <InfoRow
                label="Custodia actual"
                value={incident.custody.currentCustody}
              />
              <InfoRow
                label="Unidades bajo custodia"
                value={`${custodyUnits}`}
              />
            </div>
          </section>

          <section className="border-b border-gray-100 py-4 dark:border-slate-800">
            <SectionLabel>Estado de resolución</SectionLabel>
            <div className="mt-2 grid grid-cols-3 gap-3 text-xs">
              <div>
                <p className="text-gray-400 dark:text-slate-500">Estado</p>
                <p className={cn('mt-1 font-semibold', statusMeta.textClass)}>
                  {statusMeta.label}
                </p>
              </div>
              <div>
                <p className="text-gray-400 dark:text-slate-500">
                  Responsable de resolución
                </p>
                <p className="mt-1 font-medium text-gray-800 dark:text-slate-200">
                  {incident.resolution.responsible ?? 'Sin asignar'}
                </p>
              </div>
              <div>
                <p className="text-gray-400 dark:text-slate-500">
                  Acción definida
                </p>
                <p className="mt-1 font-medium text-gray-800 dark:text-slate-200">
                  {incident.resolution.definedAction ??
                    'Pendiente de determinar'}
                </p>
              </div>
            </div>
            <div className="mt-3 flex items-start gap-2 rounded-md border border-gray-200 bg-gray-50/70 px-3 py-2 text-xs text-gray-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
              <Info className="mt-0.5 h-3 w-3 shrink-0 text-gray-400" />
              <span>{resolutionNote}</span>
            </div>
          </section>

          <section className="border-b border-gray-100 py-4 dark:border-slate-800">
            <SectionLabel>Documentos relacionados</SectionLabel>
            <div className="mt-2 flex flex-wrap gap-2">
              {[
                `Ver despacho ${incident.dispatchCode}`,
                `Ver pedido ${incident.orderCode}`,
                `Ver orden de preparación ${incident.preparationCode}`,
                'Guía de remisión',
              ].map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() =>
                    toast(label, {
                      description: `${incident.code} · ${incident.client.name}`,
                    })
                  }
                  className="h-7 rounded-md border border-gray-200 bg-white px-2.5 text-xs font-medium text-blue-600 transition-colors hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-400 dark:hover:bg-slate-800"
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          <section className="py-3">
            <button
              type="button"
              onClick={() => setShowActivity((value) => !value)}
              className="flex w-full items-center justify-between gap-2 py-1 text-left"
            >
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-700 dark:text-slate-300">
                <History className="h-3.5 w-3.5 text-gray-400" />
                Historial de actividad
                <span className="text-xs font-normal text-gray-400 dark:text-slate-500">
                  — {incident.activity.length} eventos
                </span>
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
        </div>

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
            onClick={() => onManage(incident)}
            className="h-8 bg-blue-600 text-sm text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            {footerLabel}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
