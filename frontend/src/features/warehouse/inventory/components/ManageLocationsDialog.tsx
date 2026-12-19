// frontend/src/features/warehouse/inventory/components/ManageLocationsDialog.tsx

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, Info, Plus, Store, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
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
import { cn, getApiErrorMessage } from '@/lib/utils';
import { useLocationStore } from '@/features/warehouse/locations/stores/location-store';
import type {
  InventoryProduct,
  InventoryVariant,
  WarehouseAllocation,
} from '../types/inventory.types';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: InventoryProduct | null;
  variant: InventoryVariant | null;
  warehouses: Warehouse[];
  allocations: WarehouseAllocation[];
  initialWarehouseId?: string | null;
  onSaved?: (note: string) => void;
}

interface LocationRow {
  id: string;
  locationId: string;
  quantity: string;
}

const numberFormatter = new Intl.NumberFormat('es-EC');

export function ManageLocationsDialog({
  open,
  onOpenChange,
  product,
  variant,
  warehouses,
  allocations,
  initialWarehouseId,
  onSaved,
}: Props) {
  const router = useRouter();
  const locations = useLocationStore((state) => state.locations);
  const locationsLoaded = useLocationStore((state) => state.loaded);
  const locationsLoading = useLocationStore((state) => state.isLoading);
  const fetchLocations = useLocationStore((state) => state.fetchLocations);
  const assignVariantToLocations = useLocationStore(
    (state) => state.assignVariantToLocations
  );

  const [warehouseId, setWarehouseId] = useState('');
  const [rows, setRows] = useState<LocationRow[]>([]);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const latestRef = useRef({ warehouses, allocations, variant });
  latestRef.current = { warehouses, allocations, variant };

  const selectableWarehouses = useMemo(
    () =>
      warehouses.filter(
        (warehouse) =>
          warehouse.status === 'ACTIVE' ||
          warehouse.isActive ||
          allocations.some((allocation) => allocation.warehouseId === warehouse.id)
      ),
    [allocations, warehouses]
  );

  const selectedWarehouse =
    selectableWarehouses.find((warehouse) => warehouse.id === warehouseId) ??
    warehouses.find((warehouse) => warehouse.id === warehouseId) ??
    null;

  const activeLocations = useMemo(() => {
    if (!selectedWarehouse) {
      return [];
    }
    const code = selectedWarehouse.code.toUpperCase();
    const city = (selectedWarehouse.city ?? selectedWarehouse.name ?? '').toLowerCase();
    return locations
      .filter(
        (location) =>
          location.status === 'ACTIVE' &&
          (location.warehouseCode.toUpperCase() === code ||
            location.warehouseCity.toLowerCase() === city)
      )
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [locations, selectedWarehouse]);

  const activeLocationsKey = activeLocations.map((location) => location.id).join('|');

  const getWarehouseStockInfo = (
    targetWarehouseId: string
  ): { stock: number; hasAllocation: boolean; existingInWarehouse: number } => {
    const latest = latestRef.current;
    const allocation = latest.allocations.find(
      (item) => item.warehouseId === targetWarehouseId
    );
    const existingInWarehouse = allocation?.quantity ?? 0;
    const otherWarehousesTotal = latest.allocations
      .filter((item) => item.warehouseId !== targetWarehouseId)
      .reduce((sum, item) => sum + item.quantity, 0);
    const availableForWarehouse = Math.max(
      existingInWarehouse,
      Math.max(0, (latest.variant?.physicalStock ?? 0) - otherWarehousesTotal)
    );
    return {
      stock: availableForWarehouse,
      hasAllocation: existingInWarehouse > 0,
      existingInWarehouse,
    };
  };

  useEffect(() => {
    if (!open) {
      return;
    }
    const latest = latestRef.current;
    const selectable = latest.warehouses.filter(
      (warehouse) =>
        warehouse.status === 'ACTIVE' ||
        warehouse.isActive ||
        latest.allocations.some(
          (allocation) => allocation.warehouseId === warehouse.id
        )
    );
    const preferred =
      initialWarehouseId &&
      selectable.some((warehouse) => warehouse.id === initialWarehouseId)
        ? initialWarehouseId
        : latest.allocations.find((allocation) => allocation.quantity > 0)
            ?.warehouseId ??
          (latest.allocations.length === 0
            ? latest.warehouses.find((warehouse) => warehouse.isDefault)?.id ??
              latest.warehouses[0]?.id
            : undefined) ??
          selectable[0]?.id ??
          latest.warehouses[0]?.id ??
          '';
    setWarehouseId(preferred);
    setNote('');
    setRows([]);
    void fetchLocations(true).catch(() => {
      toast.error('No se pudieron cargar las ubicaciones de bodega.');
    });
  }, [fetchLocations, initialWarehouseId, open, variant?.id]);

  useEffect(() => {
    if (!open || !warehouseId || !variant) {
      return;
    }
    if (!locationsLoaded && locations.length === 0) {
      return;
    }
    const latest = latestRef.current;
    const wh = latest.warehouses.find((warehouse) => warehouse.id === warehouseId);
    if (!wh) {
      return;
    }
    const skuUpper = variant.sku.toUpperCase();
    const existingRows = activeLocations
      .map((location) => {
        const line = location.products.find(
          (candidate) => candidate.sku.toUpperCase() === skuUpper
        );
        return line && line.physical > 0
          ? { locationId: location.id, quantity: line.physical }
          : null;
      })
      .filter((row): row is { locationId: string; quantity: number } => Boolean(row));

    if (existingRows.length > 0) {
      setRows(
        existingRows.map((row, index) => ({
          id: `loc-row-${index}-${row.locationId}`,
          locationId: row.locationId,
          quantity: String(row.quantity),
        }))
      );
      return;
    }
    setRows([]);
  }, [
    activeLocations,
    activeLocationsKey,
    locations.length,
    locationsLoaded,
    open,
    variant,
    warehouseId,
  ]);

  if (!product || !variant) {
    return null;
  }

  const { stock: physicalStock, hasAllocation } =
    getWarehouseStockInfo(warehouseId);
  const parsedRows = rows.map((row) => ({
    ...row,
    quantity: Math.max(0, Math.trunc(Number(row.quantity) || 0)),
  }));
  const assigned = parsedRows.reduce((sum, row) => sum + row.quantity, 0);
  const unassigned = Math.max(0, physicalStock - assigned);
  const exceedsStock = assigned > physicalStock;
  const progress =
    physicalStock > 0
      ? Math.min(100, Math.round((assigned / physicalStock) * 100))
      : 100;
  const usedLocationIds = new Set(
    parsedRows.map((row) => row.locationId).filter(Boolean)
  );
  const duplicateLocation =
    new Set(parsedRows.map((row) => row.locationId).filter(Boolean)).size !==
    parsedRows.filter((row) => Boolean(row.locationId)).length;
  const hasMissingLocation = parsedRows.some((row) => !row.locationId);
  const canAddRow = activeLocations.some(
    (location) => !usedLocationIds.has(location.id)
  );
  const quantityValid = hasAllocation
    ? assigned >= 0 && assigned <= physicalStock
    : assigned > 0 && assigned <= physicalStock;
  const canSave =
    quantityValid &&
    !hasMissingLocation &&
    !duplicateLocation &&
    !submitting;

  const rowLocation = (locationId: string) =>
    activeLocations.find((location) => location.id === locationId) ?? null;
  const rowLine = (locationId: string) => {
    const location = rowLocation(locationId);
    return (
      location?.products.find(
        (candidate) => candidate.sku.toUpperCase() === variant.sku.toUpperCase()
      ) ?? null
    );
  };

  const totalReserved = parsedRows.reduce(
    (sum, row) => sum + (rowLine(row.locationId)?.reserved ?? 0),
    0
  );
  const totalUnavailable = parsedRows.reduce(
    (sum, row) => sum + (rowLine(row.locationId)?.unavailable ?? 0),
    0
  );

  const updateRow = (id: string, patch: Partial<LocationRow>) => {
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  };

  const addRow = () => {
    const location = activeLocations.find(
      (candidate) => !usedLocationIds.has(candidate.id)
    );
    if (!location) {
      toast.error('No hay más ubicaciones activas disponibles en esta bodega.');
      return;
    }
    setRows((current) => [
      ...current,
      {
        id: `loc-row-${Date.now()}-${location.id}`,
        locationId: location.id,
        quantity: String(unassigned > 0 ? unassigned : 0),
      },
    ]);
  };

  const removeRow = (id: string) => {
    setRows((current) => current.filter((row) => row.id !== id));
  };

  const handleSave = async () => {
    if (!selectedWarehouse) {
      return;
    }
    if (exceedsStock) {
      toast.error(
        `Excedes el stock disponible en ${numberFormatter.format(
          assigned - physicalStock
        )} unidades.`
      );
      return;
    }
    if (!hasAllocation && assigned <= 0) {
      toast.error(
        `Asigna entre 1 y ${numberFormatter.format(physicalStock)} unidades disponibles.`
      );
      return;
    }
    if (duplicateLocation) {
      toast.error('No puedes repetir la misma ubicación en dos filas.');
      return;
    }
    if (parsedRows.some((row) => !row.locationId)) {
      toast.error('Selecciona una ubicación en cada fila.');
      return;
    }
    setSubmitting(true);
    try {
      await assignVariantToLocations(variant.sku, {
        warehouseId: selectedWarehouse.id,
        productName: variant.name,
        note: note.trim(),
        locations: parsedRows
          .filter((row) => row.quantity > 0)
          .map((row) => ({
            locationId: row.locationId,
            quantity: row.quantity,
          })),
      });
      onSaved?.(note.trim());
      onOpenChange(false);
    } catch (error) {
      toast.error(
        getApiErrorMessage(
          error,
          'No se pudo guardar la distribución de ubicaciones.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const goToLocations = () => {
    onOpenChange(false);
    router.push(
      `/operations/warehouse/locations${
        selectedWarehouse
          ? `?bodega=${encodeURIComponent(selectedWarehouse.code)}`
          : ''
      }`
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Gestionar ubicaciones</DialogTitle>
          <DialogDescription>
            Distribuye las existencias físicas de esta variante dentro de la
            bodega.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[68vh] space-y-4 overflow-y-auto pr-1">
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-gray-100 bg-gray-50/60 p-3 dark:border-slate-800 dark:bg-slate-800/40">
            <ProductThumbnail
              src={variant.imageUrl ?? product.imageUrl}
              alt={variant.name}
              className="h-11 w-11 bg-white dark:bg-slate-900"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                {variant.name}
              </p>
              <p className="text-[10px] text-gray-500 dark:text-slate-400">
                SKU: {variant.sku} · Categoría:{' '}
                {product.category ?? product.line ?? 'Sin categoría'}
              </p>
            </div>
            <div className="relative">
              <Store className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
              <select
                value={warehouseId}
                onChange={(event) => setWarehouseId(event.target.value)}
                className="h-8 rounded-md border border-gray-200 bg-white pl-8 pr-7 text-[10px] font-medium text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {selectableWarehouses.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.city || warehouse.name} — {warehouse.code}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-md border border-gray-100 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                  Stock físico
                </p>
                <p className="mt-0.5 text-base font-semibold text-gray-900 dark:text-slate-100">
                  {numberFormatter.format(physicalStock)} unidades
                </p>
              </div>
              <div className="rounded-md border border-gray-100 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                  Unidades ubicadas
                </p>
                <p className="mt-0.5 text-base font-semibold text-blue-700 dark:text-blue-300">
                  {numberFormatter.format(assigned)} unidades
                </p>
              </div>
              <div className="rounded-md border border-gray-100 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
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
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-blue-600 transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="mt-1 text-right text-[10px] text-gray-400 dark:text-slate-500">
              {numberFormatter.format(assigned)} de{' '}
              {numberFormatter.format(physicalStock)} unidades ubicadas (
              {progress}%)
            </p>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
              Distribución física
            </p>
            <p className="text-[10px] text-gray-500 dark:text-slate-400">
              Selecciona las ubicaciones y asigna las cantidades
              correspondientes.
            </p>

            <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
              <table className="w-full text-xs">
                <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">
                      Ubicación
                    </th>
                    <th className="w-20 px-2 py-2 text-right font-medium">
                      Reservado
                    </th>
                    <th className="w-24 px-2 py-2 text-right font-medium">
                      No disponible
                    </th>
                    <th className="w-28 px-2 py-2 text-center font-medium">
                      Cantidad física
                    </th>
                    <th className="w-12 px-2 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-3 py-6 text-center text-[10px] text-gray-500 dark:text-slate-400"
                      >
                        {locationsLoading && !locationsLoaded ? (
                          'Cargando ubicaciones de la bodega...'
                        ) : activeLocations.length === 0 ? (
                          <span>
                            Esta bodega no tiene ubicaciones activas.{' '}
                            <button
                              type="button"
                              onClick={goToLocations}
                              className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                            >
                              Crear ubicaciones
                            </button>
                          </span>
                        ) : physicalStock === 0 ? (
                          'Esta variante no tiene stock asignado en la bodega seleccionada.'
                        ) : (
                          'Agrega una ubicación para distribuir el stock.'
                        )}
                      </td>
                    </tr>
                  ) : (
                    parsedRows.map((row) => {
                      const location = rowLocation(row.locationId);
                      const line = rowLine(row.locationId);
                      return (
                        <tr
                          key={row.id}
                          className="border-t border-gray-100 dark:border-slate-800"
                        >
                          <td className="px-3 py-2">
                            <div className="relative rounded-md border border-gray-200 bg-white px-2 py-1 pr-6 dark:border-slate-700 dark:bg-slate-900">
                              <select
                                value={row.locationId}
                                onChange={(event) =>
                                  updateRow(row.id, {
                                    locationId: event.target.value,
                                  })
                                }
                                className="h-6 w-full appearance-none bg-transparent text-xs font-semibold text-gray-800 outline-none dark:text-slate-200"
                              >
                                <option value="">Seleccionar ubicación</option>
                                {activeLocations
                                  .filter(
                                    (candidate) =>
                                      candidate.id === row.locationId ||
                                      !usedLocationIds.has(candidate.id)
                                  )
                                  .map((candidate) => (
                                    <option key={candidate.id} value={candidate.id}>
                                      {candidate.code}
                                    </option>
                                  ))}
                              </select>
                              <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 h-3 w-3 -translate-y-1/2 text-gray-400" />
                              <p className="truncate text-[9px] text-gray-400 dark:text-slate-500">
                                {location
                                  ? `${location.zone} · ${location.name}`
                                  : 'Selecciona una ubicación'}
                              </p>
                            </div>
                          </td>
                          <td className="px-2 py-2 text-right text-gray-500 dark:text-slate-400">
                            {numberFormatter.format(line?.reserved ?? 0)}
                          </td>
                          <td className="px-2 py-2 text-right text-gray-400 dark:text-slate-500">
                            {numberFormatter.format(line?.unavailable ?? 0)}
                          </td>
                          <td className="px-2 py-2">
                            <Input
                              type="number"
                              min={0}
                              max={physicalStock}
                              value={row.quantity}
                              onChange={(event) =>
                                updateRow(row.id, {
                                  quantity: event.target.value,
                                })
                              }
                              className="mx-auto h-8 w-24 text-center text-xs"
                            />
                          </td>
                          <td className="px-2 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => removeRow(row.id)}
                              className="rounded p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                              aria-label="Quitar ubicación"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                <tfoot>
                  <tr className="border-t border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800/60">
                    <td className="px-3 py-2 font-semibold text-gray-900 dark:text-slate-100">
                      Total
                    </td>
                    <td className="px-2 py-2 text-right font-medium text-gray-700 dark:text-slate-200">
                      {numberFormatter.format(totalReserved)}
                    </td>
                    <td className="px-2 py-2 text-right text-gray-500 dark:text-slate-400">
                      {numberFormatter.format(totalUnavailable)}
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
              className="h-8 w-full gap-1.5 border-dashed text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Agregar ubicación
            </Button>
          </div>

          <div
            className={cn(
              'flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-[10px]',
              exceedsStock
                ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300'
                : canSave
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                  : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
            )}
          >
            <span>
              Total asignado: {numberFormatter.format(assigned)} /{' '}
              {numberFormatter.format(physicalStock)} unidades
            </span>
            {exceedsStock ? (
              <span className="font-medium">
                Excedes el stock disponible en{' '}
                {numberFormatter.format(assigned - physicalStock)} unidades.
              </span>
            ) : duplicateLocation ? (
              <span className="font-medium">
                No puedes repetir la misma ubicación en dos filas.
              </span>
            ) : hasMissingLocation ? (
              <span className="font-medium">
                Selecciona una ubicación en cada fila.
              </span>
            ) : canSave && unassigned === 0 ? (
              <span className="font-medium">
                Todas las unidades tienen una ubicación asignada.
              </span>
            ) : canSave && unassigned > 0 ? (
              <span className="font-medium">
                Quedarán {numberFormatter.format(unassigned)} unidades sin
                ubicación.
              </span>
            ) : (
              <span className="font-medium">
                Faltan {numberFormatter.format(unassigned)} unidades por
                asignar.
              </span>
            )}
          </div>

          <div className="space-y-1">
            <p className="text-[10px] font-medium text-gray-600 dark:text-slate-300">
              Observaciones (opcional)
            </p>
            <Textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Indica el motivo de la redistribución, si corresponde..."
              rows={2}
              maxLength={500}
              className="text-xs"
            />
          </div>

          <p className="flex items-start gap-2 text-[10px] text-gray-400 dark:text-slate-500">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            La distribución de ubicaciones es administrada por el ERP sobre el
            stock registrado.
          </p>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={!canSave}
            className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            {submitting ? 'Guardando...' : 'Guardar distribución'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
