'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, MapPin } from 'lucide-react';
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
import { Label } from '@/components/ui/label';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import { useWarehouses } from '@/features/warehouses/hooks/useWarehouses';
import { useLocationStore } from '@/features/warehouse/locations/stores/location-store';
import { getApiErrorMessage } from '@/lib/utils';

export interface AssignLocationVariantOption {
  id: string;
  sku: string;
  name: string;
  stock: number;
  color?: string | null;
  imageUrl?: string | null;
}

interface AssignProductLocationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  productName: string;
  productSku: string;
  variants: AssignLocationVariantOption[];
  initialVariantId?: string | null;
  onAssigned?: () => void;
}

const SELECT_CLASS =
  'flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50';

const numberFormatter = new Intl.NumberFormat('es-EC');

export function AssignProductLocationDialog({
  open,
  onOpenChange,
  productName,
  productSku,
  variants,
  initialVariantId,
  onAssigned,
}: AssignProductLocationDialogProps) {
  const queryClient = useQueryClient();
  const warehousesQuery = useWarehouses({ page: 1, limit: 100, status: 'ACTIVE' });
  const locations = useLocationStore((state) => state.locations);
  const locationsLoading = useLocationStore((state) => state.isLoading);
  const fetchLocations = useLocationStore((state) => state.fetchLocations);
  const assignVariantToLocations = useLocationStore(
    (state) => state.assignVariantToLocations
  );

  const normalizedVariants = useMemo<AssignLocationVariantOption[]>(() => {
    if (variants.length > 0) {
      return variants;
    }
    return [
      {
        id: productSku,
        sku: productSku,
        name: productName,
        stock: 0,
      },
    ];
  }, [productName, productSku, variants]);

  const warehouses = warehousesQuery.data?.data.items ?? [];

  const [variantId, setVariantId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectedVariant =
    normalizedVariants.find((item) => item.id === variantId) ??
    normalizedVariants[0] ??
    null;

  const selectedWarehouse =
    warehouses.find((item) => item.id === warehouseId) ?? null;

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
            (Boolean(city) && location.warehouseCity.toLowerCase() === city))
      )
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [locations, selectedWarehouse]);

  const selectedLocation =
    activeLocations.find((item) => item.id === locationId) ?? null;

  const skuUpper = selectedVariant?.sku.toUpperCase() ?? '';

  const currentQtyByLocation = useMemo(() => {
    const map = new Map<string, number>();
    if (!skuUpper) {
      return map;
    }
    for (const location of activeLocations) {
      const line = location.products.find(
        (candidate) => candidate.sku.toUpperCase() === skuUpper
      );
      if (line && line.physical > 0) {
        map.set(location.id, line.physical);
      }
    }
    return map;
  }, [activeLocations, skuUpper]);

  const otherLocationsAssignedQty = useMemo(() => {
    let total = 0;
    for (const [id, qty] of Array.from(currentQtyByLocation.entries())) {
      if (id !== locationId) {
        total += qty;
      }
    }
    return total;
  }, [currentQtyByLocation, locationId]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const preferredVariant =
      (initialVariantId &&
        normalizedVariants.find((item) => item.id === initialVariantId)?.id) ||
      normalizedVariants[0]?.id ||
      '';
    setVariantId(preferredVariant);
    setNote('');
    void fetchLocations(true).catch(() => {
      toast.error('No se pudieron cargar las ubicaciones de bodega.');
    });
  }, [fetchLocations, initialVariantId, normalizedVariants, open]);

  useEffect(() => {
    if (!open || warehouseId || warehouses.length === 0) {
      return;
    }
    const defaultWh =
      warehouses.find((item) => item.isDefault) ?? warehouses[0];
    if (defaultWh) {
      setWarehouseId(defaultWh.id);
    }
  }, [open, warehouseId, warehouses]);

  useEffect(() => {
    if (!open) {
      return;
    }
    if (activeLocations.length === 0) {
      setLocationId('');
      return;
    }
    if (!activeLocations.some((item) => item.id === locationId)) {
      const preferred =
        activeLocations.find((item) => currentQtyByLocation.has(item.id)) ??
        activeLocations[0];
      setLocationId(preferred?.id ?? '');
    }
  }, [activeLocations, currentQtyByLocation, locationId, open]);

  useEffect(() => {
    if (!open || !selectedVariant || !locationId) {
      return;
    }
    const existingQty = currentQtyByLocation.get(locationId);
    if (existingQty !== undefined && existingQty > 0) {
      setQuantity(String(existingQty));
    } else if (selectedVariant.stock > 0) {
      setQuantity(String(selectedVariant.stock));
    } else {
      setQuantity('1');
    }
  }, [currentQtyByLocation, locationId, open, selectedVariant]);

  const parsedQuantity = Math.max(0, Math.trunc(Number(quantity) || 0));
  const canSubmit =
    Boolean(selectedVariant) &&
    Boolean(selectedWarehouse) &&
    Boolean(selectedLocation) &&
    parsedQuantity > 0 &&
    !submitting;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedVariant || !selectedWarehouse || !selectedLocation) {
      toast.error('Selecciona una bodega y una ubicación activa.');
      return;
    }
    if (parsedQuantity <= 0) {
      toast.error('Ingresa una cantidad mayor a 0.');
      return;
    }

    const mergedMap = new Map<string, number>();
    for (const location of activeLocations) {
      const existing = currentQtyByLocation.get(location.id) ?? 0;
      if (existing > 0) {
        mergedMap.set(location.id, existing);
      }
    }
    mergedMap.set(selectedLocation.id, parsedQuantity);

    const mergedLocations = Array.from(mergedMap.entries())
      .filter(([, qty]) => qty > 0)
      .map(([locId, qty]) => ({ locationId: locId, quantity: qty }));

    setSubmitting(true);
    try {
      await assignVariantToLocations(selectedVariant.sku, {
        warehouseId: selectedWarehouse.id,
        productName:
          selectedVariant.name && selectedVariant.name !== productName
            ? `${productName} - ${selectedVariant.name}`
            : productName,
        note:
          note.trim() ||
          `Asignación a ubicación ${selectedLocation.code}`,
        locations: mergedLocations,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['inventory'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
      ]);
      toast.success(
        `${selectedVariant.sku} asignado a ${selectedWarehouse.code} · ${selectedLocation.code} (${numberFormatter.format(parsedQuantity)} uds).`
      );
      onAssigned?.();
      onOpenChange(false);
    } catch (error) {
      toast.error(
        getApiErrorMessage(
          error,
          'No se pudo asignar el producto a la ubicación.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            Asignar ubicación en bodega
          </DialogTitle>
          <DialogDescription>
            Vincula <span className="font-medium text-foreground">{productName}</span> a una
            ubicación física dentro de una bodega de tu empresa.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {normalizedVariants.length > 1 ? (
            <div className="space-y-1.5">
              <Label htmlFor="assign-loc-variant">Variante</Label>
              <select
                id="assign-loc-variant"
                value={selectedVariant?.id ?? ''}
                onChange={(event) => setVariantId(event.target.value)}
                className={SELECT_CLASS}
              >
                {normalizedVariants.map((variant) => (
                  <option key={variant.id} value={variant.id}>
                    {variant.sku} · {variant.name} (Stock:{' '}
                    {numberFormatter.format(variant.stock)})
                  </option>
                ))}
              </select>
            </div>
          ) : selectedVariant ? (
            <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <ProductThumbnail
                    src={selectedVariant.imageUrl}
                    alt={selectedVariant.name || productName}
                    size="sm"
                  />
                  <div>
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {selectedVariant.sku}
                    </span>
                    <span className="mx-1.5 text-slate-400">·</span>
                    <span className="text-slate-600 dark:text-slate-300">
                      {selectedVariant.name}
                    </span>
                  </div>
                </div>
                <span className="font-medium text-slate-500 dark:text-slate-400">
                  Stock: {numberFormatter.format(selectedVariant.stock)} uds
                </span>
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="assign-loc-warehouse">Bodega</Label>
            {warehousesQuery.isLoading ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Cargando bodegas...
              </div>
            ) : warehouses.length === 0 ? (
              <div className="rounded-md border border-dashed border-amber-300 bg-amber-50/70 px-3 py-2.5 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                No hay bodegas activas en esta empresa.{' '}
                <Link
                  href="/operations/settings/warehouses"
                  onClick={() => onOpenChange(false)}
                  className="font-semibold underline"
                >
                  Crear una bodega
                </Link>
              </div>
            ) : (
              <select
                id="assign-loc-warehouse"
                value={warehouseId}
                onChange={(event) => setWarehouseId(event.target.value)}
                className={SELECT_CLASS}
              >
                {warehouses.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.code} · {warehouse.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="assign-loc-location">Ubicación en bodega</Label>
            {locationsLoading ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Cargando ubicaciones...
              </div>
            ) : !selectedWarehouse ? (
              <p className="text-xs text-muted-foreground">
                Selecciona primero una bodega.
              </p>
            ) : activeLocations.length === 0 ? (
              <div className="rounded-md border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
                Esta bodega no tiene ubicaciones activas.{' '}
                <Link
                  href={`/operations/warehouse/locations?bodega=${encodeURIComponent(selectedWarehouse.code)}`}
                  onClick={() => onOpenChange(false)}
                  className="font-semibold text-blue-600 underline dark:text-blue-400"
                >
                  Crear ubicaciones en {selectedWarehouse.code}
                </Link>
              </div>
            ) : (
              <select
                id="assign-loc-location"
                value={locationId}
                onChange={(event) => setLocationId(event.target.value)}
                className={SELECT_CLASS}
              >
                {activeLocations.map((location) => {
                  const existingQty = currentQtyByLocation.get(location.id) ?? 0;
                  return (
                    <option key={location.id} value={location.id}>
                      {location.code} · {location.name}
                      {existingQty > 0
                        ? ` (Actual: ${numberFormatter.format(existingQty)} uds)`
                        : ''}
                    </option>
                  );
                })}
              </select>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="assign-loc-qty">Cantidad en esta ubicación</Label>
            <Input
              id="assign-loc-qty"
              type="number"
              min={1}
              step={1}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              disabled={!selectedLocation}
              required
            />
            {otherLocationsAssignedQty > 0 && selectedWarehouse && (
              <p className="text-xs text-muted-foreground">
                Ya hay {numberFormatter.format(otherLocationsAssignedQty)} uds asignadas
                en otras ubicaciones de {selectedWarehouse.code} (se conservarán).
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="assign-loc-note">Nota (opcional)</Label>
            <Input
              id="assign-loc-note"
              placeholder="Ej. Ingreso inicial / reubicación de rack"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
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
              type="submit"
              disabled={!canSubmit}
              className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <MapPin className="h-4 w-4" />
              )}
              Asignar ubicación
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
