// frontend/src/features/warehouse/inventory/components/detail/InventoryLocationsTab.tsx

'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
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
import type { Warehouse } from '@/features/warehouses/types/warehouse-types';
import { cn } from '@/lib/utils';
import type {
  InventoryVariant,
  WarehouseAllocation,
} from '../../types/inventory.types';
import { allocateReservedProportionally } from '../../utils/inventory-local';

interface Props {
  variant: InventoryVariant;
  warehouses: Warehouse[];
  allocations: WarehouseAllocation[];
  reservedQuantity: number;
  onManageLocations: (warehouseId?: string) => void;
  onViewHistory: () => void;
}

const numberFormatter = new Intl.NumberFormat('es-EC');

export function InventoryLocationsTab({
  variant,
  warehouses,
  allocations,
  reservedQuantity,
  onManageLocations,
  onViewHistory,
}: Props) {
  const router = useRouter();
  const [selectedWarehouse, setSelectedWarehouse] = useState<'all' | string>('all');
  const warehouseById = useMemo(
    () => new Map(warehouses.map((warehouse) => [warehouse.id, warehouse])),
    [warehouses]
  );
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
              return (
                <tr
                  key={allocation.warehouseId}
                  className="border-t border-gray-100 dark:border-slate-800"
                >
                  <td className="px-3 py-2.5">
                    <p className="font-medium text-gray-800 dark:text-slate-200">
                      {warehouse?.code ?? 'Bodega'} · {warehouse?.name ?? allocation.warehouseId}
                    </p>
                    <p className="text-[10px] text-gray-400 dark:text-slate-500">
                      {warehouse?.city ?? 'Sin ciudad'}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-right text-gray-800 dark:text-slate-200">
                    {numberFormatter.format(allocation.quantity)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-gray-500 dark:text-slate-400">
                    {numberFormatter.format(reserved)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-gray-400 dark:text-slate-500">
                    0
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-gray-900 dark:text-slate-100">
                    {numberFormatter.format(Math.max(0, allocation.quantity - reserved))}
                  </td>
                  <td className="px-2 py-2.5 text-right">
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
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
