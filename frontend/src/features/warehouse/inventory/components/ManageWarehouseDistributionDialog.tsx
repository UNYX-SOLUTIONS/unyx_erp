// frontend/src/features/warehouse/inventory/components/ManageWarehouseDistributionDialog.tsx

'use client';

import { useEffect, useRef, useState } from 'react';
import { Info, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { Warehouse } from '@/features/warehouses/types/warehouse-types';
import { cn } from '@/lib/utils';
import type {
  InventoryProduct,
  InventoryVariant,
  WarehouseAllocation,
} from '../types/inventory.types';
import { allocateReservedProportionally } from '../utils/inventory-local';

const locationSelectClass =
  'h-8 w-full rounded-md border border-gray-200 bg-white px-2 text-xs text-gray-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:bg-gray-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: InventoryProduct | null;
  variant: InventoryVariant | null;
  warehouses: Warehouse[];
  allocations: WarehouseAllocation[];
  reservedQuantity: number;
  onSave: (allocations: WarehouseAllocation[], note: string) => void;
}

interface AllocationRow {
  id: string;
  warehouseId: string;
  physical: string;
}

const numberFormatter = new Intl.NumberFormat('es-EC');

export function ManageWarehouseDistributionDialog({
  open,
  onOpenChange,
  product,
  variant,
  warehouses,
  allocations,
  reservedQuantity,
  onSave,
}: Props) {
  const [rows, setRows] = useState<AllocationRow[]>([]);
  const [note, setNote] = useState('');
  const wasOpenRef = useRef(false);
  const latestRef = useRef({ allocations, warehouses, variant });
  latestRef.current = { allocations, warehouses, variant };

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const latest = latestRef.current;
      if (latest.allocations.length > 0) {
        setRows(
          latest.allocations.map((allocation, index) => ({
            id: `alloc-${index}-${allocation.warehouseId}`,
            warehouseId: allocation.warehouseId,
            physical: String(allocation.quantity),
          }))
        );
      } else if (latest.variant && latest.variant.physicalStock > 0 && latest.warehouses[0]) {
        setRows([
          {
            id: `alloc-0-${latest.warehouses[0].id}`,
            warehouseId: latest.warehouses[0].id,
            physical: String(latest.variant.physicalStock),
          },
        ]);
      } else {
        setRows([]);
      }
      setNote('');
    }
    wasOpenRef.current = open;
  }, [open, variant?.id]);

  if (!product || !variant) {
    return null;
  }

  const physicalStock = variant.physicalStock;
  const parsedRows = rows.map((row) => ({
    ...row,
    quantity: Math.max(0, Math.trunc(Number(row.physical) || 0)),
  }));
  const assigned = parsedRows.reduce((sum, row) => sum + row.quantity, 0);
  const unassigned = Math.max(0, physicalStock - assigned);
  const progress = physicalStock > 0 ? Math.min(100, (assigned / physicalStock) * 100) : 100;
  const reservedShares = allocateReservedProportionally(
    reservedQuantity,
    parsedRows
      .filter((row) => row.quantity > 0)
      .map((row) => ({ warehouseId: row.warehouseId, quantity: row.quantity }))
  );
  const reservedByWarehouse = new Map(
    parsedRows
      .filter((row) => row.quantity > 0)
      .map((row, index) => [row.warehouseId, reservedShares[index] ?? 0])
  );

  const usedWarehouses = new Set(parsedRows.map((row) => row.warehouseId).filter(Boolean));
  const canAddRow = warehouses.some((warehouse) => !usedWarehouses.has(warehouse.id));
  const canSave =
    assigned === physicalStock &&
    parsedRows.every((row) => Boolean(row.warehouseId)) &&
    new Set(parsedRows.map((row) => row.warehouseId)).size === parsedRows.length;

  const updateRow = (id: string, patch: Partial<AllocationRow>) => {
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  };

  const addRow = () => {
    const warehouse = warehouses.find((item) => !usedWarehouses.has(item.id));
    if (!warehouse) {
      toast.error('No hay más bodegas disponibles para asignar.');
      return;
    }
    setRows((current) => [
      ...current,
      {
        id: `alloc-${Date.now()}-${warehouse.id}`,
        warehouseId: warehouse.id,
        physical: '0',
      },
    ]);
  };

  const removeRow = (id: string) => {
    setRows((current) => current.filter((row) => row.id !== id));
  };

  const handleSave = () => {
    if (assigned !== physicalStock) {
      toast.error(
        `Debes asignar ${numberFormatter.format(physicalStock)} unidades; tienes ${numberFormatter.format(
          assigned
        )}.`
      );
      return;
    }
    onSave(
      parsedRows
        .filter((row) => row.quantity > 0)
        .map((row) => ({ warehouseId: row.warehouseId, quantity: row.quantity })),
      note.trim()
    );
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl sm:max-h-[90vh]">
        <DialogHeader>
          <DialogTitle>Distribuir existencias por bodega</DialogTitle>
          <DialogDescription>
            Distribuye las existencias físicas de esta variante entre las bodegas del ERP.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 overflow-y-auto max-h-[60vh] px-2 pb-4">
          <div className="flex items-center gap-3 rounded-md border border-gray-100 bg-gray-50/60 p-3 dark:border-slate-800 dark:bg-slate-800/40">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-gray-200 bg-white text-gray-400 dark:border-slate-700 dark:bg-slate-900">
              {variant.imageUrl ? (
                <span
                  className="h-full w-full bg-cover bg-center"
                  style={{ backgroundImage: `url("${variant.imageUrl}")` }}
                />
              ) : (
                <span className="text-xs">—</span>
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                {variant.name}
              </p>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                SKU: {variant.sku} · {product.name}
              </p>
            </div>
            <span className="text-xs text-gray-500 dark:text-slate-400">
              {product.line ?? product.category ?? 'Sin categoría'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                Stock físico
              </p>
              <p className="mt-0.5 text-base font-semibold text-gray-900 dark:text-slate-100">
                {numberFormatter.format(physicalStock)} unidades
              </p>
            </div>
            <div className="rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 dark:border-blue-500/20 dark:bg-blue-500/10">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-blue-500">
                Unidades ubicadas
              </p>
              <p className="mt-0.5 text-base font-semibold text-blue-700 dark:text-blue-300">
                {numberFormatter.format(assigned)} unidades
              </p>
            </div>
            <div className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                Sin ubicación
              </p>
              <p
                className={cn(
                  'mt-0.5 text-base font-semibold',
                  unassigned > 0
                    ? 'text-amber-600 dark:text-amber-300'
                    : 'text-gray-500 dark:text-slate-400'
                )}
              >
                {numberFormatter.format(unassigned)} unidades
              </p>
            </div>
          </div>

          <div>
            <div className="h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-blue-600"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="mt-1 text-right text-[10px] text-gray-400 dark:text-slate-500">
              {numberFormatter.format(assigned)} de {numberFormatter.format(physicalStock)}{' '}
              unidades ubicadas ({Math.round(progress)}%)
            </p>
          </div>

          <div className="space-y-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Distribución física
            </p>
            <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
              <table className="w-full text-xs">
                <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Bodega</th>
                    <th className="w-20 px-2 py-2 text-right font-medium">Reservado</th>
                    <th className="w-24 px-2 py-2 text-right font-medium">No disponible</th>
                    <th className="w-28 px-2 py-2 text-right font-medium">Cantidad física</th>
                    <th className="w-12 px-2 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {parsedRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-xs text-gray-500 dark:text-slate-400">
                        No hay bodegas disponibles. Configura una bodega activa primero.
                      </td>
                    </tr>
                  ) : (
                    parsedRows.map((row) => (
                      <tr
                        key={row.id}
                        className="border-t border-gray-100 dark:border-slate-800"
                      >
                        <td className="px-3 py-2">
                          <select
                            value={row.warehouseId}
                            onChange={(event) =>
                              updateRow(row.id, { warehouseId: event.target.value })
                            }
                            className={cn(locationSelectClass)}
                          >
                            <option value="">Seleccionar bodega</option>
                            {warehouses
                              .filter(
                                (warehouse) =>
                                  warehouse.id === row.warehouseId ||
                                  !usedWarehouses.has(warehouse.id)
                              )
                              .map((warehouse) => (
                                <option key={warehouse.id} value={warehouse.id}>
                                  {warehouse.code} — {warehouse.name}
                                </option>
                              ))}
                          </select>
                        </td>
                        <td className="px-2 py-2 text-right text-gray-500 dark:text-slate-400">
                          {numberFormatter.format(
                            reservedByWarehouse.get(row.warehouseId) ?? 0
                          )}
                        </td>
                        <td className="px-2 py-2 text-right text-gray-400 dark:text-slate-500">
                          0
                        </td>
                        <td className="px-2 py-2">
                          <Input
                            type="number"
                            min={0}
                            max={physicalStock}
                            value={row.physical}
                            onChange={(event) =>
                              updateRow(row.id, { physical: event.target.value })
                            }
                            className="h-8 text-right"
                          />
                        </td>
                        <td className="px-2 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => removeRow(row.id)}
                            className="rounded p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                            aria-label="Quitar bodega"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr className="border-t border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800/60">
                    <td className="px-3 py-2 font-semibold text-gray-900 dark:text-slate-100">
                      Total
                    </td>
                    <td className="px-2 py-2 text-right font-medium text-gray-700 dark:text-slate-200">
                      {numberFormatter.format(reservedQuantity)}
                    </td>
                    <td className="px-2 py-2 text-right text-gray-500 dark:text-slate-400">
                      0
                    </td>
                    <td className="px-2 py-2 text-right font-semibold text-gray-900 dark:text-slate-100">
                      {numberFormatter.format(assigned)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addRow}
              disabled={!canAddRow}
              className="mt-2 h-8 w-full gap-1.5 border-dashed text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Agregar bodega
            </Button>
          </div>

          <div
            className={cn(
              'rounded-md border px-3 py-2 text-[10px]',
              canSave
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
            )}
          >
            {canSave
              ? `Total asignado: ${numberFormatter.format(assigned)} / ${numberFormatter.format(
                  physicalStock
                )} unidades. Todas las unidades tienen una bodega asignada.`
              : `Faltan ${numberFormatter.format(unassigned)} unidades por asignar.`}
          </div>

          <div className="space-y-1">
            <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
              Observaciones (opcional)
            </p>
            <Textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Indica el motivo de la redistribución, si corresponde..."
              rows={2}
              maxLength={500}
            />
          </div>

          <p className="flex items-start gap-2 text-[10px] text-gray-400 dark:text-slate-500">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            La distribución de ubicaciones es administrada por el ERP y no modifica las
            existencias de Contifico.
          </p>
        </div>

        <DialogFooter className="gap-2 sm:space-x-0">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={!canSave}
            className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            Guardar distribución
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
