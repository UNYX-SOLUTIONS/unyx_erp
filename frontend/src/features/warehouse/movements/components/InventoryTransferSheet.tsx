// frontend/src/features/warehouse/movements/components/InventoryTransferSheet.tsx

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Paperclip, Search, X } from 'lucide-react';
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import type { Warehouse } from '@/features/warehouses/types/warehouse-types';
import { cn } from '@/lib/utils';
import type {
  InventoryMovement,
  InventoryProduct,
  InventoryVariant,
} from '@/features/warehouse/inventory/types/inventory.types';
import {
  allocateReservedProportionally,
  getVariantAllocations,
} from '@/features/warehouse/inventory/utils/inventory-local';
import { useLocationStore } from '@/features/warehouse/locations/stores/location-store';
import { getBlockedQuantity } from '../utils/movements-local';

type Step = 1 | 2 | 3;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  products: InventoryProduct[];
  warehouses: Warehouse[];
  distributions: Record<string, Record<string, number>>;
  defaultWarehouseId: string | null;
  reservedBySku: Record<string, number>;
  movements: InventoryMovement[];
  onRegister: (
    input: Omit<InventoryMovement, 'id' | 'responsible' | 'createdAt'> & {
      responsible?: string;
    }
  ) => InventoryMovement;
}

const numberFormatter = new Intl.NumberFormat('es-EC');

const TRANSFER_REASONS = [
  'Organización de bodega',
  'Optimización de espacio',
  'Consolidación',
  'Otro',
];

const STEP_LABELS = ['Producto', 'Reubicación', 'Confirmación'];

function ProductThumb({
  imageUrl,
  name,
  className,
}: {
  imageUrl: string | null;
  name: string;
  className?: string;
}) {
  return (
    <ProductThumbnail
      src={imageUrl}
      alt={name}
      className={cn('h-10 w-10', className)}
    />
  );
}

export function InventoryTransferSheet({
  open,
  onOpenChange,
  products,
  warehouses,
  distributions,
  defaultWarehouseId,
  reservedBySku,
  movements,
  onRegister,
}: Props) {
  const [step, setStep] = useState<Step>(1);
  const [search, setSearch] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<InventoryProduct | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<InventoryVariant | null>(null);
  const [variantProduct, setVariantProduct] = useState<InventoryProduct | null>(null);
  const [variantChoice, setVariantChoice] = useState<string | null>(null);
  const storeLocations = useLocationStore((state) => state.locations);
  const fetchLocations = useLocationStore((state) => state.fetchLocations);
  const [warehouseId, setWarehouseId] = useState('');
  const [originCode, setOriginCode] = useState('');
  const [destinationCode, setDestinationCode] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState(TRANSFER_REASONS[0]);
  const [notes, setNotes] = useState('');
  const [evidenceName, setEvidenceName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setStep(1);
      setSearch('');
      setSelectedProduct(null);
      setSelectedVariant(null);
      setVariantProduct(null);
      setVariantChoice(null);
      setWarehouseId('');
      setOriginCode('');
      setDestinationCode('');
      setQuantity('1');
      setReason(TRANSFER_REASONS[0]);
      setNotes('');
      setEvidenceName(null);
      void fetchLocations(true).catch(() => undefined);
    }
    wasOpenRef.current = open;
  }, [fetchLocations, open]);

  const query = search.trim().toLowerCase();
  const results = useMemo(() => {
    if (query.length < 2) {
      return [];
    }
    return products
      .filter((product) => {
        const haystack = [
          product.name,
          product.sku,
          ...product.variants.flatMap((variant) => [variant.name, variant.sku]),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(query);
      })
      .slice(0, 8);
  }, [products, query]);

  const allocations = selectedVariant
    ? getVariantAllocations(
        selectedVariant,
        distributions[selectedVariant.id] ?? distributions[selectedVariant.sku],
        defaultWarehouseId
      )
    : [];
  const selectedAllocation = allocations.find(
    (allocation) => allocation.warehouseId === warehouseId
  );
  const physical = selectedAllocation?.quantity ?? 0;
  const reservedShares = allocateReservedProportionally(
    selectedVariant ? reservedBySku[selectedVariant.sku] ?? 0 : 0,
    allocations
  );
  const selectedIndex = allocations.findIndex(
    (allocation) => allocation.warehouseId === warehouseId
  );
  const reserved = selectedIndex >= 0 ? reservedShares[selectedIndex] ?? 0 : 0;
  const unavailable = selectedVariant
    ? getBlockedQuantity(movements, selectedVariant.sku, warehouseId)
    : 0;
  const available = Math.max(0, physical - reserved - unavailable);
  const warehouse = warehouses.find((item) => item.id === warehouseId) ?? null;

  const warehouseLocations = useMemo(() => {
    if (!warehouse) return [];
    const codeUpper = warehouse.code.toUpperCase();
    const cityLower = (warehouse.city ?? '').trim().toLowerCase();
    const skuUpper = selectedVariant?.sku.toUpperCase() ?? '';
    return storeLocations
      .filter(
        (loc) =>
          loc.status === 'ACTIVE' &&
          (loc.warehouseCode.toUpperCase() === codeUpper ||
            (cityLower.length > 0 && loc.warehouseCity.trim().toLowerCase() === cityLower))
      )
      .map((loc) => {
        const line = skuUpper
          ? loc.products.find((p) => p.sku.toUpperCase() === skuUpper)
          : undefined;
        const locPhysical = line?.physical ?? 0;
        const locReserved = line?.reserved ?? 0;
        const locUnavailable = line?.unavailable ?? 0;
        const locAvailable =
          typeof line?.available === 'number'
            ? line.available
            : Math.max(0, locPhysical - locReserved - locUnavailable);
        return {
          id: loc.id,
          code: loc.code,
          name: loc.name,
          description: [loc.zone, loc.name].filter(Boolean).join(' · ') || 'Ubicación física',
          physical: locPhysical,
          reserved: locReserved,
          unavailable: locUnavailable,
          available: locAvailable,
        };
      })
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [selectedVariant?.sku, storeLocations, warehouse]);

  const positiveLocations = useMemo(
    () => warehouseLocations.filter((loc) => loc.physical > 0),
    [warehouseLocations]
  );

  useEffect(() => {
    if (!warehouse || !selectedVariant) return;
    if (
      !originCode ||
      !positiveLocations.some((loc) => loc.code === originCode)
    ) {
      const nextOrigin = positiveLocations[0]?.code ?? '';
      setOriginCode(nextOrigin);
      const nextDest =
        warehouseLocations.find((loc) => loc.code !== nextOrigin)?.code ?? '';
      setDestinationCode(nextDest);
    } else if (
      !destinationCode ||
      destinationCode === originCode ||
      !warehouseLocations.some((loc) => loc.code === destinationCode)
    ) {
      setDestinationCode(
        warehouseLocations.find((loc) => loc.code !== originCode)?.code ?? ''
      );
    }
  }, [destinationCode, originCode, positiveLocations, selectedVariant, warehouse, warehouseLocations]);

  const originLocation =
    warehouseLocations.find((loc) => loc.code === originCode) ?? null;
  const destinationLocation =
    warehouseLocations.find((loc) => loc.code === destinationCode) ?? null;
  const originPhysical = originLocation?.physical ?? 0;
  const originAvailable = originLocation?.available ?? 0;
  const destinationPhysical = destinationLocation?.physical ?? 0;
  const quantityNumber = Number(quantity);
  const canContinue =
    Boolean(selectedVariant) &&
    Boolean(warehouse) &&
    Boolean(originLocation) &&
    Boolean(destinationLocation) &&
    originLocation?.id !== destinationLocation?.id &&
    Number.isFinite(quantityNumber) &&
    quantityNumber > 0 &&
    quantityNumber <= originAvailable;

  const locationDescription = (code: string) =>
    warehouseLocations.find((loc) => loc.code === code)?.description ?? 'Ubicación física';

  const selectVariant = (product: InventoryProduct, variant: InventoryVariant) => {
    setSelectedProduct(product);
    setSelectedVariant(variant);
    const variantAllocations = getVariantAllocations(
      variant,
      distributions[variant.id] ?? distributions[variant.sku],
      defaultWarehouseId
    );
    const allocatedWarehouse = variantAllocations[0]
      ? warehouses.find(
          (item) => item.id === variantAllocations[0].warehouseId
        )
      : undefined;
    const targetWarehouse = allocatedWarehouse ?? warehouses[0] ?? null;
    if (targetWarehouse) {
      setWarehouseId(targetWarehouse.id);
    } else {
      setWarehouseId('');
    }
    setOriginCode('');
    setDestinationCode('');
    setQuantity('1');
    setVariantProduct(null);
    setVariantChoice(null);
    setStep(1);
  };

  const changeWarehouse = (nextWarehouseId: string) => {
    const nextWarehouse = warehouses.find((item) => item.id === nextWarehouseId);
    if (!selectedVariant || !nextWarehouse) {
      return;
    }
    setWarehouseId(nextWarehouseId);
    setOriginCode('');
    setDestinationCode('');
    setQuantity('1');
  };

  const handleTransfer = () => {
    if (
      !selectedVariant ||
      !warehouse ||
      !originLocation ||
      !destinationLocation ||
      !canContinue
    ) {
      toast.error('Completa la reubicación antes de registrarla.');
      return;
    }
    onRegister({
      type: 'TRANSFER',
      variantId: selectedVariant.id,
      variantSku: selectedVariant.sku,
      productSku: selectedProduct?.sku ?? '',
      productName: selectedProduct?.name ?? selectedVariant.name,
      variantName: selectedVariant.name,
      imageUrl: selectedVariant.imageUrl ?? selectedProduct?.imageUrl ?? null,
      category: selectedProduct?.line ?? selectedProduct?.category ?? null,
      quantity: quantityNumber,
      warehouseId: warehouse.id,
      reference: `REU-${Date.now().toString().slice(-6)}`,
      reason,
      locationCode: destinationLocation.code,
      originLocationId: originLocation.id,
      destinationLocationId: destinationLocation.id,
      originLocationCode: originLocation.code,
      destinationLocationCode: destinationLocation.code,
      notes: `${originLocation.code} → ${destinationLocation.code}${
        notes.trim() ? ` · ${notes.trim()}` : ''
      }${evidenceName ? ` · Evidencia: ${evidenceName}` : ''}`,
      evidenceName,
      impact: {
        physicalBefore: physical,
        physicalAfter: physical,
        reservedBefore: reserved,
        reservedAfter: reserved,
        unavailableBefore: unavailable,
        unavailableAfter: unavailable,
        availableBefore: available,
        availableAfter: available,
      },
    });
    toast.success('Unidades reubicadas.');
    onOpenChange(false);
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="sm:max-w-lg">
          <SheetHeader className="border-b border-gray-100 dark:border-slate-800">
            <SheetTitle>Reubicar unidades</SheetTitle>
            <SheetDescription>
              Traslada productos entre ubicaciones físicas de una misma bodega.
            </SheetDescription>
          </SheetHeader>

          <div className="flex items-center gap-2 border-b border-gray-100 px-6 py-3 dark:border-slate-800">
            {STEP_LABELS.map((label, index) => {
              const number = (index + 1) as Step;
              const active = step === number;
              const done = step > number;
              return (
                <div key={label} className="flex flex-1 items-center gap-2">
                  <span
                    className={cn(
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[9px] font-semibold',
                      done && 'border-emerald-500 bg-emerald-500 text-white',
                      active && 'border-blue-600 bg-blue-600 text-white',
                      !done && !active &&
                        'border-gray-300 bg-white text-gray-400 dark:border-slate-600 dark:bg-slate-900'
                    )}
                  >
                    {done ? <Check className="h-3 w-3" /> : number}
                  </span>
                  <span
                    className={cn(
                      'text-[10px] font-medium',
                      active
                        ? 'text-blue-700 dark:text-blue-300'
                        : 'text-gray-400 dark:text-slate-500'
                    )}
                  >
                    {label}
                  </span>
                  {index < STEP_LABELS.length - 1 && (
                    <span className="h-px flex-1 bg-gray-200 dark:bg-slate-700" />
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
            {step === 1 && (
              <>
                {!selectedVariant ? (
                  <section className="space-y-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                        Buscar producto
                      </p>
                      <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                        Busca por nombre o SKU y selecciona la variante que deseas reubicar.
                      </p>
                    </div>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                      <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Buscar producto o SKU..."
                        className="pl-9 pr-9"
                        autoComplete="off"
                      />
                      {search && (
                        <button
                          type="button"
                          onClick={() => setSearch('')}
                          aria-label="Limpiar búsqueda"
                          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    {query.length > 0 && query.length < 2 && (
                      <p className="text-[10px] text-gray-400 dark:text-slate-500">
                        Escribe al menos 2 caracteres para buscar.
                      </p>
                    )}
                    {query.length >= 2 && results.length === 0 && (
                      <p className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-6 text-center text-xs text-gray-500 dark:border-slate-800 dark:bg-slate-800/30 dark:text-slate-400">
                        No se encontraron productos.
                      </p>
                    )}
                    {results.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                          Resultados de búsqueda ({results.length})
                        </p>
                        {results.map((product) => (
                          <div
                            key={product.id}
                            className="flex items-center gap-3 rounded-md border border-gray-200 px-3 py-2.5 dark:border-slate-700"
                          >
                            <ProductThumb imageUrl={product.imageUrl} name={product.name} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold text-gray-900 dark:text-slate-100">
                                {product.name}
                              </p>
                              <p className="text-[10px] text-gray-500 dark:text-slate-400">
                                SKU principal: {product.sku} ·{' '}
                                {product.line ?? product.category ?? 'Sin categoría'}
                              </p>
                              <p className="text-[9px] text-gray-400 dark:text-slate-500">
                                {product.variantCount}{' '}
                                {product.variantCount === 1 ? 'variante' : 'variantes'}
                              </p>
                            </div>
                            <Button
                              size="sm"
                              onClick={() => {
                                setSelectedProduct(product);
                                setVariantProduct(product);
                                setVariantChoice(null);
                              }}
                              className="shrink-0 gap-1 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
                            >
                              Seleccionar variante
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                ) : (
                  <section className="space-y-3">
                    <div className="flex items-center gap-3 rounded-md border border-gray-200 px-3 py-3 dark:border-slate-700">
                      <ProductThumb
                        imageUrl={selectedVariant.imageUrl ?? selectedProduct?.imageUrl ?? null}
                        name={selectedVariant.name}
                        className="h-11 w-11"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-gray-900 dark:text-slate-100">
                          {selectedVariant.name}
                        </p>
                        <p className="text-[10px] text-gray-500 dark:text-slate-400">
                          SKU: {selectedVariant.sku} ·{' '}
                          {selectedProduct?.line ??
                            selectedProduct?.category ??
                            'Sin categoría'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setVariantProduct(
                            products.find((product) =>
                              product.variants.some(
                                (variant) => variant.id === selectedVariant.id
                              )
                            ) ?? null
                          );
                          setVariantChoice(selectedVariant.id);
                          setSelectedVariant(null);
                        }}
                        className="text-[10px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        Cambiar
                      </button>
                    </div>

                    <div>
                      <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                        Existencias físicas por bodega
                      </p>
                      <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
                        <table className="w-full text-xs">
                          <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                            <tr>
                              <th className="px-3 py-2 text-left font-medium">Bodega</th>
                              <th className="px-3 py-2 text-right font-medium">
                                Stock físico
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {allocations.map((allocation) => (
                              <tr
                                key={allocation.warehouseId}
                                className="border-t border-gray-100 dark:border-slate-800"
                              >
                                <td className="px-3 py-2 text-gray-700 dark:text-slate-300">
                                  {warehouses.find(
                                    (item) => item.id === allocation.warehouseId
                                  )?.name ?? allocation.warehouseId}
                                </td>
                                <td className="px-3 py-2 text-right font-medium text-gray-900 dark:text-slate-100">
                                  {numberFormatter.format(allocation.quantity)}
                                </td>
                              </tr>
                            ))}
                            <tr className="border-t border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800/60">
                              <td className="px-3 py-2 font-semibold text-gray-900 dark:text-slate-100">
                                Total
                              </td>
                              <td className="px-3 py-2 text-right font-semibold text-gray-900 dark:text-slate-100">
                                {numberFormatter.format(
                                  allocations.reduce(
                                    (sum, allocation) => sum + allocation.quantity,
                                    0
                                  )
                                )}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </section>
                )}
              </>
            )}

            {step === 2 && selectedVariant && warehouse && (
              <>
                <section className="flex items-center gap-3 rounded-md border border-gray-200 px-3 py-2.5 dark:border-slate-700">
                  <ProductThumb
                    imageUrl={selectedVariant.imageUrl ?? selectedProduct?.imageUrl ?? null}
                    name={selectedVariant.name}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-gray-900 dark:text-slate-100">
                      {selectedVariant.name}
                    </p>
                    <p className="text-[10px] text-gray-500 dark:text-slate-400">
                      SKU: {selectedVariant.sku} ·{' '}
                      {selectedProduct?.line ?? selectedProduct?.category ?? 'Sin categoría'}
                    </p>
                  </div>
                </section>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
                    Bodega
                  </p>
                  <select
                    value={warehouseId}
                    onChange={(event) => changeWarehouse(event.target.value)}
                    className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {(allocations.length > 0
                      ? allocations.map((allocation) => {
                          const found = warehouses.find(
                            (item) => item.id === allocation.warehouseId
                          );
                          return {
                            id: allocation.warehouseId,
                            label: found
                              ? `${found.code} — ${found.name}`
                              : allocation.warehouseId,
                          };
                        })
                      : warehouses.map((item) => ({
                          id: item.id,
                          label: `${item.code} — ${item.name}`,
                        }))
                    ).map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {[
                    { label: 'Stock físico', value: physical },
                    { label: 'Reservado', value: reserved },
                    { label: 'No disponible', value: unavailable },
                    { label: 'Disponible', value: available },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-md border border-gray-100 bg-gray-50/60 px-2 py-2 dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <p className="text-[8px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                        {stat.label}
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-gray-900 dark:text-slate-100">
                        {numberFormatter.format(stat.value)}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                    Ubicaciones
                  </p>
                  {warehouseLocations.length < 2 ? (
                    <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                      Esta bodega necesita al menos 2 ubicaciones activas registradas
                      en base de datos para realizar una reubicación.
                    </p>
                  ) : positiveLocations.length === 0 ? (
                    <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                      Esta variante aún no tiene unidades ubicadas en{' '}
                      {warehouse.code}. Asigna una ubicación primero desde
                      Inventario o Productos.
                    </p>
                  ) : (
                    <>
                      <div className="space-y-1">
                        <p className="text-[10px] text-gray-500 dark:text-slate-400">
                          Ubicación de origen
                        </p>
                        <select
                          value={originCode}
                          onChange={(event) => setOriginCode(event.target.value)}
                          className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          {positiveLocations.map((loc) => (
                            <option key={loc.id} value={loc.code}>
                              {loc.code} · {loc.description}
                            </option>
                          ))}
                        </select>
                        <p className="text-[10px] text-gray-400 dark:text-slate-500">
                          {originCode} · {locationDescription(originCode)}. Stock físico:{' '}
                          {numberFormatter.format(originPhysical)} unidades · Disponible para
                          reubicar: {numberFormatter.format(originAvailable)} unidades.
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-[10px] text-gray-500 dark:text-slate-400">
                          Ubicación de destino
                        </p>
                        <select
                          value={destinationCode}
                          onChange={(event) => setDestinationCode(event.target.value)}
                          className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          {warehouseLocations
                            .filter((loc) => loc.code !== originCode)
                            .map((loc) => (
                              <option key={loc.id} value={loc.code}>
                                {loc.code} · {loc.description}
                              </option>
                            ))}
                        </select>
                        <p className="text-[10px] text-gray-400 dark:text-slate-500">
                          {destinationCode} · {locationDescription(destinationCode)}. Stock
                          físico actual: {numberFormatter.format(destinationPhysical)}{' '}
                          unidades.
                        </p>
                      </div>
                    </>
                  )}
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] text-gray-500 dark:text-slate-400">
                    Cantidad a reubicar
                  </p>
                  <Input
                    type="number"
                    min={1}
                    max={originAvailable}
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                    className="h-9 text-xs"
                  />
                  <p className="text-[10px] text-gray-400 dark:text-slate-500">
                    Máximo disponible para reubicar: {originAvailable} unidades.
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] text-gray-500 dark:text-slate-400">
                    Motivo de reubicación
                  </p>
                  <select
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {TRANSFER_REASONS.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] text-gray-500 dark:text-slate-400">
                    Observaciones
                  </p>
                  <Textarea
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Describe brevemente el motivo de la reubicación..."
                    rows={3}
                    maxLength={1000}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-gray-100 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-gray-500 hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-400"
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                    Adjuntar evidencia (fotografía o documento)
                  </button>
                  {evidenceName && (
                    <span className="truncate text-[10px] text-gray-500 dark:text-slate-400">
                      {evidenceName}
                    </span>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    className="hidden"
                    onChange={(event) => {
                      setEvidenceName(event.target.files?.[0]?.name ?? null);
                      event.target.value = '';
                    }}
                  />
                </div>

                <p className="rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                  Esta operación únicamente modifica la ubicación física de las unidades
                  dentro de la bodega.
                </p>
              </>
            )}

            {step === 3 && selectedVariant && warehouse && (
              <>
                <section className="rounded-md border border-gray-200 p-3 dark:border-slate-700">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <ProductThumb
                        imageUrl={selectedVariant.imageUrl ?? selectedProduct?.imageUrl ?? null}
                        name={selectedVariant.name}
                      />
                      <div>
                        <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                          {selectedVariant.name}
                        </p>
                        <p className="text-[10px] text-gray-500 dark:text-slate-400">
                          SKU: {selectedVariant.sku} · {warehouse.code}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[9px] font-medium text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                      Reubicación de {quantityNumber} unidades
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-gray-100 pt-2 text-[10px] dark:border-slate-800">
                    <div className="rounded-md border border-gray-100 px-2 py-1.5 dark:border-slate-800">
                      <p className="text-gray-400 dark:text-slate-500">Origen</p>
                      <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                        {originCode}
                      </p>
                      <p className="text-[9px] text-gray-400 dark:text-slate-500">
                        {locationDescription(originCode)}
                      </p>
                    </div>
                    <div className="rounded-md border border-gray-100 px-2 py-1.5 dark:border-slate-800">
                      <p className="text-gray-400 dark:text-slate-500">Destino</p>
                      <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                        {destinationCode}
                      </p>
                      <p className="text-[9px] text-gray-400 dark:text-slate-500">
                        {locationDescription(destinationCode)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2 space-y-1 border-t border-gray-100 pt-2 text-[10px] dark:border-slate-800">
                    <p>
                      <span className="text-gray-400 dark:text-slate-500">Motivo:</span>{' '}
                      {reason}
                    </p>
                    {notes && (
                      <p>
                        <span className="text-gray-400 dark:text-slate-500">
                          Observaciones:
                        </span>{' '}
                        {notes}
                      </p>
                    )}
                    {evidenceName && (
                      <p className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400">
                        <Paperclip className="h-3 w-3" />
                        {evidenceName}
                      </p>
                    )}
                  </div>
                </section>

                <section>
                  <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                    Impacto en las ubicaciones
                  </p>
                  <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
                    <table className="w-full text-[10px]">
                      <thead className="bg-gray-50 uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                        <tr>
                          <th className="px-3 py-2 text-left font-medium">Ubicación</th>
                          <th className="px-3 py-2 text-right font-medium">Actual</th>
                          <th className="px-3 py-2 text-right font-medium">Cambio</th>
                          <th className="px-3 py-2 text-right font-medium">Resultante</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          {
                            code: originCode,
                            current: originPhysical,
                            change: -quantityNumber,
                            result: originPhysical - quantityNumber,
                          },
                          {
                            code: destinationCode,
                            current: destinationPhysical,
                            change: quantityNumber,
                            result: destinationPhysical + quantityNumber,
                          },
                        ].map((row) => (
                          <tr
                            key={row.code}
                            className="border-t border-gray-100 dark:border-slate-800"
                          >
                            <td className="px-3 py-2 text-gray-600 dark:text-slate-300">
                              {row.code}
                            </td>
                            <td className="px-3 py-2 text-right text-gray-500 dark:text-slate-400">
                              {numberFormatter.format(row.current)}
                            </td>
                            <td
                              className={cn(
                                'px-3 py-2 text-right',
                                row.change > 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-red-600 dark:text-red-400'
                              )}
                            >
                              {row.change > 0 ? '+' : ''}
                              {row.change}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-gray-900 dark:text-slate-100">
                              {numberFormatter.format(row.result)}
                            </td>
                          </tr>
                        ))}
                        <tr className="border-t border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800/60">
                          <td className="px-3 py-2 font-semibold text-gray-900 dark:text-slate-100">
                            Total de ambas ubicaciones
                          </td>
                          <td className="px-3 py-2 text-right text-gray-600 dark:text-slate-300">
                            {numberFormatter.format(originPhysical + destinationPhysical)}
                          </td>
                          <td className="px-3 py-2 text-right text-gray-400 dark:text-slate-500">
                            —
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-gray-900 dark:text-slate-100">
                            {numberFormatter.format(originPhysical + destinationPhysical)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </section>

                <section>
                  <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                    Inventario total de la bodega
                  </p>
                  <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
                    <table className="w-full text-[10px]">
                      <thead className="bg-gray-50 uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                        <tr>
                          <th className="px-3 py-2 text-left font-medium">Concepto</th>
                          <th className="px-3 py-2 text-right font-medium">Actual</th>
                          <th className="px-3 py-2 text-right font-medium">Resultante</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          { label: 'Stock físico', value: physical },
                          { label: 'Reservado', value: reserved },
                          { label: 'No disponible', value: unavailable },
                          { label: 'Disponible', value: available },
                        ].map((row) => (
                          <tr
                            key={row.label}
                            className="border-t border-gray-100 dark:border-slate-800"
                          >
                            <td className="px-3 py-2 text-gray-600 dark:text-slate-300">
                              {row.label}
                            </td>
                            <td className="px-3 py-2 text-right text-gray-500 dark:text-slate-400">
                              {numberFormatter.format(row.value)}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-gray-900 dark:text-slate-100">
                              {numberFormatter.format(row.value)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-gray-100 px-6 py-3 dark:border-slate-800">
            <div>
              {step > 1 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setStep((step - 1) as Step)}
                  className="gap-1.5"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Anterior
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onOpenChange(false)}
                >
                  Cancelar
                </Button>
              )}
            </div>
            {step === 1 && (
              <Button
                type="button"
                size="sm"
                onClick={() => setStep(2)}
                disabled={!selectedVariant || !warehouse}
                className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                Continuar a reubicación
              </Button>
            )}
            {step === 2 && (
              <Button
                type="button"
                size="sm"
                onClick={() => setStep(3)}
                disabled={!canContinue}
                className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                Continuar a confirmación
              </Button>
            )}
            {step === 3 && (
              <Button
                type="button"
                size="sm"
                onClick={handleTransfer}
                disabled={!canContinue}
                className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                Reubicar unidades
              </Button>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <Dialog
        open={Boolean(variantProduct)}
        onOpenChange={(next) => {
          if (!next) {
            setVariantProduct(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Seleccionar variante — {variantProduct?.name ?? ''}
            </DialogTitle>
            <DialogDescription>Elige la variante que vas a reubicar.</DialogDescription>
          </DialogHeader>

          <div className="max-h-80 space-y-2 overflow-y-auto">
            {variantProduct?.variants.map((variant) => {
              const variantAllocations = getVariantAllocations(
                variant,
                distributions[variant.id],
                defaultWarehouseId
              );
              const stockLabel = variantAllocations
                .map((allocation) => {
                  const code =
                    warehouses.find((item) => item.id === allocation.warehouseId)
                      ?.code ?? allocation.warehouseId;
                  return `${code}: ${allocation.quantity}`;
                })
                .join(' · ');
              return (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => setVariantChoice(variant.id)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-md border px-3 py-3 text-left transition-colors',
                    variantChoice === variant.id
                      ? 'border-blue-600 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-500/10'
                      : 'border-gray-200 hover:bg-gray-50 dark:border-slate-700 dark:hover:bg-slate-800/60'
                  )}
                >
                  <span
                    className={cn(
                      'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2',
                      variantChoice === variant.id
                        ? 'border-blue-600 bg-blue-600'
                        : 'border-gray-300 dark:border-slate-600'
                    )}
                  >
                    {variantChoice === variant.id && (
                      <span className="h-1.5 w-1.5 rounded-full bg-white" />
                    )}
                  </span>
                  <ProductThumb imageUrl={variant.imageUrl} name={variant.name} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                      {variant.name}
                    </p>
                    <p className="text-[10px] text-gray-500 dark:text-slate-400">
                      SKU: {variant.sku}
                    </p>
                    <p className="text-[9px] text-gray-400 dark:text-slate-500">
                      {stockLabel || 'Sin stock asignado'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <DialogFooter className="gap-2 sm:space-x-0">
            <Button variant="outline" onClick={() => setVariantProduct(null)}>
              Cancelar
            </Button>
            <Button
              onClick={() => {
                const variant = variantProduct?.variants.find(
                  (item) => item.id === variantChoice
                );
                if (variant && variantProduct) {
                  selectVariant(variantProduct, variant);
                }
              }}
              disabled={!variantChoice}
              className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              Seleccionar variante
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
