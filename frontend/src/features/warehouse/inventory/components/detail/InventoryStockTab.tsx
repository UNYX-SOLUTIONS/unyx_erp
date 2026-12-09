// frontend/src/features/warehouse/inventory/components/detail/InventoryStockTab.tsx

'use client';

import { Ban, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Warehouse } from '@/features/warehouses/types/warehouse-types';
import type {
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
  onManageLocations: () => void;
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

export function InventoryStockTab({
  variant,
  warehouses,
  allocations,
  reservedQuantity,
  onManageLocations,
}: Props) {
  const warehouseById = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse]));
  const reservedShares = allocateReservedProportionally(reservedQuantity, allocations);
  const rows: DistributionRow[] =
    allocations.length > 0
      ? allocations.map((allocation, index) => {
          const reserved = reservedShares[index] ?? 0;
          return {
            warehouseId: allocation.warehouseId,
            label:
              warehouseById.get(allocation.warehouseId)?.name ??
              allocation.warehouseId,
            physical: allocation.quantity,
            reserved,
            unavailable: 0,
            available: Math.max(0, allocation.quantity - reserved),
          };
        })
      : [
          {
            warehouseId: null,
            label: 'Sin asignar',
            physical: variant.physicalStock,
            reserved: reservedQuantity,
            unavailable: 0,
            available: Math.max(0, variant.physicalStock - reservedQuantity),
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

  return (
    <div className="space-y-5">
      <section>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
            Distribución por bodega
          </h3>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onManageLocations}
            className="h-7 gap-1.5 text-[11px]"
          >
            <MapPin className="h-3.5 w-3.5" />
            Gestionar ubicaciones
          </Button>
        </div>

        <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
          <table className="w-full text-xs">
            <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Bodega</th>
                <th className="px-3 py-2 text-right font-medium">Físico</th>
                <th className="px-3 py-2 text-right font-medium">Reservado</th>
                <th className="px-3 py-2 text-right font-medium">No disponible</th>
                <th className="px-3 py-2 text-right font-medium">Disponible</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.warehouseId ?? 'unassigned'}
                  className="border-t border-gray-100 dark:border-slate-800"
                >
                  <td className="px-3 py-2.5 text-gray-700 dark:text-slate-300">
                    {row.label}
                  </td>
                  <td className="px-3 py-2.5 text-right text-gray-800 dark:text-slate-200">
                    {numberFormatter.format(row.physical)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-gray-500 dark:text-slate-400">
                    {numberFormatter.format(row.reserved)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-gray-500 dark:text-slate-400">
                    {numberFormatter.format(row.unavailable)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-gray-900 dark:text-slate-100">
                    {numberFormatter.format(row.available)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800/60">
                <td className="px-3 py-2 font-semibold text-gray-900 dark:text-slate-100">
                  Total
                </td>
                <td className="px-3 py-2 text-right font-semibold text-gray-900 dark:text-slate-100">
                  {numberFormatter.format(totals.physical)}
                </td>
                <td className="px-3 py-2 text-right font-medium text-gray-600 dark:text-slate-300">
                  {numberFormatter.format(totals.reserved)}
                </td>
                <td className="px-3 py-2 text-right font-medium text-gray-600 dark:text-slate-300">
                  {numberFormatter.format(totals.unavailable)}
                </td>
                <td className="px-3 py-2 text-right font-semibold text-gray-900 dark:text-slate-100">
                  {numberFormatter.format(totals.available)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
        {allocations.length === 0 && variant.physicalStock > 0 && (
          <p className="mt-1.5 text-[10px] text-amber-700 dark:text-amber-300">
            Esta variante todavía no tiene una bodega asignada. Usa “Gestionar ubicaciones”.
          </p>
        )}
      </section>

      <section>
        <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
          Unidades no disponibles
        </h3>
        <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
          <table className="w-full text-xs">
            <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Motivo</th>
                <th className="px-3 py-2 text-left font-medium">Bodega</th>
                <th className="px-3 py-2 text-right font-medium">Cantidad</th>
                <th className="px-3 py-2 text-left font-medium">Fecha</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={4} className="px-3 py-8 text-center">
                  <Ban className="mx-auto mb-1 h-5 w-5 text-gray-300 dark:text-slate-600" />
                  <p className="text-xs text-gray-500 dark:text-slate-400">
                    Sin unidades no disponibles registradas.
                  </p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
