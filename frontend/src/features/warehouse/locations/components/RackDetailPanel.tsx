'use client';

import { ArrowLeft, Box, Layers3, Pencil, QrCode } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { WarehouseLocationItem } from '../types/warehouse-location.types';
import type { RackGroup } from '../utils/location-view';
import {
  formatRackLabel,
  getRackLevelMeta,
  type RackMeta,
} from '../utils/rack-meta';
import {
  getLocationOccupancy,
  getLocationVisualPackages,
  getPackageKindDefaults,
  getRackOccupancy,
  OCCUPANCY_TONES,
} from '../utils/occupancy';

interface Props {
  rack: RackGroup;
  meta: RackMeta;
  onBack: () => void;
  onSelectLocation: (location: WarehouseLocationItem) => void;
  onEditRack: () => void;
  onShowQr: (location: WarehouseLocationItem) => void;
}

const numberFormatter = new Intl.NumberFormat('es-EC', {
  maximumFractionDigits: 2,
});

function formatVolume(value: number): string {
  return numberFormatter.format(Number(value.toFixed(2)));
}

export function RackDetailPanel({
  rack,
  meta,
  onBack,
  onSelectLocation,
  onEditRack,
  onShowQr,
}: Props) {
  const active = meta.status === 'ACTIVE';
  const metrics = getRackOccupancy(rack, meta);
  const firstLocation = rack.locations[0] ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="mb-2 inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a la vista isométrica
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
              Rack {formatRackLabel(meta.rack)}
            </h2>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium leading-none',
                active
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                  : 'border-gray-200 bg-gray-50 text-gray-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  active ? 'bg-emerald-500' : 'bg-gray-400'
                )}
              />
              {active ? 'Operativo' : 'Inactivo'}
            </span>
            <span className="text-sm text-gray-500 dark:text-slate-400">
              · Bodega {rack.warehouseCode} / {rack.zone}
            </span>
          </div>
          {meta.name.trim() && (
            <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
              {meta.name}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {firstLocation && (
            <Button
              variant="outline"
              onClick={() => onShowQr(firstLocation)}
              className="h-10 gap-2 text-sm"
            >
              <QrCode className="h-4 w-4" />
              Ver QR
            </Button>
          )}
          <Button
            onClick={onEditRack}
            className="h-10 gap-2 bg-blue-600 px-4 text-sm text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            <Pencil className="h-4 w-4" />
            Editar rack
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white px-4 py-3.5 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs text-gray-500 dark:text-slate-400">
            Capacidad útil
          </p>
          <p className="mt-1 text-2xl font-semibold text-gray-900 dark:text-slate-100">
            {formatVolume(metrics.capacity)}{' '}
            <span className="text-sm font-medium text-gray-400">m³</span>
          </p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white px-4 py-3.5 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs text-gray-500 dark:text-slate-400">
            Volumen ocupado
          </p>
          <p className="mt-1 text-2xl font-semibold text-gray-900 dark:text-slate-100">
            {formatVolume(metrics.usedVolume)}{' '}
            <span className="text-sm font-medium text-gray-400">m³</span>
          </p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white px-4 py-3.5 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs text-gray-500 dark:text-slate-400">
            Volumen disponible
          </p>
          <p className="mt-1 text-2xl font-semibold text-gray-900 dark:text-slate-100">
            {formatVolume(metrics.freeVolume)}{' '}
            <span className="text-sm font-medium text-gray-400">m³</span>
          </p>
        </div>
        <div
          className={cn(
            'rounded-xl border px-4 py-3.5',
            metrics.tone.borderClass,
            metrics.tone.bgClass
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-gray-500 dark:text-slate-400">
              Ocupación
            </p>
            <span
              className={cn(
                'rounded-full border px-2 py-0.5 text-[10px] font-medium',
                metrics.tone.chipClass
              )}
            >
              {metrics.tone.label}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <p
              className={cn(
                'text-2xl font-semibold',
                metrics.tone.textClass
              )}
            >
              {metrics.occupancyPct}%
            </p>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
              <span
                className={cn(
                  'block h-full rounded-full transition-all',
                  metrics.tone.barClass
                )}
                style={{
                  width: `${Math.max(metrics.occupancyPct, 2)}%`,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
            Vista frontal 2D interactiva
          </p>
          <p className="text-xs text-gray-500 dark:text-slate-400">
            {meta.width} m de ancho · {meta.depth} m de profundidad ·{' '}
            {rack.levelGroups.length} niveles · {rack.locations.length}{' '}
            ubicaciones
          </p>
        </div>

        <div className="mx-auto mt-4 max-w-4xl">
          <div className="rounded-t-lg bg-[#1e3a5f] px-2 py-1.5">
            <div className="flex items-center justify-between px-2 text-xs font-medium text-blue-100">
              <span>{formatRackLabel(meta.rack)}</span>
              <span>
                {rack.zone} · {meta.width} × {meta.depth} m
              </span>
            </div>
          </div>
          <div className="border-x-[10px] border-[#1e3a5f] bg-slate-50/70 px-2 py-2 dark:bg-slate-800/40">
            {rack.levelGroups.map((levelGroup) => {
              const slotCount = Math.max(1, levelGroup.slots.length);
              const levelConfig = getRackLevelMeta(
                meta,
                levelGroup.level === '—' ? '01' : levelGroup.level
              );
              return (
                <div key={levelGroup.level} className="mb-1 last:mb-0">
                  <div className="flex items-center justify-between px-1 py-1">
                    <span className="text-xs font-semibold uppercase text-gray-400 dark:text-slate-500">
                      N{levelGroup.level} · {levelConfig.height} m
                    </span>
                    <span className="text-xs text-gray-500 dark:text-slate-400">
                      {numberFormatter.format(
                        levelGroup.slots.reduce(
                          (sum, slot) => sum + slot.physicalUnits,
                          0
                        )
                      )}{' '}
                      unidades
                    </span>
                  </div>
                  <div
                    className="grid gap-1.5"
                    style={{
                      gridTemplateColumns: `repeat(${slotCount}, minmax(0, 1fr))`,
                    }}
                  >
                    {levelGroup.slots.map((location) => {
                      const slotMetrics = getLocationOccupancy(location, meta);
                      const inactive = location.status === 'INACTIVE';
                      const tone = slotMetrics.tone;
                      const visualPackages = getLocationVisualPackages(
                        location
                      ).slice(0, 4);
                      return (
                        <button
                          key={location.id}
                          type="button"
                          onClick={() => onSelectLocation(location)}
                          className={cn(
                            'group flex min-h-[104px] flex-col rounded-md border p-2.5 text-left transition-all hover:shadow-sm',
                            inactive
                              ? 'border-dashed border-gray-300 bg-gray-50/70 opacity-80 hover:border-gray-400 dark:border-slate-700 dark:bg-slate-800/40'
                              : 'border-gray-200 bg-white hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-500/50'
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex min-w-0 items-center gap-1.5">
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: tone.hex }}
                              />
                              <span className="truncate font-mono text-[11px] font-semibold text-gray-800 dark:text-slate-200">
                                {location.code}
                              </span>
                            </span>
                            <span
                              className={cn(
                                'shrink-0 text-xs font-semibold',
                                inactive
                                  ? 'text-gray-400'
                                  : tone.textClass
                              )}
                            >
                              {inactive
                                ? 'Inactiva'
                                : `${slotMetrics.occupancyPct}%`}
                            </span>
                          </div>
                          <div className="mt-2 flex flex-1 items-end gap-1.5">
                            {visualPackages.length === 0 ? (
                              <span className="text-xs text-gray-400 dark:text-slate-500">
                                Disponible
                              </span>
                            ) : (
                              visualPackages.map((pkg, pkgIndex) => {
                                const defaultColor =
                                  getPackageKindDefaults(pkg.kind).color;
                                return (
                                  <span
                                    key={pkg.id}
                                    className="flex items-center justify-center rounded-sm border border-black/10 shadow-sm"
                                    style={{
                                      width: `${Math.min(
                                        28,
                                        78 / visualPackages.length
                                      )}%`,
                                      height: `${
                                        22 +
                                        ((location.id.length + pkgIndex * 5) %
                                          4) *
                                          4
                                      }px`,
                                      backgroundColor:
                                        pkg.color ?? defaultColor,
                                    }}
                                  >
                                    {pkg.kind === 'STACK' && (
                                      <Layers3 className="h-3 w-3 text-black/35" />
                                    )}
                                    {pkg.kind === 'UNIT' && (
                                      <Box className="h-3 w-3 text-black/35" />
                                    )}
                                  </span>
                                );
                              })
                            )}
                          </div>
                          <div className="mt-2 space-y-0.5">
                            <p className="truncate text-[11px] text-gray-500 dark:text-slate-400">
                              {location.name ||
                                `Nivel ${levelGroup.level}`}
                            </p>
                            <p className="text-[11px] text-gray-400 dark:text-slate-500">
                              {numberFormatter.format(location.physicalUnits)} u.
                              {slotMetrics.boxesCount + slotMetrics.stacksCount >
                              0
                                ? ` · ${
                                    slotMetrics.boxesCount +
                                    slotMetrics.stacksCount
                                  } emp.`
                                : ''}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-slate-300/80 dark:bg-slate-600" />
                </div>
              );
            })}
          </div>
          <div className="h-2 rounded-b-lg bg-[#1e3a5f]" />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 border-t border-gray-100 pt-3 sm:grid-cols-4 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-slate-300">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
              <Box className="h-3.5 w-3.5" />
            </span>
            <span>
              <strong className="font-semibold">{metrics.boxesCount}</strong>{' '}
              cajas registradas
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-slate-300">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300">
              <Layers3 className="h-3.5 w-3.5" />
            </span>
            <span>
              <strong className="font-semibold">{metrics.stacksCount}</strong>{' '}
              grupos apilados
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-slate-300">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
              <Box className="h-3.5 w-3.5" />
            </span>
            <span>
              <strong className="font-semibold">{metrics.productsCount}</strong>{' '}
              productos individuales
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-slate-300">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
              <Box className="h-3.5 w-3.5" />
            </span>
            <span>
              <strong className="font-semibold">
                {numberFormatter.format(metrics.totalUnits)}
              </strong>{' '}
              unidades totales
            </span>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 text-[11px] text-gray-500 dark:border-slate-800 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {(
              ['empty', 'low', 'medium', 'high', 'full'] as const
            ).map((tier) => (
              <span key={tier} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: OCCUPANCY_TONES[tier].hex,
                  }}
                />
                {tier === 'empty'
                  ? 'Disponible'
                  : tier === 'low'
                    ? '< 70%'
                    : tier === 'medium'
                      ? '70% - < 90%'
                      : tier === 'high'
                        ? '90% - < 100%'
                        : 'Capacidad completa'}
              </span>
            ))}
          </div>
          <span className="inline-flex items-center gap-1.5 font-medium text-gray-600 dark:text-slate-300">
            <Box className="h-3.5 w-3.5" />
            Rack seleccionado: {formatRackLabel(meta.rack)}
          </span>
        </div>
      </div>
    </div>
  );
}
