'use client';

import {
  ArrowLeft,
  Box,
  Pencil,
  QrCode,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { WarehouseLocationItem } from '../types/warehouse-location.types';
import {
  getLocationFillState,
  type RackGroup,
} from '../utils/location-view';
import {
  formatRackLabel,
  getRackTotalCapacity,
  type RackMeta,
} from '../utils/rack-meta';

interface Props {
  rack: RackGroup;
  meta: RackMeta;
  onBack: () => void;
  onSelectLocation: (location: WarehouseLocationItem) => void;
  onEditRack: () => void;
  onShowQr: (location: WarehouseLocationItem) => void;
}

const STATE_DOT_CLASS = {
  STOCK: 'bg-emerald-500',
  EMPTY: 'bg-gray-300 dark:bg-slate-600',
  INACTIVE: 'bg-gray-400 dark:bg-slate-500',
} as const;

const STATE_SLOT_CLASS = {
  STOCK:
    'border-emerald-200 bg-emerald-50/50 hover:border-emerald-400 dark:border-emerald-500/30 dark:bg-emerald-500/10',
  EMPTY:
    'border-gray-200 bg-white hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-500/50',
  INACTIVE:
    'border-dashed border-gray-300 bg-gray-50/70 text-gray-400 hover:border-gray-400 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-500',
} as const;

const numberFormatter = new Intl.NumberFormat('es-EC');

function boxesForLocation(location: WarehouseLocationItem): number {
  if (location.physicalUnits <= 0) {
    return 0;
  }
  if (location.physicalUnits >= 20) {
    return 3;
  }
  if (location.physicalUnits >= 6) {
    return 2;
  }
  return 1;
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
  const capacity = getRackTotalCapacity(meta);
  const occupancy =
    rack.locations.length > 0
      ? Math.round((rack.stocked / rack.locations.length) * 100)
      : 0;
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
            {numberFormatter.format(Number(capacity.toFixed(2)))}{' '}
            <span className="text-sm font-medium text-gray-400">m³</span>
          </p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white px-4 py-3.5 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs text-gray-500 dark:text-slate-400">
            Niveles · Ubicaciones
          </p>
          <p className="mt-1 text-2xl font-semibold text-gray-900 dark:text-slate-100">
            {rack.levelGroups.length}{' '}
            <span className="text-sm font-medium text-gray-400">
              / {rack.locations.length}
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white px-4 py-3.5 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs text-gray-500 dark:text-slate-400">
            Unidades almacenadas
          </p>
          <p className="mt-1 text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
            {numberFormatter.format(rack.units)}
          </p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white px-4 py-3.5 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-xs text-gray-500 dark:text-slate-400">
            Ocupación
          </p>
          <div className="mt-1 flex items-center gap-2">
            <p className="text-2xl font-semibold text-blue-600 dark:text-blue-400">
              {occupancy}%
            </p>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
              <span
                className="block h-full rounded-full bg-blue-500"
                style={{ width: `${occupancy}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
            Vista frontal del rack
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
              const levelUnits = levelGroup.slots.reduce(
                (sum, slot) => sum + slot.physicalUnits,
                0
              );
              return (
                <div key={levelGroup.level} className="mb-1 last:mb-0">
                  <div className="flex items-center justify-between px-1 py-1">
                    <span className="text-xs font-semibold uppercase text-gray-400 dark:text-slate-500">
                      N{levelGroup.level}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-slate-400">
                      {numberFormatter.format(levelUnits)} unidades
                    </span>
                  </div>
                  <div
                    className="grid gap-1.5"
                    style={{
                      gridTemplateColumns: `repeat(${slotCount}, minmax(0, 1fr))`,
                    }}
                  >
                    {levelGroup.slots.map((location) => {
                      const state = getLocationFillState(location);
                      const boxCount = boxesForLocation(location);
                      return (
                        <button
                          key={location.id}
                          type="button"
                          onClick={() => onSelectLocation(location)}
                          className={cn(
                            'group flex min-h-[88px] flex-col rounded-md border-2 p-2.5 text-left transition-all hover:shadow-sm',
                            STATE_SLOT_CLASS[state]
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex min-w-0 items-center gap-1.5">
                              <span
                                className={cn(
                                  'h-2 w-2 shrink-0 rounded-full',
                                  STATE_DOT_CLASS[state]
                                )}
                              />
                              <span className="truncate font-mono text-xs font-semibold text-gray-800 dark:text-slate-200">
                                {location.code}
                              </span>
                            </span>
                            <span className="shrink-0 text-xs font-semibold text-gray-700 dark:text-slate-300">
                              {numberFormatter.format(location.physicalUnits)}{' '}
                              u.
                            </span>
                          </div>
                          <div className="mt-2 flex flex-1 items-end gap-1.5">
                            {boxCount === 0 ? (
                              <span className="text-xs text-gray-400 dark:text-slate-500">
                                Disponible
                              </span>
                            ) : (
                              Array.from({ length: boxCount }).map(
                                (_, boxIndex) => (
                                  <span
                                    key={boxIndex}
                                    className="block rounded-sm border border-amber-700/20 bg-[#d6a36a] shadow-inner"
                                    style={{
                                      width: `${Math.min(
                                        26,
                                        74 / boxCount
                                      )}%`,
                                      height: `${
                                        24 +
                                        ((location.id.length +
                                          boxIndex * 5) %
                                          4) *
                                          4
                                      }px`,
                                    }}
                                  />
                                )
                              )
                            )}
                          </div>
                          <p className="mt-2 truncate text-xs text-gray-500 dark:text-slate-400">
                            {location.name ||
                              `Nivel ${levelGroup.level}`}
                          </p>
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

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 text-xs text-gray-500 dark:border-slate-800 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Con existencias
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-gray-300 dark:bg-slate-600" />
              Vacía
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-gray-400 dark:bg-slate-500" />
              Inactiva
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5">
            <Box className="h-3.5 w-3.5" />
            Haz clic en un nivel para ver su mercadería
          </span>
        </div>
      </div>
    </div>
  );
}
