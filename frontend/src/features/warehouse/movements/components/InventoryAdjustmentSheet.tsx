// frontend/src/features/warehouse/movements/components/InventoryAdjustmentSheet.tsx

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Paperclip,
  Search,
  X,
} from 'lucide-react';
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
import { useLocationStore } from '@/features/warehouse/locations/stores/location-store';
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
import { getBlockedQuantity } from '../utils/movements-local';

type Step = 1 | 2 | 3;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  products: InventoryProduct[];
  warehouses: Warehouse[];
  distributions: Record<string, Record<string, number>>;
  unavailable?: Record<string, Record<string, number>>;
  defaultWarehouseId: string | null;
  reservedBySku: Record<string, number>;
  movements?: InventoryMovement[];
  initialProduct?: InventoryProduct | null;
  initialVariant?: InventoryVariant | null;
  onRegister: (
    input: Omit<InventoryMovement, 'id' | 'responsible' | 'createdAt'> & {
      responsible?: string;
    }
  ) => InventoryMovement;
}

const EMPTY_MOVEMENTS: InventoryMovement[] = [];
const EMPTY_UNAVAILABLE: Record<string, Record<string, number>> = {};

const numberFormatter = new Intl.NumberFormat('es-EC');

const REASONS = [
  'Diferencia de conteo',
  'Producto dañado',
  'Error de registro',
  'Otro',
];

const STEP_LABELS = ['Producto', 'Ajuste', 'Confirmación'];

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

export function InventoryAdjustmentSheet({
  open,
  onOpenChange,
  products,
  warehouses,
  distributions,
  unavailable = EMPTY_UNAVAILABLE,
  defaultWarehouseId,
  reservedBySku,
  movements = EMPTY_MOVEMENTS,
  initialProduct = null,
  initialVariant = null,
  onRegister,
}: Props) {
  const [step, setStep] = useState<Step>(1);
  const [search, setSearch] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<InventoryProduct | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<InventoryVariant | null>(null);
  const [variantProduct, setVariantProduct] = useState<InventoryProduct | null>(null);
  const [variantChoice, setVariantChoice] = useState<string | null>(null);
  const [warehouseId, setWarehouseId] = useState('');
  const [locationCode, setLocationCode] = useState('');
  const [actualQuantity, setActualQuantity] = useState('');
  const [reason, setReason] = useState(REASONS[0]);
  const [notes, setNotes] = useState('');
  const [evidenceName, setEvidenceName] = useState<string | null>(null);
  const storeLocations = useLocationStore((state) => state.locations);
  const fetchLocations = useLocationStore((state) => state.fetchLocations);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const wasOpenRef = useRef(false);

  const computeWarehouseMetrics = (
    variant: InventoryVariant,
    targetWarehouseId: string,
    ctx: {
      distributions: Record<string, Record<string, number>>;
      unavailable: Record<string, Record<string, number>>;
      defaultWarehouseId: string | null;
      reservedBySku: Record<string, number>;
      movements: InventoryMovement[];
    }
  ) => {
    const variantDist = ctx.distributions[variant.id] ?? ctx.distributions[variant.sku];
    const variantAllocations = getVariantAllocations(
      variant,
      variantDist,
      ctx.defaultWarehouseId
    );
    const totalAllocated = variantAllocations.reduce(
      (sum, allocation) => sum + allocation.quantity,
      0
    );
    const isUsingGlobalProductStock =
      totalAllocated === 0 && variant.physicalStock > 0;
    const selectedAlloc = variantAllocations.find(
      (allocation) => allocation.warehouseId === targetWarehouseId
    );
    const selectedAllocIdx = variantAllocations.findIndex(
      (allocation) => allocation.warehouseId === targetWarehouseId
    );
    const reservedShares = allocateReservedProportionally(
      ctx.reservedBySku[variant.sku] ?? 0,
      variantAllocations
    );
    const warehousePhysical = selectedAlloc
      ? selectedAlloc.quantity
      : isUsingGlobalProductStock
        ? variant.physicalStock
        : 0;
    const warehouseReserved =
      selectedAllocIdx >= 0
        ? (reservedShares[selectedAllocIdx] ?? 0)
        : isUsingGlobalProductStock
          ? (ctx.reservedBySku[variant.sku] ?? 0)
          : 0;
    const dbUnavail =
      ctx.unavailable[variant.id]?.[targetWarehouseId] ??
      ctx.unavailable[variant.sku]?.[targetWarehouseId] ??
      0;
    const movUnavail = getBlockedQuantity(
      ctx.movements,
      variant.sku,
      targetWarehouseId
    );
    let warehouseUnavailable = Math.max(dbUnavail, movUnavail);
    if (isUsingGlobalProductStock && warehouseUnavailable === 0) {
      warehouseUnavailable = getBlockedQuantity(ctx.movements, variant.sku);
    }
    const warehouseAvailable = Math.max(
      0,
      warehousePhysical - warehouseReserved - warehouseUnavailable
    );

    return {
      variantAllocations,
      totalAllocated,
      isUsingGlobalProductStock,
      warehousePhysical,
      warehouseReserved,
      warehouseUnavailable,
      warehouseAvailable,
    };
  };

  const latestRef = useRef({
    warehouses,
    distributions,
    unavailable,
    defaultWarehouseId,
    reservedBySku,
    movements,
    initialProduct,
    initialVariant,
  });
  latestRef.current = {
    warehouses,
    distributions,
    unavailable,
    defaultWarehouseId,
    reservedBySku,
    movements,
    initialProduct,
    initialVariant,
  };

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const latest = latestRef.current;
      setSearch('');
      setVariantProduct(null);
      setVariantChoice(null);
      setLocationCode('');
      setReason(REASONS[0]);
      setNotes('');
      setEvidenceName(null);
      void fetchLocations(true).catch(() => undefined);

      if (latest.initialProduct && latest.initialVariant) {
        const initVariant = latest.initialVariant;
        const initDist =
          latest.distributions[initVariant.id] ??
          latest.distributions[initVariant.sku];
        const initAllocations = getVariantAllocations(
          initVariant,
          initDist,
          latest.defaultWarehouseId
        );
        const firstAllocation = initAllocations[0];
        const targetWarehouse =
          (firstAllocation
            ? latest.warehouses.find(
                (item) => item.id === firstAllocation.warehouseId
              )
            : null) ??
          latest.warehouses.find(
            (item) => item.id === latest.defaultWarehouseId
          ) ??
          latest.warehouses[0] ??
          null;
        const targetWarehouseId =
          targetWarehouse?.id ?? firstAllocation?.warehouseId ?? '';
        const metrics = computeWarehouseMetrics(
          initVariant,
          targetWarehouseId,
          latest
        );
        setSelectedProduct(latest.initialProduct);
        setSelectedVariant(initVariant);
        setWarehouseId(targetWarehouseId);
        setActualQuantity(String(metrics.warehousePhysical));
        setStep(2);
      } else {
        setStep(1);
        setSelectedProduct(null);
        setSelectedVariant(null);
        setWarehouseId('');
        setActualQuantity('');
      }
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

  const warehouseMetrics = selectedVariant
    ? computeWarehouseMetrics(selectedVariant, warehouseId, {
        distributions,
        unavailable,
        defaultWarehouseId,
        reservedBySku,
        movements,
      })
    : {
        variantAllocations: [],
        totalAllocated: 0,
        isUsingGlobalProductStock: false,
        warehousePhysical: 0,
        warehouseReserved: 0,
        warehouseUnavailable: 0,
        warehouseAvailable: 0,
      };
  const {
    variantAllocations: allocations,
    totalAllocated,
    isUsingGlobalProductStock,
    warehousePhysical,
  } = warehouseMetrics;

  const warehouse = warehouses.find((item) => item.id === warehouseId) ?? null;

  const warehouseOptions = useMemo(() => {
    const qtyByWarehouse = new Map(
      allocations.map((allocation) => [allocation.warehouseId, allocation.quantity])
    );
    const seen = new Set<string>();
    const options: Array<{ id: string; label: string }> = [];

    for (const item of warehouses) {
      seen.add(item.id);
      const qty = qtyByWarehouse.get(item.id) ?? 0;
      options.push({
        id: item.id,
        label: `${item.code} — ${item.name}${
          qty > 0 ? ` (${numberFormatter.format(qty)} uds)` : ''
        }`,
      });
    }

    for (const allocation of allocations) {
      if (seen.has(allocation.warehouseId)) continue;
      seen.add(allocation.warehouseId);
      options.push({
        id: allocation.warehouseId,
        label: `${allocation.warehouseId}${
          allocation.quantity > 0
            ? ` (${numberFormatter.format(allocation.quantity)} uds)`
            : ''
        }`,
      });
    }

    return options;
  }, [allocations, warehouses]);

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
            (cityLower.length > 0 &&
              loc.warehouseCity.trim().toLowerCase() === cityLower))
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
          physical: locPhysical,
          reserved: locReserved,
          unavailable: locUnavailable,
          available: locAvailable,
        };
      })
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [selectedVariant?.sku, storeLocations, warehouse]);

  const selectedLocationObj = locationCode
    ? warehouseLocations.find((loc) => loc.code === locationCode) ?? null
    : null;

  const registeredQuantity = selectedLocationObj
    ? selectedLocationObj.physical
    : warehouseMetrics.warehousePhysical;
  const reservedQuantity = selectedLocationObj
    ? selectedLocationObj.reserved
    : warehouseMetrics.warehouseReserved;
  const unavailableQuantity = selectedLocationObj
    ? selectedLocationObj.unavailable
    : warehouseMetrics.warehouseUnavailable;
  const availableQuantity = selectedLocationObj
    ? selectedLocationObj.available
    : warehouseMetrics.warehouseAvailable;

  const actualNumber = Number(actualQuantity);
  const difference =
    Number.isFinite(actualNumber) && actualQuantity !== ''
      ? actualNumber - registeredQuantity
      : 0;
  const canContinue =
    Boolean(selectedVariant) &&
    Boolean(warehouseId) &&
    Number.isFinite(actualNumber) &&
    actualQuantity !== '' &&
    difference !== 0;

  const selectVariant = (product: InventoryProduct, variant: InventoryVariant) => {
    setSelectedProduct(product);
    setSelectedVariant(variant);
    const variantAllocations = getVariantAllocations(
      variant,
      distributions[variant.id] ?? distributions[variant.sku],
      defaultWarehouseId
    );
    const firstAllocation = variantAllocations[0];
    const targetWarehouse =
      (firstAllocation
        ? warehouses.find((item) => item.id === firstAllocation.warehouseId)
        : null) ??
      warehouses.find((item) => item.id === defaultWarehouseId) ??
      warehouses[0] ??
      null;
    if (targetWarehouse) {
      const metrics = computeWarehouseMetrics(variant, targetWarehouse.id, {
        distributions,
        unavailable,
        defaultWarehouseId,
        reservedBySku,
        movements,
      });
      setWarehouseId(targetWarehouse.id);
      setLocationCode('');
      setActualQuantity(String(metrics.warehousePhysical));
    } else {
      setWarehouseId('');
      setLocationCode('');
      setActualQuantity('0');
    }
    setVariantProduct(null);
    setVariantChoice(null);
    setStep(1);
  };

  const changeWarehouse = (nextWarehouseId: string) => {
    setWarehouseId(nextWarehouseId);
    setLocationCode('');
    if (selectedVariant) {
      const metrics = computeWarehouseMetrics(selectedVariant, nextWarehouseId, {
        distributions,
        unavailable,
        defaultWarehouseId,
        reservedBySku,
        movements,
      });
      setActualQuantity(String(metrics.warehousePhysical));
    } else {
      setActualQuantity('0');
    }
  };

  const changeLocation = (nextLocationCode: string) => {
    setLocationCode(nextLocationCode);
    if (!nextLocationCode) {
      setActualQuantity(String(warehousePhysical));
      return;
    }
    const targetLocation = warehouseLocations.find(
      (loc) => loc.code === nextLocationCode
    );
    setActualQuantity(String(targetLocation?.physical ?? 0));
  };

  const handleRegister = () => {
    if (!selectedVariant || !warehouse || !canContinue) {
      toast.error('Completa el ajuste antes de registrarlo.');
      return;
    }
    onRegister({
      type: 'ADJUSTMENT',
      variantId: selectedVariant.id,
      variantSku: selectedVariant.sku,
      productSku: selectedProduct?.sku ?? '',
      productName: selectedProduct?.name ?? selectedVariant.name,
      variantName: selectedVariant.name,
      imageUrl: selectedVariant.imageUrl ?? selectedProduct?.imageUrl ?? null,
      category: selectedProduct?.line ?? selectedProduct?.category ?? null,
      quantity: difference,
      warehouseId: warehouse.id,
      reference: `AJU-${Date.now().toString().slice(-6)}`,
      notes: `${reason}${notes.trim() ? ` · ${notes.trim()}` : ''}${
        evidenceName ? ` · Evidencia: ${evidenceName}` : ''
      }`,
      reason,
      locationCode: locationCode || null,
      evidenceName,
      impact: {
        physicalBefore: registeredQuantity,
        physicalAfter: registeredQuantity + difference,
        reservedBefore: reservedQuantity,
        reservedAfter: reservedQuantity,
        unavailableBefore: unavailableQuantity,
        unavailableAfter: unavailableQuantity,
        availableBefore: availableQuantity,
        availableAfter: Math.max(0, availableQuantity + difference),
      },
    });
    toast.success('Ajuste de inventario registrado.');
    onOpenChange(false);
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="sm:max-w-lg">
          <SheetHeader className="border-b border-gray-100 dark:border-slate-800">
            <SheetTitle>Ajuste de inventario</SheetTitle>
            <SheetDescription>
              Selecciona una variante, registra el ajuste y confirma el movimiento de
              inventario.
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
                      done &&
                        'border-emerald-500 bg-emerald-500 text-white',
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
                        Busca por nombre o SKU y selecciona la variante que deseas ajustar.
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
                    <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                      Producto seleccionado
                    </p>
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
                          setSelectedProduct(selectedVariant
                            ? products.find((product) =>
                                product.variants.some(
                                  (variant) => variant.id === selectedVariant.id
                                )
                              ) ?? null
                            : null);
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
                    {warehouseOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {isUsingGlobalProductStock && (
                    <p className="rounded-md border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-[10px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                      Esta variante tiene{' '}
                      <strong>
                        {numberFormatter.format(selectedVariant.physicalStock)} uds
                      </strong>{' '}
                      en el catálogo sin bodega asignada. Al confirmar el ajuste se
                      registrará el stock resultante en {warehouse.code} —{' '}
                      {warehouse.name}.
                    </p>
                  )}
                  {!isUsingGlobalProductStock &&
                    totalAllocated > 0 &&
                    warehousePhysical === 0 && (
                      <p className="rounded-md border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                        Esta bodega tiene 0 unidades registradas (stock en otras
                        bodegas: {numberFormatter.format(totalAllocated)} uds).
                      </p>
                    )}
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {[
                    { label: 'Stock físico', value: registeredQuantity },
                    { label: 'Reservado', value: reservedQuantity },
                    { label: 'No disponible', value: unavailableQuantity },
                    { label: 'Disponible', value: availableQuantity },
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

                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
                    Ubicación física
                  </p>
                  <select
                    value={locationCode}
                    onChange={(event) => changeLocation(event.target.value)}
                    className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <option value="">Sin ubicación específica</option>
                    {warehouseLocations.map((loc) => (
                      <option key={loc.id} value={loc.code}>
                        {loc.code} · {loc.name}
                        {loc.physical > 0
                          ? ` (${numberFormatter.format(loc.physical)} uds)`
                          : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <p className="text-[10px] text-gray-500 dark:text-slate-400">
                      Cantidad registrada
                    </p>
                    <div className="flex h-9 items-center rounded-md border border-gray-200 bg-gray-50 px-2.5 text-xs text-gray-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                      {numberFormatter.format(registeredQuantity)} unidades
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] text-gray-500 dark:text-slate-400">
                      Cantidad física real
                    </p>
                    <Input
                      type="number"
                      min={0}
                      value={actualQuantity}
                      onChange={(event) => setActualQuantity(event.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] text-gray-500 dark:text-slate-400">
                      Diferencia
                    </p>
                    <div
                      className={cn(
                        'flex h-9 items-center rounded-md border px-2.5 text-xs font-semibold',
                        difference > 0
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                          : difference < 0
                            ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300'
                            : 'border-gray-200 bg-gray-50 text-gray-400 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-500'
                      )}
                    >
                      {difference > 0 ? '+' : ''}
                      {numberFormatter.format(difference)} unidades
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] text-gray-500 dark:text-slate-400">
                    Motivo del ajuste
                  </p>
                  <select
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {REASONS.map((item) => (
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
                    placeholder="Describe brevemente el hallazgo o detalle del conteo..."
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

                {difference === 0 && (
                  <p className="text-[10px] text-amber-700 dark:text-amber-300">
                    La cantidad física real debe ser distinta a la registrada para generar un ajuste.
                  </p>
                )}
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
                          SKU: {selectedVariant.sku} · {warehouse.code} — {warehouse.name}{' '}
                          · {locationCode || 'Sin ubicación específica'}
                        </p>
                      </div>
                    </div>
                    <span
                      className={cn(
                        'rounded-full border px-2 py-0.5 text-[9px] font-medium',
                        difference > 0
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                          : 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300'
                      )}
                    >
                      {difference > 0 ? 'Ajuste positivo' : 'Ajuste negativo'} (
                      {difference > 0 ? '+' : ''}
                      {difference})
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 text-[10px]">
                    <div>
                      <p className="text-gray-400 dark:text-slate-500">Cantidad registrada</p>
                      <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                        {numberFormatter.format(registeredQuantity)}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-400 dark:text-slate-500">
                        Cantidad física real
                      </p>
                      <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                        {numberFormatter.format(actualNumber)}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-400 dark:text-slate-500">Diferencia</p>
                      <p className="mt-0.5 font-semibold text-gray-900 dark:text-slate-100">
                        {difference > 0 ? '+' : ''}
                        {difference}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1 border-t border-gray-100 pt-2 text-[10px] dark:border-slate-800">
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
                    Impacto en el inventario de {warehouse.code}
                  </p>
                  <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
                    <table className="w-full text-[10px]">
                      <thead className="bg-gray-50 uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                        <tr>
                          <th className="px-3 py-2 text-left font-medium">Concepto</th>
                          <th className="px-3 py-2 text-right font-medium">Actual</th>
                          <th className="px-3 py-2 text-right font-medium">Ajuste</th>
                          <th className="px-3 py-2 text-right font-medium">Resultante</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          {
                            label: 'Stock físico',
                            current: registeredQuantity,
                            adjustment: difference,
                            result: registeredQuantity + difference,
                          },
                          {
                            label: 'Reservado',
                            current: reservedQuantity,
                            adjustment: 0,
                            result: reservedQuantity,
                          },
                          {
                            label: 'No disponible',
                            current: unavailableQuantity,
                            adjustment: 0,
                            result: unavailableQuantity,
                          },
                          {
                            label: 'Disponible',
                            current: availableQuantity,
                            adjustment: difference,
                            result: Math.max(0, availableQuantity + difference),
                          },
                        ].map((row) => (
                          <tr
                            key={row.label}
                            className="border-t border-gray-100 dark:border-slate-800"
                          >
                            <td className="px-3 py-2 text-gray-600 dark:text-slate-300">
                              {row.label}
                            </td>
                            <td className="px-3 py-2 text-right text-gray-500 dark:text-slate-400">
                              {numberFormatter.format(row.current)}
                            </td>
                            <td className="px-3 py-2 text-right text-gray-500 dark:text-slate-400">
                              {row.adjustment === 0
                                ? '—'
                                : `${row.adjustment > 0 ? '+' : ''}${row.adjustment}`}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-gray-900 dark:text-slate-100">
                              {numberFormatter.format(row.result)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <p className="rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                  El ajuste se registrará en la base de datos del ERP y se
                  sincronizará con Contífico (ING / EGR).
                </p>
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
                Continuar a ajuste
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
                onClick={handleRegister}
                disabled={!canContinue}
                className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                Registrar ajuste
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
            <DialogDescription>
              Elige la variante que vas a ajustar.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-80 space-y-2 overflow-y-auto">
            {variantProduct?.variants.map((variant) => {
              const variantAllocations = getVariantAllocations(
                variant,
                distributions[variant.id] ?? distributions[variant.sku],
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
              const fallbackStockLabel =
                variant.physicalStock > 0
                  ? `Stock en catálogo: ${numberFormatter.format(
                      variant.physicalStock
                    )} uds (sin bodega asignada)`
                  : 'Sin stock asignado';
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
                      {stockLabel || fallbackStockLabel}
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
