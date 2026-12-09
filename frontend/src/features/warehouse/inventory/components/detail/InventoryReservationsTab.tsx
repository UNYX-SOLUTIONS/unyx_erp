// frontend/src/features/warehouse/inventory/components/detail/InventoryReservationsTab.tsx

'use client';

import { useRouter } from 'next/navigation';
import {
  ClipboardList,
  Eye,
  MoreHorizontal,
  ShoppingCart,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { Warehouse } from '@/features/warehouses/types/warehouse-types';
import { cn } from '@/lib/utils';
import type {
  InventoryLocalReservation,
  InventoryVariant,
  WarehouseAllocation,
} from '../../types/inventory.types';
import { allocateReservedProportionally } from '../../utils/inventory-local';

interface Props {
  variant: InventoryVariant;
  reservations: InventoryLocalReservation[];
  allocations: WarehouseAllocation[];
  warehouses: Warehouse[];
}

const numberFormatter = new Intl.NumberFormat('es-EC');

function formatDate(value: string): string {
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

export function InventoryReservationsTab({
  reservations,
  allocations,
  warehouses,
}: Props) {
  const router = useRouter();
  const warehouseById = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse]));
  const reservedTotal = reservations.reduce(
    (sum, reservation) => sum + reservation.reservedQuantity,
    0
  );
  const reservedShares = allocateReservedProportionally(reservedTotal, allocations);

  if (reservations.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-gray-200 px-6 py-12 text-center dark:border-slate-700">
        <ClipboardList className="mb-2 h-7 w-7 text-gray-300 dark:text-slate-600" />
        <p className="text-sm font-medium text-gray-700 dark:text-slate-200">
          Sin reservas activas
        </p>
        <p className="mt-1 max-w-sm text-xs text-gray-500 dark:text-slate-400">
          Las reservas de pedidos aparecerán aquí cuando el flujo de preparación local
          esté activo.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {allocations.map((allocation, index) => {
          const warehouse = warehouseById.get(allocation.warehouseId);
          return (
            <span
              key={allocation.warehouseId}
              className="rounded-md border border-gray-200 bg-gray-50 px-2.5 py-1 text-[10px] font-medium text-gray-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300"
            >
              {warehouse?.code ?? allocation.warehouseId}{' '}
              <span className="opacity-70">
                {numberFormatter.format(reservedShares[index] ?? 0)} unidades
              </span>
            </span>
          );
        })}
      </div>

      <p className="text-[10px] text-gray-500 dark:text-slate-400">
        {numberFormatter.format(reservedTotal)} unidades reservadas en{' '}
        {reservations.length} {reservations.length === 1 ? 'pedido activo' : 'pedidos activos'}.
      </p>

      <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
        <table className="w-full text-xs">
          <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Pedido</th>
              <th className="px-3 py-2 text-left font-medium">Cliente</th>
              <th className="px-3 py-2 text-right font-medium">Reservado</th>
              <th className="px-3 py-2 text-right font-medium">Autorizado</th>
              <th className="px-3 py-2 text-left font-medium">Estado</th>
              <th className="w-12 px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {reservations.map((reservation) => (
              <tr
                key={reservation.id}
                className="border-t border-gray-100 dark:border-slate-800"
              >
                <td className="px-3 py-2.5">
                  <p className="font-semibold text-gray-900 dark:text-slate-100">
                    {reservation.orderNumber}
                  </p>
                  <p className="text-[10px] text-gray-400 dark:text-slate-500">
                    {formatDate(reservation.createdAt)}
                  </p>
                </td>
                <td className="px-3 py-2.5 text-gray-700 dark:text-slate-300">
                  {reservation.customerName}
                </td>
                <td className="px-3 py-2.5 text-right font-medium text-gray-800 dark:text-slate-200">
                  {numberFormatter.format(reservation.reservedQuantity)}
                </td>
                <td className="px-3 py-2.5 text-right text-gray-600 dark:text-slate-300">
                  {numberFormatter.format(reservation.authorizedQuantity)}
                </td>
                <td className="px-3 py-2.5">
                  <span
                    className={cn(
                      'inline-flex rounded-full border px-2 py-0.5 text-[9px] font-medium',
                      reservation.status === 'PREPARATION'
                        ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300'
                        : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
                    )}
                  >
                    {reservation.status === 'PREPARATION'
                      ? 'En preparación'
                      : 'Procesando pago'}
                  </span>
                </td>
                <td className="px-2 py-2.5 text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label="Acciones de reserva"
                        className="rounded p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:text-slate-500 dark:hover:bg-slate-800"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onClick={() =>
                          router.push(
                            `/operations/orders/${encodeURIComponent(
                              reservation.orderNumber
                            )}`
                          )
                        }
                      >
                        <ShoppingCart className="mr-2 h-4 w-4" />
                        Ver pedido
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() =>
                          toast('Orden de preparación', {
                            description:
                              'La orden de preparación se conectará al módulo de bodega.',
                          })
                        }
                      >
                        <ClipboardList className="mr-2 h-4 w-4" />
                        Ver orden de preparación
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() =>
                          toast('Detalle de reserva', {
                            description:
                              'El detalle de reserva por ubicación se conectará al backend.',
                          })
                        }
                      >
                        <Eye className="mr-2 h-4 w-4" />
                        Ver detalle de reserva
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
