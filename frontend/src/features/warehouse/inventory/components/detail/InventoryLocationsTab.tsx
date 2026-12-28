// frontend/src/features/warehouse/inventory/components/detail/InventoryLocationsTab.tsx

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  History,
  MapPin,
  MoreVertical,
  QrCode,
  Shuffle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { WarehouseQrLabelDialog } from '@/features/warehouse/components/WarehouseQrLabelDialog';
import { useLocationStore } from '@/features/warehouse/locations/stores/location-store';
import { locationMatchesWarehouse } from '@/features/warehouse/locations/utils/location-warehouse-match';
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
  initialWarehouseId?: string | null;
  onManageLocations: (warehouseId?: string) => void;
  onViewHistory: () => void;
}

interface WarehouseTabEntry {
  warehouseId: string;
  quantity: number;
  allocationIndex: number;
}

interface MatchedLocationRow {
  id: string;
  code: string;
  warehouseCode: string;
  warehouseCity: string;
  zone: string;
  name: string;
  meta: string;
  physical: number;
  reserved: number;
  unavailable: number;
  available: number;
  isInactive: boolean;
}

interface QrTarget {
  code: string;
  warehouseCode: string;
  warehouseCity: string;
  zone: string;
  name: string;
  meta: string;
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
  initialWarehouseId = null,
  onManageLocations,
  onViewHistory,
}: Props) {
  const router = useRouter();
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>(
    () => initialWarehouseId || allocations[0]?.warehouseId || ''
  );
  const appliedInitialKeyRef = useRef<string | null>(null);
  const [qrTarget, setQrTarget] = useState<QrTarget | null>(null);

  const locations = useLocationStore((state) => state.locations);
  const locationsLoaded = useLocationStore((state) => state.loaded);
  const locationsLoading = useLocationStore((state) => state.isLoading);
  const fetchLocations = useLocationStore((state) => state.fetchLocations);

  useEffect(() => {
    void fetchLocations(true).catch(() => undefined);
  }, [fetchLocations, variant.id]);

  const warehouseById = useMemo(
    () => new Map(warehouses.map((warehouse) => [warehouse.id, warehouse])),
    [warehouses]
  );

  const warehouseTabs = useMemo<WarehouseTabEntry[]>(() => {
    const entries: WarehouseTabEntry[] = allocations.map((allocation, index) => ({
      warehouseId: allocation.warehouseId,
      quantity: allocation.quantity,
      allocationIndex: index,
    }));
    const includedIds = new Set(entries.map((entry) => entry.warehouseId));

    for (const warehouse of warehouses) {
      if (includedIds.has(warehouse.id)) {
        continue;
      }
      if (warehouse.status !== 'ACTIVE' && !warehouse.isActive) {
        continue;
      }
      const hasActiveLocation = locations.some(
        (location) =>
          location.status === 'ACTIVE' && locationMatchesWarehouse(location, warehouse)
      );
      if (hasActiveLocation) {
        entries.push({
          warehouseId: warehouse.id,
          quantity: 0,
          allocationIndex: -1,
        });
        includedIds.add(warehouse.id);
      }
    }

    return entries;
  }, [allocations, locations, warehouses]);

  useEffect(() => {
    appliedInitialKeyRef.current = null;
  }, [initialWarehouseId, variant.id]);

  useEffect(() => {
    if (warehouseTabs.length === 0) {
      if (selectedWarehouseId !== '') {
        setSelectedWarehouseId('');
      }
      return;
    }

    if (initialWarehouseId) {
      const key = `${variant.id}:${initialWarehouseId}`;
      if (
        appliedInitialKeyRef.current !== key &&
        warehouseTabs.some((entry) => entry.warehouseId === initialWarehouseId)
      ) {
        appliedInitialKeyRef.current = key;
        setSelectedWarehouseId(initialWarehouseId);
        return;
      }
    }

    const stillExists = warehouseTabs.some(
      (entry) => entry.warehouseId === selectedWarehouseId
    );
    if (!stillExists) {
      setSelectedWarehouseId(warehouseTabs[0].warehouseId);
    }
  }, [initialWarehouseId, selectedWarehouseId, variant.id, warehouseTabs]);

  const reservedShares = useMemo(
    () => allocateReservedProportionally(reservedQuantity, allocations),
    [allocations, reservedQuantity]
  );

  const activeTab =
    warehouseTabs.find((entry) => entry.warehouseId === selectedWarehouseId) ??
    warehouseTabs[0];

  const skuUpper = variant.sku.toUpperCase();

  const { matchedLocations, unlocatedInWarehouse } = useMemo(() => {
    if (!activeTab) {
      return {
        matchedLocations: [] as MatchedLocationRow[],
        unlocatedInWarehouse: 0,
      };
    }

    const warehouse = warehouseById.get(activeTab.warehouseId);
    if (!warehouse) {
      return {
        matchedLocations: [] as MatchedLocationRow[],
        unlocatedInWarehouse: Math.max(0, activeTab.quantity),
      };
    }

    const rows = locations
      .filter((location) => locationMatchesWarehouse(location, warehouse))
      .map((location): MatchedLocationRow | null => {
        const line = location.products.find(
          (candidate) => candidate.sku.toUpperCase() === skuUpper
        );
        const physical = line?.physical ?? 0;
        if (location.status !== 'ACTIVE' && physical <= 0) {
          return null;
        }
        const reserved = line?.reserved ?? 0;
        const lineUnavailable = line?.unavailable ?? 0;
        const available = line
          ? typeof line.available === 'number'
            ? line.available
            : Math.max(0, physical - reserved - lineUnavailable)
          : 0;
        const metaParts = [
          location.zone,
          location.rack ? `Rack ${location.rack}` : '',
          location.level ? `Nivel ${location.level}` : '',
        ].filter(Boolean);
        return {
          id: location.id,
          code: location.code,
          warehouseCode: location.warehouseCode || warehouse.code,
          warehouseCity: location.warehouseCity || warehouse.city || '',
          zone: location.zone || '',
          name: location.name,
          meta: metaParts.join(' · '),
          physical,
          reserved,
          unavailable: lineUnavailable,
          available,
          isInactive: location.status !== 'ACTIVE',
        };
      })
      .filter((item): item is MatchedLocationRow => Boolean(item))
      .sort((a, b) => {
        const aHasStock = a.physical > 0 ? 0 : 1;
        const bHasStock = b.physical > 0 ? 0 : 1;
        if (aHasStock !== bHasStock) {
          return aHasStock - bHasStock;
        }
        return a.code.localeCompare(b.code);
      });

    const locatedTotal = rows.reduce((sum, item) => sum + item.physical, 0);
    const unlocated = Math.max(0, activeTab.quantity - locatedTotal);
    return { matchedLocations: rows, unlocatedInWarehouse: unlocated };
  }, [activeTab, locations, skuUpper, warehouseById]);

  if (!activeTab) {
    return (
      <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-gray-200 px-6 py-12 text-center dark:border-slate-700">
        <MapPin className="mb-2 h-7 w-7 text-gray-300 dark:text-slate-600" />
        <p className="text-sm font-medium text-gray-700 dark:text-slate-200">
          Sin bodegas asignadas
        </p>
        <p className="mt-1 max-w-sm text-xs text-gray-500 dark:text-slate-400">
          Distribuye las existencias físicas de esta variante para ver sus ubicaciones.
        </p>
      </div>
    );
  }

  const warehouseReserved =
    activeTab.allocationIndex >= 0 ? (reservedShares[activeTab.allocationIndex] ?? 0) : 0;
  const dbUnavail =
    unavailable[variant.id]?.[activeTab.warehouseId] ??
    unavailable[variant.sku]?.[activeTab.warehouseId] ??
    0;
  const movUnavail = getBlockedQuantity(movements, variant.sku, activeTab.warehouseId);
  const warehouseUnavailable = Math.max(dbUnavail, movUnavail);

  const locatedReserved = matchedLocations.reduce((sum, loc) => sum + loc.reserved, 0);
  const locatedUnavailable = matchedLocations.reduce(
    (sum, loc) => sum + loc.unavailable,
    0
  );

  const unlocatedReserved = Math.min(
    unlocatedInWarehouse,
    Math.max(0, warehouseReserved - locatedReserved)
  );
  const unlocatedUnavailable = Math.min(
    Math.max(0, unlocatedInWarehouse - unlocatedReserved),
    Math.max(0, warehouseUnavailable - locatedUnavailable)
  );
  const unlocatedAvailable = Math.max(
    0,
    unlocatedInWarehouse - unlocatedReserved - unlocatedUnavailable
  );

  const hasRows = matchedLocations.length > 0 || unlocatedInWarehouse > 0;
  const totalPhysical =
    matchedLocations.reduce((sum, loc) => sum + loc.physical, 0) + unlocatedInWarehouse;
  const totalReserved = locatedReserved + (unlocatedInWarehouse > 0 ? unlocatedReserved : 0);
  const totalUnavailable =
    locatedUnavailable + (unlocatedInWarehouse > 0 ? unlocatedUnavailable : 0);
  const totalAvailable =
    matchedLocations.reduce((sum, loc) => sum + loc.available, 0) +
    (unlocatedInWarehouse > 0 ? unlocatedAvailable : 0);

  const openLocationDetail = (locationId: string) => {
    router.push(`/operations/warehouse/locations/${encodeURIComponent(locationId)}`);
  };

  const openQrDialog = (loc: MatchedLocationRow) => {
    setQrTarget({
      code: loc.code,
      warehouseCode: loc.warehouseCode,
      warehouseCity: loc.warehouseCity,
      zone: loc.zone,
      name: loc.name,
      meta: loc.meta,
    });
  };

  const qrLabelCode = qrTarget
    ? !qrTarget.warehouseCode ||
      qrTarget.code
        .toUpperCase()
        .startsWith(`${qrTarget.warehouseCode.toUpperCase()}-`)
      ? qrTarget.code
      : `${qrTarget.warehouseCode}-${qrTarget.code}`
    : '';

  const qrSubtitle = qrTarget
    ? [
        qrTarget.warehouseCity
          ? `${qrTarget.warehouseCity} — ${qrTarget.warehouseCode}`
          : qrTarget.warehouseCode,
        qrTarget.zone || qrTarget.meta,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  const statusLocationCount = matchedLocations.length;
  const statusLocationLabel =
    statusLocationCount === 1 ? 'ubicación creada' : 'ubicaciones creadas';

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {warehouseTabs.map((entry) => {
            const warehouse = warehouseById.get(entry.warehouseId);
            const isSelected = entry.warehouseId === activeTab.warehouseId;
            const unitLabel = entry.quantity === 1 ? 'unidad' : 'unidades';
            return (
              <button
                key={entry.warehouseId}
                type="button"
                onClick={() => setSelectedWarehouseId(entry.warehouseId)}
                aria-pressed={isSelected}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition-colors',
                  isSelected
                    ? 'border-blue-300 bg-blue-50/80 text-blue-700 dark:border-blue-500/60 dark:bg-blue-500/15 dark:text-blue-300'
                    : 'border-gray-200 bg-white text-gray-800 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                )}
              >
                <span className="font-semibold">
                  {warehouse?.code ?? entry.warehouseId}
                </span>
                <span
                  className={cn(
                    'font-normal',
                    isSelected
                      ? 'text-blue-600/90 dark:text-blue-300/80'
                      : 'text-gray-500 dark:text-slate-400'
                  )}
                >
                  {numberFormatter.format(entry.quantity)} {unitLabel}
                </span>
              </button>
            );
          })}
        </div>

        <p
          className={cn(
            'flex items-center gap-1.5 text-xs',
            unlocatedInWarehouse === 0
              ? 'text-gray-500 dark:text-slate-400'
              : 'text-amber-700 dark:text-amber-300'
          )}
        >
          {activeTab.quantity === 0 ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-gray-400 dark:text-slate-500" />
              {numberFormatter.format(statusLocationCount)} {statusLocationLabel} en esta
              bodega · 0 unidades asignadas de esta variante.
            </>
          ) : unlocatedInWarehouse === 0 ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-gray-400 dark:text-slate-500" />
              Todas las unidades tienen una ubicación asignada.
            </>
          ) : (
            <>
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
              {numberFormatter.format(unlocatedInWarehouse)}{' '}
              {unlocatedInWarehouse === 1 ? 'unidad no tiene' : 'unidades no tienen'} una
              ubicación asignada en esta bodega.
            </>
          )}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
          Ubicaciones físicas
        </h3>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <table className="w-full text-xs">
          <thead className="border-b border-gray-100 bg-gray-50/70 text-[10px] uppercase tracking-wider text-gray-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
            <tr>
              <th className="px-4 py-2.5 text-left font-medium">Ubicación</th>
              <th className="px-3 py-2.5 text-right font-medium">Físico</th>
              <th className="px-3 py-2.5 text-right font-medium">Reservado</th>
              <th className="px-3 py-2.5 text-right font-medium">No disponible</th>
              <th className="px-3 py-2.5 text-right font-medium">Disponible</th>
              <th className="px-3 py-2.5 text-right font-medium">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
            {locationsLoading && !locationsLoaded ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-8 text-center text-xs text-gray-500 dark:text-slate-400"
                >
                  Cargando ubicaciones de la bodega...
                </td>
              </tr>
            ) : !hasRows ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center">
                  <p className="text-xs text-gray-500 dark:text-slate-400">
                    No hay ubicaciones creadas en esta bodega.
                  </p>
                </td>
              </tr>
            ) : (
              <>
                {matchedLocations.map((loc) => (
                  <tr
                    key={loc.id}
                    className="transition-colors hover:bg-gray-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openLocationDetail(loc.id)}
                          className="font-mono text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                        >
                          {loc.code}
                        </button>
                        {loc.isInactive && (
                          <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-500 dark:bg-slate-800 dark:text-slate-400">
                            Inactiva
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-gray-500 dark:text-slate-400">
                        {loc.meta || loc.name}
                      </p>
                    </td>
                    <td
                      className={cn(
                        'px-3 py-3 text-right',
                        loc.physical > 0
                          ? 'font-semibold text-gray-900 dark:text-slate-100'
                          : 'text-gray-400 dark:text-slate-500'
                      )}
                    >
                      {numberFormatter.format(loc.physical)}
                    </td>
                    <td
                      className={cn(
                        'px-3 py-3 text-right',
                        loc.reserved > 0
                          ? 'text-gray-700 dark:text-slate-300'
                          : 'text-gray-400 dark:text-slate-500'
                      )}
                    >
                      {numberFormatter.format(loc.reserved)}
                    </td>
                    <td
                      className={cn(
                        'px-3 py-3 text-right',
                        loc.unavailable > 0
                          ? 'text-gray-700 dark:text-slate-300'
                          : 'text-gray-400 dark:text-slate-500'
                      )}
                    >
                      {numberFormatter.format(loc.unavailable)}
                    </td>
                    <td
                      className={cn(
                        'px-3 py-3 text-right',
                        loc.available > 0
                          ? 'font-semibold text-gray-900 dark:text-slate-100'
                          : 'text-gray-400 dark:text-slate-500'
                      )}
                    >
                      {numberFormatter.format(loc.available)}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label={`Acciones de ubicación ${loc.code}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          >
                            <MoreVertical className="h-4 w-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                          <DropdownMenuItem onClick={() => openLocationDetail(loc.id)}>
                            <Eye className="mr-2 h-4 w-4 text-gray-500" />
                            Ver detalle de ubicación
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => onManageLocations(activeTab.warehouseId)}
                          >
                            <Shuffle className="mr-2 h-4 w-4 text-gray-500" />
                            Reubicar unidades
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={onViewHistory}>
                            <History className="mr-2 h-4 w-4 text-gray-500" />
                            Ver historial
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onClick={() => openQrDialog(loc)}>
                            <QrCode className="mr-2 h-4 w-4 text-gray-500" />
                            Imprimir código QR
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}

                {unlocatedInWarehouse > 0 && (
                  <tr className="bg-amber-50/70 dark:bg-amber-500/10">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <span className="font-semibold text-amber-800 dark:text-amber-300">
                          Sin ubicación
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-amber-700/80 dark:text-amber-400/80">
                        Pendientes de ubicar en esta bodega
                      </p>
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-amber-800 dark:text-amber-300">
                      {numberFormatter.format(unlocatedInWarehouse)}
                    </td>
                    <td
                      className={cn(
                        'px-3 py-3 text-right',
                        unlocatedReserved > 0
                          ? 'text-amber-800 dark:text-amber-300'
                          : 'text-amber-700/60 dark:text-amber-400/60'
                      )}
                    >
                      {numberFormatter.format(unlocatedReserved)}
                    </td>
                    <td
                      className={cn(
                        'px-3 py-3 text-right',
                        unlocatedUnavailable > 0
                          ? 'text-amber-800 dark:text-amber-300'
                          : 'text-amber-700/60 dark:text-amber-400/60'
                      )}
                    >
                      {numberFormatter.format(unlocatedUnavailable)}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-amber-800 dark:text-amber-300">
                      {numberFormatter.format(unlocatedAvailable)}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onManageLocations(activeTab.warehouseId)}
                        className="h-7 border-amber-300 bg-white px-2.5 text-[11px] font-medium text-amber-800 hover:bg-amber-50 dark:border-amber-500/40 dark:bg-slate-900 dark:text-amber-300 dark:hover:bg-amber-500/10"
                      >
                        Ubicar
                      </Button>
                    </td>
                  </tr>
                )}
              </>
            )}
          </tbody>
          {hasRows && (!locationsLoading || locationsLoaded) && (
            <tfoot className="border-t border-gray-200 bg-gray-50/70 dark:border-slate-700 dark:bg-slate-800/50">
              <tr>
                <td className="px-4 py-2.5 text-xs font-semibold text-gray-900 dark:text-slate-100">
                  Total
                </td>
                <td className="px-3 py-2.5 text-right text-xs font-semibold text-gray-900 dark:text-slate-100">
                  {numberFormatter.format(totalPhysical)}
                </td>
                <td
                  className={cn(
                    'px-3 py-2.5 text-right text-xs font-semibold',
                    totalReserved > 0
                      ? 'text-gray-900 dark:text-slate-100'
                      : 'text-gray-400 dark:text-slate-500'
                  )}
                >
                  {numberFormatter.format(totalReserved)}
                </td>
                <td
                  className={cn(
                    'px-3 py-2.5 text-right text-xs font-semibold',
                    totalUnavailable > 0
                      ? 'text-gray-900 dark:text-slate-100'
                      : 'text-gray-400 dark:text-slate-500'
                  )}
                >
                  {numberFormatter.format(totalUnavailable)}
                </td>
                <td className="px-3 py-2.5 text-right text-xs font-semibold text-gray-900 dark:text-slate-100">
                  {numberFormatter.format(totalAvailable)}
                </td>
                <td className="px-3 py-2.5" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {qrTarget && (
        <WarehouseQrLabelDialog
          open={Boolean(qrTarget)}
          onOpenChange={(next) => {
            if (!next) {
              setQrTarget(null);
            }
          }}
          labelCode={qrLabelCode}
          subtitle={qrSubtitle}
        />
      )}
    </div>
  );
}
