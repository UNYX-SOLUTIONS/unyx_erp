// frontend/src/features/warehouse/inventory/components/detail/InventoryHistoryTab.tsx

'use client';

import { useMemo, useState } from 'react';
import { History } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Warehouse } from '@/features/warehouses/types/warehouse-types';
import type {
  InventoryLocalReservation,
  InventoryMovement,
  InventoryVariant,
  WarehouseAllocation,
} from '../../types/inventory.types';

interface Props {
  variant: InventoryVariant;
  movements: InventoryMovement[];
  reservations: InventoryLocalReservation[];
  allocations: WarehouseAllocation[];
  warehouses: Warehouse[];
}

type HistoryEventType = 'RESERVATION' | 'AUTHORIZATION' | 'LOCATION_UPDATE';

interface HistoryEvent {
  id: string;
  type: HistoryEventType;
  label: string;
  reference: string;
  quantity: number;
  responsible: string;
  createdAt: string;
  warehouseId: string | null;
}

const numberFormatter = new Intl.NumberFormat('es-EC');

function formatEventDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat('es-EC', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
    .format(date)
    .replace('.', '');
}

export function InventoryHistoryTab({
  variant,
  movements,
  reservations,
  allocations,
  warehouses,
}: Props) {
  const [typeFilter, setTypeFilter] = useState<'all' | HistoryEventType>('all');
  const [period, setPeriod] = useState<'30' | '90' | 'all'>('all');
  const [warehouseFilter, setWarehouseFilter] = useState<'all' | string>('all');
  const warehouseById = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse]));

  const events = useMemo(() => {
    const result: HistoryEvent[] = [];
    for (const movement of movements.filter(
      (item) => item.variantId === variant.id
    )) {
      result.push({
        id: movement.id,
        type: movement.type === 'LOCATION_UPDATE' ? 'LOCATION_UPDATE' : 'LOCATION_UPDATE',
        label:
          movement.type === 'LOCATION_UPDATE'
            ? 'Distribución de ubicaciones actualizada'
            : 'Movimiento de inventario',
        reference: movement.reference,
        quantity: movement.quantity,
        responsible: movement.responsible,
        createdAt: movement.createdAt,
        warehouseId: movement.warehouseId,
      });
    }
    for (const reservation of reservations.filter(
      (item) => item.variantSku === variant.sku
    )) {
      result.push({
        id: `${reservation.id}-reservation`,
        type: 'RESERVATION',
        label: 'Reserva de pedido',
        reference: reservation.orderNumber,
        quantity: reservation.reservedQuantity,
        responsible: 'Asesor',
        createdAt: reservation.createdAt,
        warehouseId: null,
      });
      if (reservation.authorizedQuantity > 0) {
        result.push({
          id: `${reservation.id}-authorization`,
          type: 'AUTHORIZATION',
          label: 'Autorización de preparación',
          reference: reservation.orderNumber,
          quantity: reservation.authorizedQuantity,
          responsible: 'Gerencia',
          createdAt: reservation.authorizedAt ?? reservation.createdAt,
          warehouseId: null,
        });
      }
    }
    return result.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [movements, reservations, variant.id, variant.sku]);

  const cutoff = period === 'all' ? null : Date.now() - Number(period) * 24 * 60 * 60 * 1000;
  const filtered = events.filter((event) => {
    if (typeFilter !== 'all' && event.type !== typeFilter) {
      return false;
    }
    if (cutoff && new Date(event.createdAt).getTime() < cutoff) {
      return false;
    }
    if (
      warehouseFilter !== 'all' &&
      event.warehouseId !== null &&
      event.warehouseId !== warehouseFilter
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setWarehouseFilter('all')}
          className={cn(
            'rounded-md border px-2.5 py-1 text-[10px] font-medium',
            warehouseFilter === 'all'
              ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-500/10 dark:text-blue-300'
              : 'border-gray-200 text-gray-500 dark:border-slate-700 dark:text-slate-400'
          )}
        >
          Todas
        </button>
        {allocations.map((allocation) => (
          <button
            key={allocation.warehouseId}
            type="button"
            onClick={() => setWarehouseFilter(allocation.warehouseId)}
            className={cn(
              'rounded-md border px-2.5 py-1 text-[10px] font-medium',
              warehouseFilter === allocation.warehouseId
                ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-500/10 dark:text-blue-300'
                : 'border-gray-200 text-gray-500 dark:border-slate-700 dark:text-slate-400'
            )}
          >
            {warehouseById.get(allocation.warehouseId)?.code ?? allocation.warehouseId}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <select
          value={typeFilter}
          onChange={(event) =>
            setTypeFilter(event.target.value as 'all' | HistoryEventType)
          }
          className="h-8 rounded-md border border-gray-200 bg-white px-2 text-[11px] text-gray-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
        >
          <option value="all">Tipo de evento: Todos</option>
          <option value="RESERVATION">Reservas</option>
          <option value="AUTHORIZATION">Autorizaciones</option>
          <option value="LOCATION_UPDATE">Cambios de ubicación</option>
        </select>
        <select
          value={period}
          onChange={(event) => setPeriod(event.target.value as '30' | '90' | 'all')}
          className="h-8 rounded-md border border-gray-200 bg-white px-2 text-[11px] text-gray-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
        >
          <option value="30">Periodo: Últimos 30 días</option>
          <option value="90">Periodo: Últimos 90 días</option>
          <option value="all">Periodo: Todo</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
        <table className="w-full text-xs">
          <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Fecha</th>
              <th className="px-3 py-2 text-left font-medium">Evento</th>
              <th className="px-3 py-2 text-left font-medium">Referencia</th>
              <th className="px-3 py-2 text-right font-medium">Cantidad</th>
              <th className="px-3 py-2 text-left font-medium">Responsable</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-10 text-center">
                  <History className="mx-auto mb-1 h-5 w-5 text-gray-300 dark:text-slate-600" />
                  <p className="text-xs text-gray-500 dark:text-slate-400">
                    Sin movimientos registrados para este filtro.
                  </p>
                </td>
              </tr>
            ) : (
              filtered.map((event) => (
                <tr
                  key={event.id}
                  className="border-t border-gray-100 dark:border-slate-800"
                >
                  <td className="px-3 py-2.5 text-[10px] text-gray-500 dark:text-slate-400">
                    {formatEventDate(event.createdAt)}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={cn(
                        'inline-flex rounded-full border px-2 py-0.5 text-[9px] font-medium',
                        event.type === 'RESERVATION'
                          ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
                          : event.type === 'AUTHORIZATION'
                            ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300'
                            : 'border-gray-200 bg-gray-50 text-gray-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300'
                      )}
                    >
                      {event.label}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-gray-600 dark:text-slate-300">
                    {event.reference}
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium text-gray-800 dark:text-slate-200">
                    {numberFormatter.format(event.quantity)}
                  </td>
                  <td className="px-3 py-2.5 text-gray-500 dark:text-slate-400">
                    {event.responsible}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
