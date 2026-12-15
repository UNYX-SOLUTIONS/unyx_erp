'use client';

import { MoreVertical } from 'lucide-react';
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

// Datos de ejemplo para la tabla de "Unidades no disponibles" (luego vendrán de tu BD)
const mockUnavailableItems = [
  { id: '1', reason: 'Producto dañado', warehouse: 'GYE', quantity: 5, date: '03 dic 2026' },
];

export function InventoryStockTab({
  variant,
  warehouses,
  allocations,
  reservedQuantity,
  onManageDistribution,
}: Props) {
  const warehouseById = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse]));
  const reservedShares = allocateReservedProportionally(reservedQuantity, allocations);
  
  const rows: DistributionRow[] =
    allocations.length > 0
      ? allocations.map((allocation, index) => {
          const reserved = reservedShares[index] ?? 0;
          return {
            warehouseId: allocation.warehouseId,
            label: warehouseById.get(allocation.warehouseId)?.name ?? allocation.warehouseId,
            physical: allocation.quantity,
            reserved,
            unavailable: 0, // Aquí deberías sumar las unidades no disponibles por bodega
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

  const totalUnavailable = mockUnavailableItems.reduce((sum, item) => sum + item.quantity, 0);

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
            {rows.map((row) => (
              <tr key={row.warehouseId ?? 'unassigned'} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{row.label}</td>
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
            ))}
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
            {mockUnavailableItems.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{item.reason}</td>
                <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{item.warehouse}</td>
                <td className="px-4 py-3 text-right text-slate-700 dark:text-slate-300">
                  {numberFormatter.format(item.quantity)}
                </td>
                <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{item.date}</td>
                <td className="px-4 py-3 text-center">
                  <button className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                    <MoreVertical className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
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