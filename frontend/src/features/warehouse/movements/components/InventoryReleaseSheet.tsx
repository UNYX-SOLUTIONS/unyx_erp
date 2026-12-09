// frontend/src/features/warehouse/movements/components/InventoryReleaseSheet.tsx

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Paperclip, Search, X } from 'lucide-react';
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
import {
  getActiveBlocks,
  getBlockedQuantity,
} from '../utils/movements-local';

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

const RELEASE_REASONS = [
  'Producto reparado',
  'Revisión completada',
  'Error de bloqueo',
  'Otro',
];

const STEP_LABELS = ['Producto', 'Liberación', 'Confirmación'];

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
    <span
      className={cn(
        'flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-gray-200 bg-gray-50 text-gray-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500',
        className
      )}
    >
      {imageUrl ? (
        <span
          role="img"
          aria-label={name}
          className="h-full w-full bg-cover bg-center"
          style={{ backgroundImage: `url("${imageUrl}")` }}
        />
      ) : (
        <span className="text-xs">—</span>
      )}
    </span>
  );
}

export function InventoryReleaseSheet({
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
  const [warehouseId, setWarehouseId] = useState('');
  const [blockId, setBlockId] = useState('');
  const [releaseQuantity, setReleaseQuantity] = useState('1');
  const [reason, setReason] = useState(RELEASE_REASONS[0]);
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
      setBlockId('');
      setReleaseQuantity('1');
      setReason(RELEASE_REASONS[0]);
      setNotes('');
      setEvidenceName(null);
    }
    wasOpenRef.current = open;
  }, [open]);

  const query = search.trim().toLowerCase();
  const results = useMemo(() => {
    if (query.length < 2) {
      return [];
    }
    return products
      .filter((product) => {
        const hasBlocks = product.variants.some(
          (variant) => getBlockedQuantity(movements, variant.sku) > 0
        );
        if (!hasBlocks) {
          return false;
        }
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
  }, [movements, products, query]);

  const allocations = selectedVariant
    ? getVariantAllocations(
        selectedVariant,
        distributions[selectedVariant.id],
        defaultWarehouseId
      )
    : [];
  const blockedByWarehouse = allocations.map((allocation) => ({
    ...allocation,
    blocked: getBlockedQuantity(movements, selectedVariant?.sku ?? '', allocation.warehouseId),
  }));
  const totalBlocked = blockedByWarehouse.reduce(
    (sum, allocation) => sum + allocation.blocked,
    0
  );
  const physical = allocations.find(
    (allocation) => allocation.warehouseId === warehouseId
  )?.quantity ?? 0;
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
  const activeBlocks = selectedVariant
    ? getActiveBlocks(movements, selectedVariant.sku, warehouseId)
    : [];
  const selectedBlock = activeBlocks.find(
    (block) => block.movement.reference === blockId
  );
  const maxRelease = selectedBlock?.remaining ?? 0;
  const quantityNumber = Number(releaseQuantity);
  const canContinue =
    Boolean(selectedVariant) &&
    Boolean(warehouse) &&
    Boolean(selectedBlock) &&
    Number.isFinite(quantityNumber) &&
    quantityNumber > 0 &&
    quantityNumber <= maxRelease;

  const selectVariant = (product: InventoryProduct, variant: InventoryVariant) => {
    setSelectedProduct(product);
    setSelectedVariant(variant);
    const variantAllocations = getVariantAllocations(
      variant,
      distributions[variant.id],
      defaultWarehouseId
    );
    const firstWithBlock = variantAllocations.find(
      (allocation) => getBlockedQuantity(movements, variant.sku, allocation.warehouseId) > 0
    );
    const targetWarehouse = firstWithBlock
      ? warehouses.find((item) => item.id === firstWithBlock.warehouseId) ?? null
      : warehouses[0] ?? null;
    if (targetWarehouse) {
      setWarehouseId(targetWarehouse.id);
      const firstBlock = getActiveBlocks(movements, variant.sku, targetWarehouse.id)[0];
      setBlockId(firstBlock?.movement.reference ?? '');
      setReleaseQuantity('1');
    } else {
      setWarehouseId('');
      setBlockId('');
    }
    setVariantProduct(null);
    setVariantChoice(null);
    setStep(1);
  };

  const changeWarehouse = (nextWarehouseId: string) => {
    setWarehouseId(nextWarehouseId);
    if (selectedVariant) {
      const firstBlock = getActiveBlocks(movements, selectedVariant.sku, nextWarehouseId)[0];
      setBlockId(firstBlock?.movement.reference ?? '');
      setReleaseQuantity('1');
    }
  };

  const handleRelease = () => {
    if (!selectedVariant || !warehouse || !selectedBlock || !canContinue) {
      toast.error('Selecciona un bloqueo y una cantidad válida a liberar.');
      return;
    }
    onRegister({
      type: 'RELEASE',
      variantId: selectedVariant.id,
      variantSku: selectedVariant.sku,
      quantity: quantityNumber,
      warehouseId: warehouse.id,
      reference: `LIB-${Date.now().toString().slice(-6)}`,
      sourceReference: selectedBlock.movement.reference,
      reason,
      locationCode:
        selectedBlock.movement.locationCode || `${warehouse.code}-01`,
      notes: `Liberación de ${selectedBlock.movement.reference}${
        notes.trim() ? ` · ${notes.trim()}` : ''
      }${evidenceName ? ` · Evidencia: ${evidenceName}` : ''}`,
      evidenceName,
      impact: {
        physicalBefore: physical,
        physicalAfter: physical,
        reservedBefore: reserved,
        reservedAfter: reserved,
        unavailableBefore: unavailable,
        unavailableAfter: Math.max(0, unavailable - quantityNumber),
        availableBefore: available,
        availableAfter: available + quantityNumber,
      },
    });
    toast.success('Unidades liberadas.');
    onOpenChange(false);
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="sm:max-w-lg">
          <SheetHeader className="border-b border-gray-100 dark:border-slate-800">
            <SheetTitle>Liberar unidades</SheetTitle>
            <SheetDescription>
              Restablece la disponibilidad de productos previamente bloqueados.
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
                        Busca y selecciona una variante con unidades bloqueadas.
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
                        No se encontraron productos con unidades bloqueadas.
                      </p>
                    )}
                    {results.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                          Resultados de búsqueda ({results.length})
                        </p>
                        {results.map((product) => {
                          const blocked = product.variants.reduce(
                            (sum, variant) =>
                              sum + getBlockedQuantity(movements, variant.sku),
                            0
                          );
                          return (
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
                                  {product.variantCount === 1 ? 'variante' : 'variantes'}{' '}
                                  <span className="font-medium text-amber-600 dark:text-amber-300">
                                    {blocked} uds. bloqueadas
                                  </span>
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
                          );
                        })}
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
                        Unidades bloqueadas por bodega
                      </p>
                      <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
                        <table className="w-full text-xs">
                          <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                            <tr>
                              <th className="px-3 py-2 text-left font-medium">Bodega</th>
                              <th className="px-3 py-2 text-right font-medium">
                                Unidades bloqueadas
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {blockedByWarehouse.map((allocation) => (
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
                                  {numberFormatter.format(allocation.blocked)}
                                </td>
                              </tr>
                            ))}
                            <tr className="border-t border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800/60">
                              <td className="px-3 py-2 font-semibold text-gray-900 dark:text-slate-100">
                                Total
                              </td>
                              <td className="px-3 py-2 text-right font-semibold text-gray-900 dark:text-slate-100">
                                {numberFormatter.format(totalBlocked)}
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
                    {warehouses
                      .filter(
                        (item) =>
                          getBlockedQuantity(movements, selectedVariant.sku, item.id) > 0
                      )
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.code}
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

                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
                    Bloqueos activos
                  </p>
                  <div className="space-y-2">
                    {activeBlocks.map((block) => (
                      <button
                        key={block.movement.reference}
                        type="button"
                        onClick={() => {
                          setBlockId(block.movement.reference);
                          setReleaseQuantity('1');
                        }}
                        className={cn(
                          'w-full rounded-md border px-3 py-2 text-left transition-colors',
                          blockId === block.movement.reference
                            ? 'border-blue-600 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-500/10'
                            : 'border-gray-200 hover:bg-gray-50 dark:border-slate-700 dark:hover:bg-slate-800/60'
                        )}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2">
                            <span
                              className={cn(
                                'flex h-4 w-4 items-center justify-center rounded-full border-2',
                                blockId === block.movement.reference
                                  ? 'border-blue-600 bg-blue-600'
                                  : 'border-gray-300 dark:border-slate-600'
                              )}
                            >
                              {blockId === block.movement.reference && (
                                <span className="h-1.5 w-1.5 rounded-full bg-white" />
                              )}
                            </span>
                            <span className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                              {block.movement.reference}
                            </span>
                          </span>
                          <span className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                            {numberFormatter.format(block.remaining)} unidades
                          </span>
                        </span>
                        <span className="mt-0.5 block text-[10px] text-gray-500 dark:text-slate-400">
                          {block.movement.reason ?? 'Bloqueo de unidades'} ·{' '}
                          {formatDate(block.movement.createdAt)} · Ubicación:{' '}
                          {block.movement.locationCode ?? `${warehouse.code}-01`}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] text-gray-500 dark:text-slate-400">
                    Cantidad a liberar
                  </p>
                  <Input
                    type="number"
                    min={1}
                    max={maxRelease}
                    value={releaseQuantity}
                    onChange={(event) => setReleaseQuantity(event.target.value)}
                    className="h-9 text-xs"
                  />
                  <p className="text-[10px] text-gray-400 dark:text-slate-500">
                    Máximo disponible para liberar: {maxRelease} unidades.
                  </p>
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] text-gray-500 dark:text-slate-400">
                    Motivo de liberación
                  </p>
                  <select
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {RELEASE_REASONS.map((item) => (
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
                    placeholder="Describe brevemente el motivo de la liberación..."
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
                  Las unidades liberadas volverán a estar disponibles para la venta. El stock
                  físico no se modificará.
                </p>
              </>
            )}

            {step === 3 && selectedVariant && warehouse && selectedBlock && (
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
                          SKU: {selectedVariant.sku} · {warehouse.code} ·{' '}
                          {selectedBlock.movement.locationCode ?? `${warehouse.code}-01`}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[9px] font-medium text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                      Liberación de {quantityNumber} unidades
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-gray-100 pt-2 text-[10px] dark:border-slate-800">
                    <p>
                      <span className="text-gray-400 dark:text-slate-500">
                        Bloqueo de origen:
                      </span>{' '}
                      {selectedBlock.movement.reference}
                    </p>
                    <p>
                      <span className="text-gray-400 dark:text-slate-500">
                        Motivo original:
                      </span>{' '}
                      {selectedBlock.movement.reason ?? 'Bloqueo de unidades'}
                    </p>
                    <p>
                      <span className="text-gray-400 dark:text-slate-500">
                        Cantidad bloqueada pendiente antes de liberar:
                      </span>{' '}
                      {selectedBlock.remaining}
                    </p>
                    <p>
                      <span className="text-gray-400 dark:text-slate-500">
                        Cantidad a liberar:
                      </span>{' '}
                      {quantityNumber}
                    </p>
                    <p>
                      <span className="text-gray-400 dark:text-slate-500">
                        Cantidad que permanecerá bloqueada:
                      </span>{' '}
                      {selectedBlock.remaining - quantityNumber}
                    </p>
                  </div>

                  <div className="mt-2 space-y-1 border-t border-gray-100 pt-2 text-[10px] dark:border-slate-800">
                    <p>
                      <span className="text-gray-400 dark:text-slate-500">
                        Motivo de liberación:
                      </span>{' '}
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
                          <th className="px-3 py-2 text-right font-medium">Cambio</th>
                          <th className="px-3 py-2 text-right font-medium">Resultante</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          { label: 'Stock físico', current: physical, change: 0, result: physical },
                          { label: 'Reservado', current: reserved, change: 0, result: reserved },
                          {
                            label: 'No disponible',
                            current: unavailable,
                            change: -quantityNumber,
                            result: Math.max(0, unavailable - quantityNumber),
                          },
                          {
                            label: 'Disponible',
                            current: available,
                            change: quantityNumber,
                            result: available + quantityNumber,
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
                            <td
                              className={cn(
                                'px-3 py-2 text-right',
                                row.change > 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : row.change < 0
                                    ? 'text-red-600 dark:text-red-400'
                                    : 'text-gray-400 dark:text-slate-500'
                              )}
                            >
                              {row.change === 0
                                ? '—'
                                : `${row.change > 0 ? '+' : ''}${row.change}`}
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

                <div className="flex items-center justify-between gap-2 rounded-md border border-gray-100 bg-gray-50/60 px-3 py-2 text-[10px] text-gray-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  <span>
                    Se registrará la liberación de {quantityNumber} unidades. El bloqueo
                    original conservará {selectedBlock.remaining - quantityNumber} unidades
                    pendientes de liberación.
                  </span>
                  <span className="rounded-full border border-gray-200 bg-white px-2 py-0.5 text-[9px] font-medium dark:border-slate-700 dark:bg-slate-900">
                    Solo ERP
                  </span>
                </div>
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
                disabled={!selectedVariant || !warehouse || totalBlocked <= 0}
                className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                Continuar a liberación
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
                onClick={handleRelease}
                disabled={!canContinue}
                className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                Liberar unidades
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
              Elige la variante con unidades bloqueadas que vas a liberar.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-80 space-y-2 overflow-y-auto">
            {variantProduct?.variants.map((variant) => {
              const variantAllocations = getVariantAllocations(
                variant,
                distributions[variant.id],
                defaultWarehouseId
              );
              const blockedLabel = variantAllocations
                .map((allocation) => {
                  const code =
                    warehouses.find((item) => item.id === allocation.warehouseId)
                      ?.code ?? allocation.warehouseId;
                  return `${code}: ${getBlockedQuantity(
                    movements,
                    variant.sku,
                    allocation.warehouseId
                  )} bloqueadas`;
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
                      {blockedLabel || 'Sin unidades bloqueadas'}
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
