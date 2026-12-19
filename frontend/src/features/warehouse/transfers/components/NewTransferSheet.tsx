// frontend/src/features/warehouse/transfers/components/NewTransferSheet.tsx

'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowDownUp,
  ArrowRight,
  Check,
  Info,
  Minus,
  Package,
  Plus,
  Search,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import { useInventoryProducts } from '@/features/warehouse/inventory/hooks/useInventoryData';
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
import { cn, getApiErrorMessage } from '@/lib/utils';
import { useTransferStore } from '../stores/transfer-store';
import type { TransferWarehouse } from '../types/transfer.types';
import {
  TRANSFER_CATALOG,
  TRANSFER_WAREHOUSES,
  findCatalogVariant,
  type TransferCatalogProduct,
  type TransferCatalogVariant,
} from '../utils/transfer-catalog';

type Step = 1 | 2 | 3;

interface CartLine {
  variantId: string;
  productName: string;
  sku: string;
  originLocation: string;
  quantity: number;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const STEP_LABELS = ['Bodegas', 'Productos', 'Confirmación'];

const TRANSFER_REASONS = [
  'Redistribución de inventario',
  'Reabastecimiento de sucursal',
  'Traslado interno',
  'Otro',
];

const numberFormatter = new Intl.NumberFormat('es-EC');

function todayIso(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function formatDateLabel(value: string): string {
  if (!value) {
    return 'Sin fecha';
  }
  const date = new Date(`${value}T12:00:00`);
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
  className,
  name,
  imageUrl,
}: {
  className?: string;
  name: string;
  imageUrl?: string | null;
}) {
  return (
    <ProductThumbnail
      src={imageUrl}
      alt={name}
      size="sm"
      className={className}
    />
  );
}

function QuantityStepper({
  value,
  onChange,
  max,
  disabled,
}: {
  value: number;
  onChange: (value: number) => void;
  max: number;
  disabled?: boolean;
}) {
  const clamp = (next: number) => {
    if (!Number.isFinite(next)) {
      return 1;
    }
    return Math.min(Math.max(1, Math.trunc(next)), Math.max(1, max));
  };
  return (
    <div
      className={cn(
        'inline-flex items-center overflow-hidden rounded-md border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900',
        disabled && 'opacity-50'
      )}
    >
      <button
        type="button"
        onClick={() => onChange(clamp(value - 1))}
        disabled={disabled || value <= 1}
        aria-label="Disminuir cantidad"
        className="flex h-8 w-8 items-center justify-center text-gray-500 hover:bg-gray-50 disabled:cursor-not-allowed dark:text-slate-400 dark:hover:bg-slate-800"
      >
        <Minus className="h-3 w-3" />
      </button>
      <input
        type="number"
        value={value}
        min={1}
        max={Math.max(1, max)}
        onChange={(event) => onChange(clamp(Number(event.target.value)))}
        disabled={disabled}
        className="h-8 w-10 border-x border-gray-200 bg-transparent text-center text-xs text-gray-800 focus:outline-none dark:border-slate-700 dark:text-slate-200 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <button
        type="button"
        onClick={() => onChange(clamp(value + 1))}
        disabled={disabled || value >= max}
        aria-label="Aumentar cantidad"
        className="flex h-8 w-8 items-center justify-center text-gray-500 hover:bg-gray-50 disabled:cursor-not-allowed dark:text-slate-400 dark:hover:bg-slate-800"
      >
        <Plus className="h-3 w-3" />
      </button>
    </div>
  );
}

function FieldLabel({
  children,
  required,
}: {
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
      {children}
      {required && <span className="ml-0.5 text-red-500">*</span>}
    </p>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
      {children}
    </p>
  );
}

function InfoNote({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

function WarehouseRoute({
  source,
  destination,
}: {
  source: TransferWarehouse;
  destination: TransferWarehouse;
}) {
  return (
    <div className="rounded-md border border-gray-100 bg-gray-50/60 px-4 py-2.5 text-center dark:border-slate-800 dark:bg-slate-800/40">
      <div className="flex items-center justify-center gap-2 text-[11px] font-semibold text-gray-800 dark:text-slate-200">
        <Store className="h-3.5 w-3.5 text-gray-500 dark:text-slate-400" />
        <span>
          {source.city} — {source.code}
        </span>
        <ArrowRight className="h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />
        <span>
          {destination.city} — {destination.code}
        </span>
        <Store className="h-3.5 w-3.5 text-gray-500 dark:text-slate-400" />
      </div>
      <p className="mt-1 text-[10px] text-gray-500 dark:text-slate-400">
        Tipo de transferencia: Interna
      </p>
    </div>
  );
}

export function NewTransferSheet({ open, onOpenChange }: Props) {
  const createTransfer = useTransferStore((state) => state.createTransfer);
  const inventoryProductsQuery = useInventoryProducts();
  const imageBySku = useMemo(() => {
    const map = new Map<string, string>();
    for (const product of inventoryProductsQuery.data ?? []) {
      for (const variant of product.variants) {
        const src = variant.imageUrl ?? product.imageUrl;
        if (src) {
          map.set(variant.sku.toUpperCase(), src);
        }
      }
    }
    return map;
  }, [inventoryProductsQuery.data]);
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState<Step>(1);
  const [sourceCode, setSourceCode] = useState('UIO');
  const [destinationCode, setDestinationCode] = useState('GYE');
  const [reason, setReason] = useState(TRANSFER_REASONS[0]);
  const [estimatedDate, setEstimatedDate] = useState(todayIso());
  const [notes, setNotes] = useState('');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [variantProduct, setVariantProduct] =
    useState<TransferCatalogProduct | null>(null);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [variantQuantity, setVariantQuantity] = useState(1);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setStep(1);
      setSourceCode('UIO');
      setDestinationCode('GYE');
      setReason(TRANSFER_REASONS[0]);
      setEstimatedDate(todayIso());
      setNotes('');
      setSearch('');
      setCart([]);
      setVariantProduct(null);
      setVariantId(null);
      setVariantQuantity(1);
    }
    wasOpenRef.current = open;
  }, [open]);

  const source =
    TRANSFER_WAREHOUSES.find((warehouse) => warehouse.code === sourceCode) ??
    TRANSFER_WAREHOUSES[0];
  const destination =
    TRANSFER_WAREHOUSES.find(
      (warehouse) => warehouse.code === destinationCode
    ) ?? TRANSFER_WAREHOUSES[1];

  const query = search.trim().toLowerCase();
  const searchResults = useMemo(() => {
    if (query.length < 2) {
      return [];
    }
    return TRANSFER_CATALOG.filter((product) =>
      [
        product.name,
        ...product.variants.flatMap((variant) => [
          variant.name,
          variant.sku,
        ]),
      ]
        .join(' ')
        .toLowerCase()
        .includes(query)
    ).slice(0, 6);
  }, [query]);

  const totalUnits = cart.reduce((sum, line) => sum + line.quantity, 0);
  const canStepOne = Boolean(
    source && destination && source.code !== destination.code
  );
  const canStepTwo = cart.length > 0;

  const originStock = (variant: TransferCatalogVariant): number =>
    variant.stockByWarehouse[sourceCode] ?? 0;
  const destinationStock = (variant: TransferCatalogVariant): number =>
    variant.stockByWarehouse[destinationCode] ?? 0;

  const selectedVariant =
    variantProduct?.variants.find((variant) => variant.id === variantId) ??
    null;
  const selectedMax = selectedVariant ? originStock(selectedVariant) : 0;

  const changeSource = (code: string) => {
    setSourceCode(code);
    if (code === destinationCode) {
      const next = TRANSFER_WAREHOUSES.find(
        (warehouse) => warehouse.code !== code
      );
      setDestinationCode(next?.code ?? '');
    }
  };

  const swapWarehouses = () => {
    setSourceCode(destinationCode);
    setDestinationCode(sourceCode);
  };

  const continueFromWarehouses = () => {
    const adjusted = cart
      .map((line) => {
        const variant = findCatalogVariant(line.variantId)?.variant;
        const max = variant?.stockByWarehouse[sourceCode] ?? 0;
        return { ...line, quantity: Math.min(line.quantity, max) };
      })
      .filter((line) => line.quantity > 0);
    if (adjusted.length !== cart.length) {
      toast.info(
        'Se quitaron productos sin disponibilidad en la bodega de origen.'
      );
    } else if (
      adjusted.some((line, index) => line.quantity !== cart[index]?.quantity)
    ) {
      toast.info(
        'Se ajustaron las cantidades según la disponibilidad de la bodega de origen.'
      );
    }
    setCart(adjusted);
    setStep(2);
  };

  const openVariantPicker = (product: TransferCatalogProduct) => {
    const firstAvailable =
      product.variants.find(
        (variant) => (variant.stockByWarehouse[sourceCode] ?? 0) > 0
      ) ?? product.variants[0];
    setVariantProduct(product);
    setVariantId(firstAvailable?.id ?? null);
    const existing = firstAvailable
      ? cart.find((line) => line.variantId === firstAvailable.id)
      : null;
    setVariantQuantity(existing?.quantity ?? 1);
  };

  const chooseVariant = (variant: TransferCatalogVariant) => {
    if (originStock(variant) <= 0) {
      return;
    }
    setVariantId(variant.id);
    const existing = cart.find((line) => line.variantId === variant.id);
    setVariantQuantity(existing?.quantity ?? 1);
  };

  const addVariant = () => {
    if (!selectedVariant || selectedMax <= 0) {
      return;
    }
    const quantity = Math.min(
      Math.max(1, variantQuantity),
      selectedMax
    );
    setCart((current) => {
      const existing = current.find(
        (line) => line.variantId === selectedVariant.id
      );
      if (existing) {
        return current.map((line) =>
          line.variantId === selectedVariant.id
            ? { ...line, quantity }
            : line
        );
      }
      return [
        ...current,
        {
          variantId: selectedVariant.id,
          productName: selectedVariant.name,
          sku: selectedVariant.sku,
          originLocation: selectedVariant.originLocation,
          quantity,
        },
      ];
    });
    setVariantProduct(null);
    setVariantId(null);
    setSearch('');
  };

  const updateCartQuantity = (variantIdToUpdate: string, quantity: number) => {
    const variant = findCatalogVariant(variantIdToUpdate)?.variant;
    const max = variant?.stockByWarehouse[sourceCode] ?? 1;
    const clamped = Math.min(Math.max(1, quantity), Math.max(1, max));
    setCart((current) =>
      current.map((line) =>
        line.variantId === variantIdToUpdate
          ? { ...line, quantity: clamped }
          : line
      )
    );
  };

  const removeLine = (variantIdToRemove: string) => {
    setCart((current) =>
      current.filter((line) => line.variantId !== variantIdToRemove)
    );
  };

  const handleCreate = async () => {
    if (submitting) return;
    if (cart.length === 0) {
      toast.error('Agrega al menos un producto para crear la transferencia.');
      return;
    }
    const invalid = cart.some((line) => {
      const variant = findCatalogVariant(line.variantId)?.variant;
      const max = variant?.stockByWarehouse[sourceCode] ?? 0;
      return line.quantity <= 0 || line.quantity > max;
    });
    if (invalid) {
      toast.error(
        'Revisa las cantidades: superan la disponibilidad de la bodega de origen.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await createTransfer({
        source,
        destination,
        requestDate: todayIso(),
        estimatedArrivalDate: estimatedDate || null,
        notes: [reason, notes.trim()].filter(Boolean).join(' · '),
        items: cart.map((line) => ({
          productName: line.productName,
          sku: line.sku,
          originLocation: line.originLocation,
          requested: line.quantity,
        })),
      });

      toast.success('Transferencia creada correctamente', {
        description: `La transferencia #${created.code} ha sido registrada y está pendiente de preparación.`,
      });
      onOpenChange(false);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'No se pudo crear la transferencia.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="sm:max-w-xl">
          <SheetHeader className="border-b border-gray-100 dark:border-slate-800">
            <SheetTitle>Nueva transferencia</SheetTitle>
            <SheetDescription>
              Solicita un traslado de inventario entre bodegas.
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
                      !done &&
                        !active &&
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
                        : done
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-gray-400 dark:text-slate-500'
                    )}
                  >
                    {label}
                  </span>
                  {index < STEP_LABELS.length - 1 && (
                    <span
                      className={cn(
                        'h-px flex-1',
                        done
                          ? 'bg-emerald-400 dark:bg-emerald-500'
                          : 'bg-gray-200 dark:bg-slate-700'
                      )}
                    />
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
            {step === 1 && (
              <>
                <SectionLabel>Información de la transferencia</SectionLabel>

                <div>
                  <FieldLabel required>Bodega de origen</FieldLabel>
                  <select
                    value={sourceCode}
                    onChange={(event) => changeSource(event.target.value)}
                    className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {TRANSFER_WAREHOUSES.map((warehouse) => (
                      <option key={warehouse.code} value={warehouse.code}>
                        {warehouse.city} — {warehouse.code}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={swapWarehouses}
                    aria-label="Intercambiar bodegas"
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-500 transition-colors hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
                  >
                    <ArrowDownUp className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div>
                  <FieldLabel required>Bodega de destino</FieldLabel>
                  <select
                    value={destinationCode}
                    onChange={(event) =>
                      setDestinationCode(event.target.value)
                    }
                    className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {TRANSFER_WAREHOUSES.map((warehouse) => (
                      <option
                        key={warehouse.code}
                        value={warehouse.code}
                        disabled={warehouse.code === sourceCode}
                      >
                        {warehouse.city} — {warehouse.code}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <FieldLabel required>Motivo de transferencia</FieldLabel>
                  <select
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {TRANSFER_REASONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <FieldLabel>Fecha estimada de traslado</FieldLabel>
                  <Input
                    type="date"
                    value={estimatedDate}
                    onChange={(event) =>
                      setEstimatedDate(event.target.value)
                    }
                    className="h-9 text-xs"
                  />
                </div>

                <div>
                  <FieldLabel>Observaciones (opcional)</FieldLabel>
                  <Textarea
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Agregar instrucciones o comentarios sobre la transferencia..."
                    rows={3}
                    maxLength={1000}
                    className="text-xs"
                  />
                </div>

                <WarehouseRoute source={source} destination={destination} />

                <InfoNote>
                  La transferencia se creará como una solicitud pendiente. La
                  salida de inventario se registrará posteriormente, durante la
                  confirmación del traslado.
                </InfoNote>
              </>
            )}

            {step === 2 && (
              <>
                <WarehouseRoute source={source} destination={destination} />

                <div className="space-y-2">
                  <SectionLabel>Productos de la transferencia</SectionLabel>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                    <Input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Buscar producto o SKU..."
                      className="h-9 pl-8 pr-8 text-xs"
                      autoComplete="off"
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch('')}
                        aria-label="Limpiar búsqueda"
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  {query.length > 0 && query.length < 2 && (
                    <p className="text-[10px] text-gray-400 dark:text-slate-500">
                      Escribe al menos 2 caracteres para buscar.
                    </p>
                  )}
                  {query.length >= 2 && searchResults.length === 0 && (
                    <p className="rounded-md border border-gray-100 bg-gray-50/60 px-3 py-5 text-center text-xs text-gray-500 dark:border-slate-800 dark:bg-slate-800/30 dark:text-slate-400">
                      No se encontraron productos.
                    </p>
                  )}
                  {searchResults.map((product) => (
                    <div
                      key={product.id}
                      className="flex items-center gap-3 rounded-md border border-gray-200 px-3 py-2.5 dark:border-slate-700"
                    >
                      <ProductThumb
                        name={product.name}
                        imageUrl={
                          product.variants
                            .map((v) => imageBySku.get(v.sku.toUpperCase()))
                            .find(Boolean) ?? null
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-gray-900 dark:text-slate-100">
                          {product.name}
                        </p>
                        <p className="text-[10px] text-gray-500 dark:text-slate-400">
                          {product.variants.length}{' '}
                          {product.variants.length === 1
                            ? 'variante'
                            : 'variantes'}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openVariantPicker(product)}
                        className="shrink-0"
                      >
                        Seleccionar variante
                      </Button>
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  <SectionLabel>
                    Productos agregados ({cart.length})
                  </SectionLabel>
                  {cart.length === 0 ? (
                    <div className="rounded-md border border-dashed border-gray-200 px-4 py-8 text-center dark:border-slate-700">
                      <Package className="mx-auto mb-2 h-5 w-5 text-gray-300 dark:text-slate-600" />
                      <p className="text-[10px] text-gray-500 dark:text-slate-400">
                        Aún no ha agregado productos a la transferencia
                      </p>
                    </div>
                  ) : (
                    cart.map((line) => {
                      const variant = findCatalogVariant(line.variantId);
                      const availableOrigin = variant
                        ? originStock(variant.variant)
                        : 0;
                      const availableDestination = variant
                        ? destinationStock(variant.variant)
                        : 0;
                      return (
                        <div
                          key={line.variantId}
                          className="rounded-md border border-gray-200 p-3 dark:border-slate-700"
                        >
                          <div className="flex items-start gap-2.5">
                            <ProductThumb
                              name={line.productName}
                              imageUrl={imageBySku.get(line.sku.toUpperCase()) ?? null}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold text-gray-900 dark:text-slate-100">
                                {line.productName}
                              </p>
                              <p className="text-[10px] text-gray-500 dark:text-slate-400">
                                SKU: {line.sku}
                              </p>
                              <p className="mt-1 text-[10px] text-gray-500 dark:text-slate-400">
                                Disponible en origen:{' '}
                                {numberFormatter.format(availableOrigin)}{' '}
                                unidades
                              </p>
                              <p className="text-[10px] text-gray-500 dark:text-slate-400">
                                Disponible en destino:{' '}
                                {numberFormatter.format(availableDestination)}{' '}
                                unidades
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeLine(line.variantId)}
                              aria-label={`Quitar ${line.productName}`}
                              className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <div className="mt-3 flex items-center justify-between gap-2">
                            <span className="text-[10px] text-gray-500 dark:text-slate-400">
                              Cantidad a transferir:
                            </span>
                            <div className="flex items-center gap-2">
                              <QuantityStepper
                                value={line.quantity}
                                onChange={(value) =>
                                  updateCartQuantity(
                                    line.variantId,
                                    value
                                  )
                                }
                                max={Math.max(1, availableOrigin)}
                              />
                              <span className="text-[10px] text-gray-500 dark:text-slate-400">
                                unidades
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {cart.length > 0 && (
                  <div className="rounded-md border border-gray-200 px-3 py-2.5 text-[10px] dark:border-slate-700">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 dark:text-slate-400">
                        Variantes seleccionadas:
                      </span>
                      <span className="font-semibold text-gray-800 dark:text-slate-200">
                        {cart.length}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-gray-500 dark:text-slate-400">
                        Total de unidades a transferir:
                      </span>
                      <span className="font-semibold text-gray-800 dark:text-slate-200">
                        {numberFormatter.format(totalUnits)}
                      </span>
                    </div>
                  </div>
                )}

                <InfoNote>
                  Solo se pueden transferir unidades disponibles en la bodega
                  de origen. Las unidades reservadas para pedidos o bloqueadas
                  no están disponibles para esta operación.
                </InfoNote>
              </>
            )}

            {step === 3 && (
              <>
                <SectionLabel>Información de la transferencia</SectionLabel>
                <div className="rounded-md border border-gray-200 p-3 dark:border-slate-700">
                  <div className="flex items-center justify-center gap-2 text-[11px] font-semibold text-gray-800 dark:text-slate-200">
                    <Store className="h-3.5 w-3.5 text-gray-500 dark:text-slate-400" />
                    <span>
                      {source.city} — {source.code}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />
                    <span>
                      {destination.city} — {destination.code}
                    </span>
                    <Store className="h-3.5 w-3.5 text-gray-500 dark:text-slate-400" />
                  </div>
                  <div className="mt-2 space-y-1 border-t border-gray-100 pt-2 text-[10px] dark:border-slate-800">
                    {[
                      { label: 'Tipo de transferencia:', value: 'Interna' },
                      { label: 'Motivo:', value: reason },
                      {
                        label: 'Fecha estimada de traslado:',
                        value: formatDateLabel(estimatedDate),
                      },
                      {
                        label: 'Observaciones:',
                        value: notes.trim() || 'Sin observaciones',
                      },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="flex items-start justify-between gap-4"
                      >
                        <span className="text-gray-500 dark:text-slate-400">
                          {row.label}
                        </span>
                        <span className="text-right text-gray-700 dark:text-slate-300">
                          {row.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <SectionLabel>Productos de la transferencia</SectionLabel>
                  <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
                    <table className="w-full text-[10px]">
                      <thead className="bg-gray-50 uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                        <tr>
                          <th className="px-3 py-2 text-left font-medium">
                            Producto
                          </th>
                          <th className="px-3 py-2 text-right font-medium">
                            Disponible en origen
                          </th>
                          <th className="px-3 py-2 text-right font-medium">
                            Cantidad solicitada
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {cart.map((line) => {
                          const variant = findCatalogVariant(line.variantId);
                          const available = variant
                            ? originStock(variant.variant)
                            : 0;
                          return (
                            <tr
                              key={line.variantId}
                              className="border-t border-gray-100 dark:border-slate-800"
                            >
                              <td className="px-3 py-2">
                                <div className="flex items-center gap-2">
                                  <ProductThumb
                                    name={line.productName}
                                    imageUrl={imageBySku.get(line.sku.toUpperCase()) ?? null}
                                    className="h-7 w-7"
                                  />
                                  <div>
                                    <p className="text-[10px] font-semibold text-gray-800 dark:text-slate-200">
                                      {line.productName}
                                    </p>
                                    <p className="text-[9px] text-gray-400 dark:text-slate-500">
                                      SKU: {line.sku}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-3 py-2 text-right text-gray-600 dark:text-slate-300">
                                {available} disponibles
                              </td>
                              <td className="px-3 py-2 text-right font-semibold text-gray-800 dark:text-slate-200">
                                {line.quantity} solicitadas
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    <div className="flex items-center justify-between border-t border-gray-200 bg-gray-50/60 px-3 py-2 text-[10px] text-gray-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
                      <span>Variantes seleccionadas: {cart.length}</span>
                      <span>
                        Total de unidades solicitadas:{' '}
                        <strong className="font-semibold">
                          {numberFormatter.format(totalUnits)}
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <SectionLabel>Resumen de la operación</SectionLabel>
                  <div className="space-y-1 rounded-md border border-gray-200 px-3 py-2.5 text-[10px] dark:border-slate-700">
                    {[
                      {
                        label: 'Estado inicial:',
                        value: (
                          <span className="font-medium text-amber-600 dark:text-amber-300">
                            Pendiente
                          </span>
                        ),
                      },
                      {
                        label: 'Movimiento de salida:',
                        value: 'Pendiente de preparación y despacho',
                      },
                      {
                        label: 'Guía de remisión:',
                        value: 'Pendiente de generación',
                      },
                      {
                        label: 'Documento de ingreso:',
                        value: 'Pendiente de recepción',
                      },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="flex items-start justify-between gap-4"
                      >
                        <span className="text-gray-500 dark:text-slate-400">
                          {row.label}
                        </span>
                        <span className="text-right text-gray-700 dark:text-slate-300">
                          {row.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <InfoNote>
                  Al crear la transferencia se registrará una solicitud
                  pendiente. La salida de inventario y la generación de los
                  documentos correspondientes se realizarán durante las
                  siguientes etapas del proceso.
                </InfoNote>
              </>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-gray-100 px-6 py-3 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (step === 1) {
                  onOpenChange(false);
                } else {
                  setStep((step - 1) as Step);
                }
              }}
            >
              {step === 1 ? 'Cancelar' : 'Atrás'}
            </Button>

            {step === 1 && (
              <Button
                type="button"
                size="sm"
                onClick={continueFromWarehouses}
                disabled={!canStepOne}
                className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                Continuar
              </Button>
            )}
            {step === 2 && (
              <Button
                type="button"
                size="sm"
                onClick={() => setStep(3)}
                disabled={!canStepTwo}
                className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                Continuar
              </Button>
            )}
            {step === 3 && (
              <Button
                type="button"
                size="sm"
                onClick={() => void handleCreate()}
                disabled={submitting}
                className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                {submitting ? 'Creando...' : 'Crear transferencia'}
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
            setVariantId(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-base">Seleccionar variante</DialogTitle>
            <DialogDescription className="text-xs">
              Producto: {variantProduct?.name ?? ''}
            </DialogDescription>
          </DialogHeader>

          <div className="overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
            <table className="w-full text-[10px]">
              <thead className="bg-gray-50 uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="w-8 px-2 py-2" />
                  <th className="px-2 py-2 text-left font-medium">Variante</th>
                  <th className="px-2 py-2 text-left font-medium">SKU</th>
                  <th className="px-2 py-2 text-right font-medium">
                    Disponible en {source.code}
                  </th>
                  <th className="px-2 py-2 text-right font-medium">
                    Disponible en {destination.code}
                  </th>
                </tr>
              </thead>
              <tbody>
                {variantProduct?.variants.map((variant) => {
                  const origin = originStock(variant);
                  const destinationAvailable = destinationStock(variant);
                  const disabled = origin <= 0;
                  const selected = variant.id === variantId;
                  return (
                    <tr
                      key={variant.id}
                      onClick={() => chooseVariant(variant)}
                      aria-disabled={disabled}
                      className={cn(
                        'border-t border-gray-100 dark:border-slate-800',
                        disabled
                          ? 'cursor-not-allowed opacity-40'
                          : 'cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-800/60',
                        selected &&
                          'bg-blue-50/40 dark:bg-blue-500/10'
                      )}
                    >
                      <td className="px-2 py-2">
                        <span
                          className={cn(
                            'flex h-3.5 w-3.5 items-center justify-center rounded-full border-2',
                            selected
                              ? 'border-blue-600 bg-blue-600'
                              : 'border-gray-300 dark:border-slate-600'
                          )}
                        >
                          {selected && (
                            <span className="h-1.5 w-1.5 rounded-full bg-white" />
                          )}
                        </span>
                      </td>
                      <td className="px-2 py-2">
                        <div className="flex items-center gap-2">
                          <ProductThumb
                            name={variant.name}
                            imageUrl={imageBySku.get(variant.sku.toUpperCase()) ?? null}
                            className="h-7 w-7"
                          />
                          <span
                            className={cn(
                              'text-[10px]',
                              selected
                                ? 'font-semibold text-blue-700 dark:text-blue-300'
                                : 'text-gray-800 dark:text-slate-200'
                            )}
                          >
                            {variant.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-2 py-2 text-gray-500 dark:text-slate-400">
                        {variant.sku}
                      </td>
                      <td className="px-2 py-2 text-right text-gray-700 dark:text-slate-300">
                        {origin}
                      </td>
                      <td className="px-2 py-2 text-right text-gray-700 dark:text-slate-300">
                        {destinationAvailable}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-gray-500 dark:text-slate-400">
                Cantidad a transferir:
              </span>
              <QuantityStepper
                value={variantQuantity}
                onChange={setVariantQuantity}
                max={Math.max(1, selectedMax)}
                disabled={!selectedVariant || selectedMax <= 0}
              />
            </div>
            <p className="text-[10px] text-gray-500 dark:text-slate-400">
              Máximo disponible para transferir:{' '}
              {numberFormatter.format(selectedMax)} unidades
            </p>
          </div>

          <DialogFooter className="gap-2 sm:space-x-0">
            <Button
              variant="outline"
              onClick={() => {
                setVariantProduct(null);
                setVariantId(null);
              }}
            >
              Cancelar
            </Button>
            <Button
              onClick={addVariant}
              disabled={!selectedVariant || selectedMax <= 0}
              className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              Agregar producto
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
