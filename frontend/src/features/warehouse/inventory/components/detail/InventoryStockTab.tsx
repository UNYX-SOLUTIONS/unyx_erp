'use client';

import { Fragment, useEffect, useMemo, useState } from 'react';
import { ChevronRight, MapPin } from 'lucide-react';
import { useLocationStore } from '@/features/warehouse/locations/stores/location-store';
import {
  getActiveBlocks,
  getBlockedQuantity,
} from '@/features/warehouse/movements/utils/movements-local';
import type { Warehouse } from '@/features/warehouses/types/warehouse-types';
import { cn } from '@/lib/utils';
import type {
  InventoryMovement,
  InventoryProduct,
  InventoryVariant,
  WarehouseAllocation,
} from '../../types/inventory.types';
import { allocateReservedProportionally } from '../../utils/inventory-local';

interface Props {
  product: InventoryProduct;
  variant: InventoryVariant;
  warehouses: Warehouse[];
  allocations: WarehouseAllocation[];
  reservedQuantity: number;
  unavailable?: Record<string, Record<string, number>>;
  movements?: InventoryMovement[];
  onManageDistribution: () => void;
}

const numberFormatter = new Intl.NumberFormat('es-EC');

interface DistributionRow {
  warehouseId: string | null;
  label: string;
  physical: number;
  reserved: number;
  unavailable: number;
  available: number;
}

const EMPTY_UNAVAILABLE: Record<string, Record<string, number>> = {};
const EMPTY_MOVEMENTS: InventoryMovement[] = [];

function formatBlockDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat('es-EC', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
    .format(date)
    .replace('.', '');
}

export function InventoryStockTab({
  variant,
  warehouses,
  allocations,
  reservedQuantity,
  unavailable = EMPTY_UNAVAILABLE,
  movements = EMPTY_MOVEMENTS,
  onManageDistribution,
}: Props) {
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const locations = useLocationStore((state) => state.locations);
  const locationsLoaded = useLocationStore((state) => state.loaded);
  const locationsLoading = useLocationStore((state) => state.isLoading);
  const fetchLocations = useLocationStore((state) => state.fetchLocations);

  useEffect(() => {
    if (!locationsLoaded) {
      void fetchLocations().catch(() => undefined);
    }
  }, [fetchLocations, locationsLoaded]);

  const toggleWarehouse = (warehouseId: string) => {
    setExpandedIds((current) =>
      current.includes(warehouseId)
        ? current.filter((id) => id !== warehouseId)
        : [...current, warehouseId]
    );
  };

  const warehouseById = useMemo(
    () => new Map(warehouses.map((warehouse) => [warehouse.id, warehouse])),
    [warehouses]
  );
  const reservedShares = allocateReservedProportionally(reservedQuantity, allocations);
  const skuUpper = variant.sku.toUpperCase();

  const getWarehouseLocations = (warehouseId: string, physical: number) => {
    const warehouse = warehouseById.get(warehouseId);
    if (!warehouse) {
      return {
        matchedLocations: [] as Array<{
          id: string;
          code: string;
          name: string;
          meta: string;
          physical: number;
          reserved: number;
          unavailable: number;
          available: number;
        }>,
        unlocatedInWarehouse: Math.max(0, physical),
      };
    }
    const codeUpper = warehouse.code.toUpperCase();
    const cityLower = (warehouse.city ?? '').trim().toLowerCase();
    const matchedLocations = locations
      .filter(
        (location) =>
          location.warehouseCode.toUpperCase() === codeUpper ||
          (cityLower.length > 0 &&
            location.warehouseCity.trim().toLowerCase() === cityLower)
      )
      .map((location) => {
        const line = location.products.find(
          (candidate) => candidate.sku.toUpperCase() === skuUpper
        );
        if (!line || line.physical <= 0) {
          return null;
        }
        const metaParts = [
          location.zone,
          location.rack ? `Rack ${location.rack}` : '',
          location.level ? `Nivel ${location.level}` : '',
        ].filter(Boolean);
        return {
          id: location.id,
          code: location.code,
          name: location.name,
          meta: metaParts.join(' · '),
          physical: line.physical,
          reserved: line.reserved,
          unavailable: line.unavailable,
          available:
            typeof line.available === 'number'
              ? line.available
              : Math.max(0, line.physical - line.reserved - line.unavailable),
        };
      })
      .filter(
        (
          item
        ): item is {
          id: string;
          code: string;
          name: string;
          meta: string;
          physical: number;
          reserved: number;
          unavailable: number;
          available: number;
        } => Boolean(item)
      )
      .sort((a, b) => a.code.localeCompare(b.code));

    const locatedTotal = matchedLocations.reduce((sum, item) => sum + item.physical, 0);
    const unlocatedInWarehouse = Math.max(0, physical - locatedTotal);
    return { matchedLocations, unlocatedInWarehouse };
  };
  
  const unavailableItems = useMemo(
    () =>
      getActiveBlocks(movements, variant.sku).map((block) => {
        const wh = block.movement.warehouseId
          ? warehouseById.get(block.movement.warehouseId)
          : null;
        return {
          id: block.movement.id,
          reason:
            block.movement.reason ||
            block.movement.notes ||
            'Bloqueo de unidades',
          warehouse: wh ? `${wh.code} — ${wh.name}` : block.movement.warehouseId ?? '—',
          quantity: block.remaining,
          date: formatBlockDate(block.movement.createdAt),
        };
      }),
    [movements, variant.sku, warehouseById]
  );

  const getWarehouseUnavailable = (warehouseId: string) => {
    const dbUnavail =
      unavailable[variant.id]?.[warehouseId] ??
      unavailable[variant.sku]?.[warehouseId] ??
      0;
    const movUnavail = getBlockedQuantity(movements, variant.sku, warehouseId);
    return Math.max(dbUnavail, movUnavail);
  };

  const totalDbUnavailable = Object.values(
    unavailable[variant.id] ?? unavailable[variant.sku] ?? {}
  ).reduce((sum, qty) => sum + Math.max(0, qty), 0);
  const totalUnavailableAll = Math.max(
    totalDbUnavailable,
    getBlockedQuantity(movements, variant.sku)
  );

  const rows: DistributionRow[] =
    allocations.length > 0
      ? allocations.map((allocation, index) => {
          const reserved = reservedShares[index] ?? 0;
          const rowUnavailable = getWarehouseUnavailable(allocation.warehouseId);
          return {
            warehouseId: allocation.warehouseId,
            label: warehouseById.get(allocation.warehouseId)?.name ?? allocation.warehouseId,
            physical: allocation.quantity,
            reserved,
            unavailable: rowUnavailable,
            available: Math.max(0, allocation.quantity - reserved - rowUnavailable),
          };
        })
      : [
          {
            warehouseId: null,
            label: 'Sin asignar',
            physical: variant.physicalStock,
            reserved: reservedQuantity,
            unavailable: totalUnavailableAll,
            available: Math.max(
              0,
              variant.physicalStock - reservedQuantity - totalUnavailableAll
            ),
          },
        ];

  const totals = rows.reduce(
    (sum, row) => ({
      physical: sum.physical + row.physical,
      reserved: sum.reserved + row.reserved,
      unavailable: sum.unavailable + row.unavailable,
      available: sum.available + row.available,
    }),
    { physical: 0, reserved: 0, unavailable: 0, available: 0 }
  );

  const totalUnavailable = unavailableItems.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="space-y-6">
      {/* --- TABLA 1: DISTRIBUCIÓN POR BODEGA --- */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Distribución por bodega
          </h3>
          {/* Botón de Gestionar ubicaciones (puedes mantenerlo, la imagen no lo muestra pero es útil) */}
          <button
            onClick={onManageDistribution}
            className="text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
          >
            Gestionar bodegas
          </button>
        </div>

        <table className="w-full text-sm text-left">
          <thead className="bg-white text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-900 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Bodega</th>
              <th className="px-4 py-3 font-medium text-right">Físico</th>
              <th className="px-4 py-3 font-medium text-right">Reservado</th>
              <th className="px-4 py-3 font-medium text-right">No disponible</th>
              <th className="px-4 py-3 font-medium text-right">Disponible</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((row) => {
              const isExpandable = row.warehouseId !== null;
              const isExpanded =
                row.warehouseId !== null && expandedIds.includes(row.warehouseId);
              const details =
                row.warehouseId !== null
                  ? getWarehouseLocations(row.warehouseId, row.physical)
                  : null;

              return (
                <Fragment key={row.warehouseId ?? 'unassigned'}>
                  <tr
                    onClick={
                      isExpandable && row.warehouseId
                        ? () => toggleWarehouse(row.warehouseId!)
                        : undefined
                    }
                    aria-expanded={isExpandable ? isExpanded : undefined}
                    className={cn(
                      'transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50',
                      isExpandable && 'cursor-pointer'
                    )}
                  >
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      <div className="flex items-center gap-2">
                        {isExpandable ? (
                          <ChevronRight
                            className={cn(
                              'h-4 w-4 shrink-0 text-slate-400 transition-transform',
                              isExpanded && 'rotate-90 text-blue-600 dark:text-blue-400'
                            )}
                          />
                        ) : (
                          <span className="h-4 w-4 shrink-0" />
                        )}
                        <span>{row.label}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-300">
                      {numberFormatter.format(row.physical)}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-300">
                      {numberFormatter.format(row.reserved)}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-300">
                      {numberFormatter.format(row.unavailable)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-blue-600 dark:text-blue-400">
                      {numberFormatter.format(row.available)}
                    </td>
                  </tr>
                  {isExpanded && details && (
                    <tr className="bg-slate-50/80 dark:bg-slate-900/70">
                      <td colSpan={5} className="px-4 py-3">
                        {locationsLoading && !locationsLoaded ? (
                          <p className="py-1 text-center text-[11px] text-slate-500 dark:text-slate-400">
                            Cargando ubicaciones de la bodega...
                          </p>
                        ) : details.matchedLocations.length === 0 &&
                          details.unlocatedInWarehouse === 0 ? (
                          <div className="flex items-center justify-between gap-2 rounded-md border border-dashed border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                            <span>No hay unidades ubicadas en esta bodega.</span>
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                onManageDistribution();
                              }}
                              className="font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
                            >
                              Gestionar
                            </button>
                          </div>
                        ) : (
                          <div className="overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                            <table className="w-full text-[11px]">
                              <thead className="bg-slate-50 text-[9px] uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                                <tr>
                                  <th className="px-3 py-1.5 text-left font-medium">
                                    Ubicación
                                  </th>
                                  <th className="px-3 py-1.5 text-right font-medium">
                                    Físico
                                  </th>
                                  <th className="px-3 py-1.5 text-right font-medium">
                                    Reservado
                                  </th>
                                  <th className="px-3 py-1.5 text-right font-medium">
                                    No disponible
                                  </th>
                                  <th className="px-3 py-1.5 text-right font-medium">
                                    Disponible
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {details.matchedLocations.map((loc) => (
                                  <tr key={loc.id}>
                                    <td className="px-3 py-2">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                                          {loc.code}
                                        </span>
                                        <span className="font-medium text-slate-700 dark:text-slate-200">
                                          {loc.name}
                                        </span>
                                      </div>
                                      {loc.meta && (
                                        <p className="mt-0.5 text-[10px] text-slate-400 dark:text-slate-500">
                                          {loc.meta}
                                        </p>
                                      )}
                                    </td>
                                    <td className="px-3 py-2 text-right font-medium text-slate-700 dark:text-slate-200">
                                      {numberFormatter.format(loc.physical)}
                                    </td>
                                    <td className="px-3 py-2 text-right text-slate-500 dark:text-slate-400">
                                      {numberFormatter.format(loc.reserved)}
                                    </td>
                                    <td className="px-3 py-2 text-right text-slate-400 dark:text-slate-500">
                                      {numberFormatter.format(loc.unavailable)}
                                    </td>
                                    <td className="px-3 py-2 text-right font-semibold text-blue-600 dark:text-blue-400">
                                      {numberFormatter.format(loc.available)}
                                    </td>
                                  </tr>
                                ))}
                                {details.unlocatedInWarehouse > 0 && (
                                  <tr className="bg-amber-50/70 dark:bg-amber-500/10">
                                    <td className="px-3 py-2">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5">
                                          <MapPin className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                                          <span className="font-medium text-amber-800 dark:text-amber-300">
                                            Sin ubicación
                                          </span>
                                          <span className="text-[10px] text-amber-700/80 dark:text-amber-400/80">
                                            Pendientes de ubicar
                                          </span>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={(event) => {
                                            event.stopPropagation();
                                            onManageDistribution();
                                          }}
                                          className="text-[10px] font-medium text-amber-800 hover:underline dark:text-amber-300"
                                        >
                                          Gestionar
                                        </button>
                                      </div>
                                    </td>
                                    <td className="px-3 py-2 text-right font-semibold text-amber-700 dark:text-amber-300">
                                      {numberFormatter.format(details.unlocatedInWarehouse)}
                                    </td>
                                    <td className="px-3 py-2 text-right text-amber-700/70 dark:text-amber-400/70">
                                      0
                                    </td>
                                    <td className="px-3 py-2 text-right text-amber-700/70 dark:text-amber-400/70">
                                      0
                                    </td>
                                    <td className="px-3 py-2 text-right font-semibold text-amber-700 dark:text-amber-300">
                                      {numberFormatter.format(details.unlocatedInWarehouse)}
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-slate-200 bg-slate-50 font-semibold dark:border-slate-800 dark:bg-slate-800/50">
              <td className="px-4 py-3 text-slate-900 dark:text-slate-100">Total</td>
              <td className="px-4 py-3 text-right text-slate-900 dark:text-slate-100">
                {numberFormatter.format(totals.physical)}
              </td>
              <td className="px-4 py-3 text-right text-slate-900 dark:text-slate-100">
                {numberFormatter.format(totals.reserved)}
              </td>
              <td className="px-4 py-3 text-right text-slate-900 dark:text-slate-100">
                {numberFormatter.format(totals.unavailable)}
              </td>
              <td className="px-4 py-3 text-right text-slate-900 dark:text-slate-100">
                {numberFormatter.format(totals.available)}
              </td>
            </tr>
          </tfoot>
        </table>
      </section>

      {/* --- TABLA 2: UNIDADES NO DISPONIBLES --- */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Unidades no disponibles
          </h3>
        </div>

        <table className="w-full text-sm text-left">
          <thead className="bg-white text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-900 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Motivo</th>
              <th className="px-4 py-3 font-medium">Bodega</th>
              <th className="px-4 py-3 font-medium text-right">Cantidad</th>
              <th className="px-4 py-3 font-medium">Fecha</th>
              <th className="px-4 py-3 font-medium text-center">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {unavailableItems.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-6 text-center text-xs text-slate-400 dark:text-slate-500"
                >
                  No hay unidades no disponibles registradas.
                </td>
              </tr>
            ) : (
              unavailableItems.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{item.reason}</td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{item.warehouse}</td>
                  <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-300">
                    {numberFormatter.format(item.quantity)}
                  </td>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{item.date}</td>
                  <td className="px-4 py-3 text-center text-xs text-slate-400">—</td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="border-t border-slate-200 bg-slate-50 font-semibold dark:border-slate-800 dark:bg-slate-800/50">
              <td className="px-4 py-3 text-slate-900 dark:text-slate-100">Total</td>
              <td className="px-4 py-3"></td>
              <td className="px-4 py-3 text-right text-slate-900 dark:text-slate-100">
                {numberFormatter.format(totalUnavailable)}
              </td>
              <td className="px-4 py-3"></td>
              <td className="px-4 py-3"></td>
            </tr>
          </tfoot>
        </table>
      </section>
    </div>
  );
}