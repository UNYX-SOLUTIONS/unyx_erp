// frontend/src/features/warehouse/inventory/components/detail/InventoryLocationsTab.tsx

'use client';

import { Fragment, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ChevronRight,
  Download,
  Eye,
  History,
  MapPin,
  MoreHorizontal,
  QrCode,
  Shuffle,
  SlidersHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLocationStore } from '@/features/warehouse/locations/stores/location-store';
import { getBlockedQuantity } from '@/features/warehouse/movements/utils/movements-local';
import type { Warehouse } from '@/features/warehouses/types/warehouse-types';
import { cn } from '@/lib/utils';
import type {
  InventoryMovement,
  InventoryVariant,
  WarehouseAllocation,
} from '../../types/inventory.types';
import { allocateReservedProportionally } from '../../utils/inventory-local';

interface Props {
  variant: InventoryVariant;
  warehouses: Warehouse[];
  allocations: WarehouseAllocation[];
  reservedQuantity: number;
  unavailable?: Record<string, Record<string, number>>;
  movements?: InventoryMovement[];
  onManageLocations: (warehouseId?: string) => void;
  onViewHistory: () => void;
}

const numberFormatter = new Intl.NumberFormat('es-EC');
const EMPTY_UNAVAILABLE: Record<string, Record<string, number>> = {};
const EMPTY_MOVEMENTS: InventoryMovement[] = [];

export function InventoryLocationsTab({
  variant,
  warehouses,
  allocations,
  reservedQuantity,
  unavailable = EMPTY_UNAVAILABLE,
  movements = EMPTY_MOVEMENTS,
  onManageLocations,
  onViewHistory,
}: Props) {
  const router = useRouter();
  const [selectedWarehouse, setSelectedWarehouse] = useState<'all' | string>('all');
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

  const skuUpper = variant.sku.toUpperCase();

  const getWarehouseLocations = (warehouseId: string, allocationQuantity: number) => {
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
        locatedTotal: 0,
        unlocatedInWarehouse: Math.max(0, allocationQuantity),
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
    const unlocatedInWarehouse = Math.max(0, allocationQuantity - locatedTotal);
    return { matchedLocations, locatedTotal, unlocatedInWarehouse };
  };
  const reservedShares = allocateReservedProportionally(reservedQuantity, allocations);
  const assigned = allocations.reduce((sum, allocation) => sum + allocation.quantity, 0);
  const unassigned = Math.max(0, variant.physicalStock - assigned);
  const visibleAllocations = allocations.filter(
    (allocation) =>
      selectedWarehouse === 'all' || allocation.warehouseId === selectedWarehouse
  );

  if (allocations.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-gray-200 px-6 py-12 text-center dark:border-slate-700">
        <MapPin className="mb-2 h-7 w-7 text-gray-300 dark:text-slate-600" />
        <p className="text-sm font-medium text-gray-700 dark:text-slate-200">
          Sin bodegas asignadas
        </p>
        <p className="mt-1 max-w-sm text-xs text-gray-500 dark:text-slate-400">
          Distribuye las existencias físicas de esta variante para ver sus ubicaciones.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onManageLocations()}
          className="mt-3 h-8 gap-1.5 text-xs"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Gestionar ubicaciones
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedWarehouse('all')}
            className={cn(
              'rounded-md border px-2.5 py-1 text-[10px] font-medium transition-colors',
              selectedWarehouse === 'all'
                ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-500/10 dark:text-blue-300'
                : 'border-gray-200 text-gray-500 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
            )}
          >
            Todas
          </button>
          {allocations.map((allocation) => {
            const warehouse = warehouseById.get(allocation.warehouseId);
            return (
              <button
                key={allocation.warehouseId}
                type="button"
                onClick={() => setSelectedWarehouse(allocation.warehouseId)}
                className={cn(
                  'rounded-md border px-2.5 py-1 text-[10px] font-medium transition-colors',
                  selectedWarehouse === allocation.warehouseId
                    ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-500/10 dark:text-blue-300'
                    : 'border-gray-200 text-gray-500 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800'
                )}
              >
                {warehouse?.code ?? allocation.warehouseId}{' '}
                <span className="opacity-70">
                  {numberFormatter.format(allocation.quantity)} uds
                </span>
              </button>
            );
          })}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            onManageLocations(
              selectedWarehouse === 'all' ? undefined : selectedWarehouse
            )
          }
          className="h-8 gap-1.5 text-xs"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Gestionar ubicaciones
        </Button>
      </div>

      <p className="flex items-center gap-1.5 text-[10px] text-gray-500 dark:text-slate-400">
        <span
          className={cn(
            'h-1.5 w-1.5 rounded-full',
            unassigned === 0 ? 'bg-emerald-500' : 'bg-amber-500'
          )}
        />
        {unassigned === 0
          ? 'Todas las unidades tienen una bodega asignada.'
          : `${numberFormatter.format(unassigned)} unidades no tienen bodega asignada.`}
      </p>

      <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
        <table className="w-full text-xs">
          <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Bodega</th>
              <th className="px-3 py-2 text-right font-medium">Físico</th>
              <th className="px-3 py-2 text-right font-medium">Reservado</th>
              <th className="px-3 py-2 text-right font-medium">No disponible</th>
              <th className="px-3 py-2 text-right font-medium">Disponible</th>
              <th className="w-12 px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {visibleAllocations.map((allocation) => {
              const warehouse = warehouseById.get(allocation.warehouseId);
              const index = allocations.findIndex(
                (item) => item.warehouseId === allocation.warehouseId
              );
              const reserved = reservedShares[index] ?? 0;
              const dbUnavail =
                unavailable[variant.id]?.[allocation.warehouseId] ??
                unavailable[variant.sku]?.[allocation.warehouseId] ??
                0;
              const movUnavail = getBlockedQuantity(
                movements,
                variant.sku,
                allocation.warehouseId
              );
              const rowUnavailable = Math.max(dbUnavail, movUnavail);
              const isExpanded = expandedIds.includes(allocation.warehouseId);
              const { matchedLocations, unlocatedInWarehouse } =
                getWarehouseLocations(allocation.warehouseId, allocation.quantity);
              const summaryLabel =
                matchedLocations.length > 0
                  ? `${matchedLocations.length} ${
                      matchedLocations.length === 1 ? 'ubicación' : 'ubicaciones'
                    }`
                  : 'Sin ubicaciones asignadas';
              return (
                <Fragment key={allocation.warehouseId}>
                  <tr
                    onClick={() => toggleWarehouse(allocation.warehouseId)}
                    aria-expanded={isExpanded}
                    className="cursor-pointer border-t border-gray-100 transition-colors hover:bg-gray-50/80 dark:border-slate-800 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-3 py-2.5">
                      <div className="flex items-start gap-2">
                        <ChevronRight
                          className={cn(
                            'mt-0.5 h-4 w-4 shrink-0 text-gray-400 transition-transform',
                            isExpanded && 'rotate-90 text-blue-600 dark:text-blue-400'
                          )}
                        />
                        <div className="min-w-0">
                          <p className="font-medium text-gray-800 dark:text-slate-200">
                            {warehouse?.code ?? 'Bodega'} ·{' '}
                            {warehouse?.name ?? allocation.warehouseId}
                          </p>
                          <p className="text-[10px] text-gray-400 dark:text-slate-500">
                            {warehouse?.city ?? 'Sin ciudad'} · {summaryLabel}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right text-gray-800 dark:text-slate-200">
                      {numberFormatter.format(allocation.quantity)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-gray-500 dark:text-slate-400">
                      {numberFormatter.format(reserved)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-gray-400 dark:text-slate-500">
                      {numberFormatter.format(rowUnavailable)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-gray-900 dark:text-slate-100">
                      {numberFormatter.format(
                        Math.max(0, allocation.quantity - reserved - rowUnavailable)
                      )}
                    </td>
                    <td
                      className="px-2 py-2.5 text-right"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label="Acciones de ubicación"
                            className="rounded p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:text-slate-500 dark:hover:bg-slate-800"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() =>
                              router.push(
                                `/operations/warehouse/locations${
                                  warehouse?.code
                                    ? `?bodega=${encodeURIComponent(warehouse.code)}`
                                    : ''
                                }`
                              )
                            }
                          >
                            <Eye className="mr-2 h-4 w-4" />
                            Ver ubicaciones de la bodega
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() =>
                              onManageLocations(allocation.warehouseId)
                            }
                          >
                            <Shuffle className="mr-2 h-4 w-4" />
                            Gestionar ubicaciones
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={onViewHistory}>
                            <History className="mr-2 h-4 w-4" />
                            Ver historial
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() =>
                              toast('Código QR', {
                                description: 'La etiqueta QR se habilitará con el módulo de ubicaciones.',
                              })
                            }
                          >
                            <QrCode className="mr-2 h-4 w-4" />
                            Ver código QR
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() =>
                              toast('Etiqueta QR', {
                                description: 'La descarga se habilitará con el módulo de ubicaciones.',
                              })
                            }
                          >
                            <Download className="mr-2 h-4 w-4" />
                            Descargar etiqueta QR
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                  {isExpanded && (
                    <tr className="border-t border-gray-100 bg-gray-50/70 dark:border-slate-800 dark:bg-slate-900/60">
                      <td colSpan={6} className="px-4 py-3">
                        {locationsLoading && !locationsLoaded ? (
                          <p className="py-2 text-center text-[11px] text-gray-500 dark:text-slate-400">
                            Cargando ubicaciones de la bodega...
                          </p>
                        ) : matchedLocations.length === 0 &&
                          unlocatedInWarehouse === 0 ? (
                          <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 bg-white px-4 py-4 text-center dark:border-slate-700 dark:bg-slate-900">
                            <p className="text-[11px] text-gray-500 dark:text-slate-400">
                              No hay unidades ubicadas en esta bodega.
                            </p>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                onManageLocations(allocation.warehouseId)
                              }
                              className="h-7 gap-1.5 text-[11px]"
                            >
                              <SlidersHorizontal className="h-3 w-3" />
                              Gestionar ubicaciones
                            </Button>
                          </div>
                        ) : (
                          <div className="overflow-hidden rounded-md border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                            <table className="w-full text-[11px]">
                              <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                                <tr>
                                  <th className="px-3 py-1.5 text-left font-medium">
                                    Ubicación
                                  </th>
                                  <th className="px-2 py-1.5 text-right font-medium">
                                    Físico
                                  </th>
                                  <th className="px-2 py-1.5 text-right font-medium">
                                    Reservado
                                  </th>
                                  <th className="px-2 py-1.5 text-right font-medium">
                                    No disponible
                                  </th>
                                  <th className="px-3 py-1.5 text-right font-medium">
                                    Disponible
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                                {matchedLocations.map((loc) => (
                                  <tr key={loc.id}>
                                    <td className="px-3 py-2">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                                          {loc.code}
                                        </span>
                                        <span className="font-medium text-gray-700 dark:text-slate-200">
                                          {loc.name}
                                        </span>
                                      </div>
                                      {loc.meta && (
                                        <p className="mt-0.5 text-[10px] text-gray-400 dark:text-slate-500">
                                          {loc.meta}
                                        </p>
                                      )}
                                    </td>
                                    <td className="px-2 py-2 text-right font-medium text-gray-800 dark:text-slate-200">
                                      {numberFormatter.format(loc.physical)}
                                    </td>
                                    <td className="px-2 py-2 text-right text-gray-500 dark:text-slate-400">
                                      {numberFormatter.format(loc.reserved)}
                                    </td>
                                    <td className="px-2 py-2 text-right text-gray-400 dark:text-slate-500">
                                      {numberFormatter.format(loc.unavailable)}
                                    </td>
                                    <td className="px-3 py-2 text-right font-semibold text-blue-600 dark:text-blue-400">
                                      {numberFormatter.format(loc.available)}
                                    </td>
                                  </tr>
                                ))}
                                {unlocatedInWarehouse > 0 && (
                                  <tr className="bg-amber-50/70 dark:bg-amber-500/10">
                                    <td className="px-3 py-2">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5">
                                          <MapPin className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                                          <span className="font-medium text-amber-800 dark:text-amber-300">
                                            Sin ubicación
                                          </span>
                                          <span className="text-[10px] text-amber-700/80 dark:text-amber-400/80">
                                            Pendientes de ubicar en esta bodega
                                          </span>
                                        </div>
                                        <Button
                                          type="button"
                                          variant="outline"
                                          size="sm"
                                          onClick={() =>
                                            onManageLocations(allocation.warehouseId)
                                          }
                                          className="h-6 border-amber-300 bg-white px-2 text-[10px] font-medium text-amber-800 hover:bg-amber-50 dark:border-amber-500/40 dark:bg-slate-900 dark:text-amber-300 dark:hover:bg-amber-500/10"
                                        >
                                          Ubicar
                                        </Button>
                                      </div>
                                    </td>
                                    <td className="px-2 py-2 text-right font-semibold text-amber-700 dark:text-amber-300">
                                      {numberFormatter.format(unlocatedInWarehouse)}
                                    </td>
                                    <td className="px-2 py-2 text-right text-amber-700/70 dark:text-amber-400/70">
                                      0
                                    </td>
                                    <td className="px-2 py-2 text-right text-amber-700/70 dark:text-amber-400/70">
                                      0
                                    </td>
                                    <td className="px-3 py-2 text-right font-semibold text-amber-700 dark:text-amber-300">
                                      {numberFormatter.format(unlocatedInWarehouse)}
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
        </table>
      </div>
    </div>
  );
}
