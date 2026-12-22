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
import {
  useInventoryLocalState,
  useInventoryProducts,
  useInventoryWarehouses,
} from '@/features/warehouse/inventory/hooks/useInventoryData';
import type {
  InventoryProduct,
  InventoryVariant,
} from '@/features/warehouse/inventory/types/inventory.types';
import { getVariantAllocations } from '@/features/warehouse/inventory/utils/inventory-local';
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
import type { TransferWarehouse, WarehouseTransfer } from '../types/transfer.types';

type Step = 1 | 2 | 3;

interface CartLine {
  variantId: string;
  productName: string;
  sku: string;
  originLocation: string;
  quantity: number;
  imageUrl?: string | null;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingTransfer?: WarehouseTransfer | null;
  onSaved?: (transfer: WarehouseTransfer) => void;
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
  return <ProductThumbnail src={imageUrl} alt={name} size="sm" className={className} />;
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
        className="h-8 w-12 border-x border-gray-200 bg-transparent text-center text-xs text-gray-800 focus:outline-none dark:border-slate-700 dark:text-slate-200 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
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

function FieldLabel({ children, required }: { children: ReactNode; required?: boolean }) {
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
      <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold text-gray-800 dark:text-slate-200">
        <Store className="h-3.5 w-3.5 text-gray-500 dark:text-slate-400" />
        <span>
          {source.code} — {source.name}
        </span>
        <ArrowRight className="h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />
        <span>
          {destination.code} — {destination.name}
        </span>
        <Store className="h-3.5 w-3.5 text-gray-500 dark:text-slate-400" />
      </div>
      <p className="mt-1 text-[10px] text-gray-500 dark:text-slate-400">
        Tipo de transferencia: Interna · Sincronizada con ERP y Contífico
      </p>
    </div>
  );
}

export function NewTransferSheet({ open, onOpenChange, editingTransfer = null, onSaved }: Props) {
  const createTransfer = useTransferStore((state) => state.createTransfer);
  const updateTransfer = useTransferStore((state) => state.updateTransfer);
  const { warehouses, defaultWarehouse } = useInventoryWarehouses();
  const inventoryProductsQuery = useInventoryProducts();
  const local = useInventoryLocalState();

  const isEditMode = Boolean(editingTransfer);
  const products = useMemo(
    () => inventoryProductsQuery.data ?? [],
    [inventoryProductsQuery.data]
  );

  const transferWarehouses = useMemo<TransferWarehouse[]>(
    () =>
      warehouses.map((wh) => ({
        code: wh.code,
        city: wh.city || wh.name,
        name: wh.name,
        responsible: wh.responsibleUser
          ? `${wh.responsibleUser.firstName} ${wh.responsibleUser.lastName}`.trim()
          : 'Sin asignar',
      })),
    [warehouses]
  );

  const warehouseByCode = useMemo(
    () => new Map(warehouses.map((wh) => [wh.code, wh])),
    [warehouses]
  );

  const variantBySku = useMemo(() => {
    const map = new Map<string, { product: InventoryProduct; variant: InventoryVariant }>();
    for (const product of products) {
      for (const variant of product.variants) {
        map.set(variant.sku.toUpperCase(), { product, variant });
      }
    }
    return map;
  }, [products]);

  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState<Step>(1);
  const [sourceCode, setSourceCode] = useState('');
  const [destinationCode, setDestinationCode] = useState('');
  const [reason, setReason] = useState(TRANSFER_REASONS[0]);
  const [estimatedDate, setEstimatedDate] = useState(todayIso());
  const [notes, setNotes] = useState('');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [variantProduct, setVariantProduct] = useState<InventoryProduct | null>(null);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [variantQuantity, setVariantQuantity] = useState(1);
  const wasOpenRef = useRef(false);

  const latestRef = useRef({ transferWarehouses, editingTransfer });
  latestRef.current = { transferWarehouses, editingTransfer };

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const { transferWarehouses: whs, editingTransfer: edit } = latestRef.current;
      setStep(1);
      setSearch('');
      setVariantProduct(null);
      setVariantId(null);
      setVariantQuantity(1);

      if (edit) {
        setSourceCode(edit.source.code);
        setDestinationCode(edit.destination.code);
        const parts = (edit.notes || '').split(' · ');
        const matchedReason = TRANSFER_REASONS.find((r) => r === parts[0]);
        if (matchedReason) {
          setReason(matchedReason);
          setNotes(parts.slice(1).join(' · '));
        } else {
          setReason(TRANSFER_REASONS[0]);
          setNotes(edit.notes || '');
        }
        setEstimatedDate(edit.estimatedArrivalDate || todayIso());
        setCart(
          edit.items.map((item) => ({
            variantId: item.id || item.sku,
            productName: item.productName,
            sku: item.sku,
            originLocation: item.originLocation || '',
            quantity: Math.max(1, Math.trunc(item.requested)),
            imageUrl: item.imageUrl,
          }))
        );
      } else {
        setSourceCode(whs[0]?.code ?? '');
        setDestinationCode(whs[1]?.code ?? '');
        setReason(TRANSFER_REASONS[0]);
        setEstimatedDate(todayIso());
        setNotes('');
        setCart([]);
      }
    }
    wasOpenRef.current = open;
  }, [open]);

  // Asegura selección inicial cuando las bodegas terminan de cargar
  useEffect(() => {
    if (!open || isEditMode) return;
    if (!sourceCode && transferWarehouses[0]) {
      setSourceCode(transferWarehouses[0].code);
    }
    if (!destinationCode && transferWarehouses.length > 1) {
      const alt = transferWarehouses.find((wh) => wh.code !== (sourceCode || transferWarehouses[0]?.code));
      if (alt) setDestinationCode(alt.code);
    }
  }, [destinationCode, isEditMode, open, sourceCode, transferWarehouses]);

  const source: TransferWarehouse | null =
    transferWarehouses.find((wh) => wh.code === sourceCode) ??
    editingTransfer?.source ??
    transferWarehouses[0] ??
    null;
  const destination: TransferWarehouse | null =
    transferWarehouses.find((wh) => wh.code === destinationCode) ??
    editingTransfer?.destination ??
    transferWarehouses.find((wh) => wh.code !== source?.code) ??
    null;

  const getStockForWarehouseCode = (variant: InventoryVariant, code: string): number => {
    const wh = warehouseByCode.get(code);
    if (!wh) return 0;
    const allocations = getVariantAllocations(
      variant,
      local.distributions[variant.id] ?? local.distributions[variant.sku],
      defaultWarehouse?.id ?? null
    );
    const alloc = allocations.find((item) => item.warehouseId === wh.id);
    if (alloc) {
      return alloc.quantity;
    }
    const totalAllocated = allocations.reduce((sum, item) => sum + item.quantity, 0);
    // Si la variante tiene stock en catálogo sin bodega asignada, permitimos seleccionarlo
    if (totalAllocated === 0 && variant.physicalStock > 0) {
      return variant.physicalStock;
    }
    return 0;
  };

  const query = search.trim().toLowerCase();
  const searchResults = useMemo(() => {
    if (query.length < 2) {
      return [];
    }
    return products
      .filter((product) =>
        [
          product.name,
          product.sku,
          ...product.variants.flatMap((variant) => [variant.name, variant.sku]),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(query)
      )
      .slice(0, 8);
  }, [products, query]);

  const totalUnits = cart.reduce((sum, line) => sum + line.quantity, 0);
  const canStepOne = Boolean(source && destination && source.code !== destination.code);
  const canStepTwo = cart.length > 0;

  const selectedVariant =
    variantProduct?.variants.find((variant) => variant.id === variantId) ?? null;
  const selectedMax = selectedVariant && source
    ? Math.max(1, getStockForWarehouseCode(selectedVariant, source.code))
    : 9999;

  const changeSource = (code: string) => {
    setSourceCode(code);
    if (code === destinationCode) {
      const next = transferWarehouses.find((warehouse) => warehouse.code !== code);
      setDestinationCode(next?.code ?? '');
    }
  };

  const swapWarehouses = () => {
    setSourceCode(destinationCode);
    setDestinationCode(sourceCode);
  };

  const openVariantPicker = (product: InventoryProduct) => {
    const firstWithStock = source
      ? product.variants.find((variant) => getStockForWarehouseCode(variant, source.code) > 0)
      : null;
    const first = firstWithStock ?? product.variants[0] ?? null;
    setVariantProduct(product);
    setVariantId(first?.id ?? null);
    const existing = first
      ? cart.find((line) => line.sku.toUpperCase() === first.sku.toUpperCase())
      : null;
    setVariantQuantity(existing?.quantity ?? 1);
  };

  const chooseVariant = (variant: InventoryVariant) => {
    setVariantId(variant.id);
    const existing = cart.find((line) => line.sku.toUpperCase() === variant.sku.toUpperCase());
    setVariantQuantity(existing?.quantity ?? 1);
  };

  const addVariant = () => {
    if (!selectedVariant) {
      return;
    }
    const quantity = Math.max(1, Math.trunc(variantQuantity));
    setCart((current) => {
      const existing = current.find(
        (line) => line.sku.toUpperCase() === selectedVariant.sku.toUpperCase()
      );
      if (existing) {
        return current.map((line) =>
          line.sku.toUpperCase() === selectedVariant.sku.toUpperCase()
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
          originLocation: '',
          quantity,
          imageUrl: selectedVariant.imageUrl ?? variantProduct?.imageUrl ?? null,
        },
      ];
    });
    setVariantProduct(null);
    setVariantId(null);
    setSearch('');
  };

  const updateCartQuantity = (skuToUpdate: string, quantity: number) => {
    const clamped = Math.max(1, Math.trunc(quantity));
    setCart((current) =>
      current.map((line) =>
        line.sku.toUpperCase() === skuToUpdate.toUpperCase()
          ? { ...line, quantity: clamped }
          : line
      )
    );
  };

  const removeLine = (skuToRemove: string) => {
    setCart((current) =>
      current.filter((line) => line.sku.toUpperCase() !== skuToRemove.toUpperCase())
    );
  };

  const handleSave = async () => {
    if (submitting || !source || !destination) return;
    if (cart.length === 0) {
      toast.error('Agrega al menos un producto a la transferencia.');
      return;
    }

    const formattedNotes = [reason, notes.trim()].filter(Boolean).join(' · ');
    const itemsPayload = cart.map((line) => ({
      productName: line.productName,
      sku: line.sku,
      originLocation: line.originLocation,
      requested: line.quantity,
      imageUrl: line.imageUrl ?? null,
    }));

    setSubmitting(true);
    try {
      if (editingTransfer) {
        const updated = await updateTransfer(editingTransfer.code, {
          source,
          destination,
          estimatedArrivalDate: estimatedDate || null,
          notes: formattedNotes,
          items: itemsPayload,
        });
        if (updated.contificoSync?.synced) {
          toast.success(`Transferencia ${updated.code} actualizada en el ERP y Contífico`);
        } else if (updated.contificoSync?.lastError) {
          toast.warning(`Transferencia ${updated.code} actualizada en el ERP`, {
            description: updated.contificoSync.lastError,
          });
        } else {
          toast.success(`Transferencia ${updated.code} actualizada correctamente`);
        }
        onSaved?.(updated);
      } else {
        const created = await createTransfer({
          source,
          destination,
          requestDate: todayIso(),
          estimatedArrivalDate: estimatedDate || null,
          notes: formattedNotes,
          items: itemsPayload,
        });
        toast.success('Transferencia creada correctamente', {
          description: `La transferencia #${created.code} ha sido registrada y está pendiente de preparación.`,
        });
        onSaved?.(created);
      }
      onOpenChange(false);
    } catch (error) {
      toast.error(
        getApiErrorMessage(
          error,
          editingTransfer
            ? 'No se pudo actualizar la transferencia.'
            : 'No se pudo crear la transferencia.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="sm:max-w-xl">
          <SheetHeader className="border-b border-gray-100 dark:border-slate-800">
            <SheetTitle>
              {editingTransfer
                ? `Editar transferencia #${editingTransfer.code}`
                : 'Nueva transferencia'}
            </SheetTitle>
            <SheetDescription>
              {editingTransfer
                ? 'Modifica bodegas, cantidades o detalles. Los cambios se reflejan en el ERP y Contífico.'
                : 'Solicita un traslado de inventario entre bodegas reales del ERP y Contífico.'}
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
                    value={source?.code ?? ''}
                    onChange={(event) => changeSource(event.target.value)}
                    className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {transferWarehouses.map((warehouse) => (
                      <option key={warehouse.code} value={warehouse.code}>
                        {warehouse.code} — {warehouse.name}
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
                    value={destination?.code ?? ''}
                    onChange={(event) => setDestinationCode(event.target.value)}
                    className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {transferWarehouses.map((warehouse) => (
                      <option
                        key={warehouse.code}
                        value={warehouse.code}
                        disabled={warehouse.code === source?.code}
                      >
                        {warehouse.code} — {warehouse.name}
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
                    onChange={(event) => setEstimatedDate(event.target.value)}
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

                {source && destination && (
                  <WarehouseRoute source={source} destination={destination} />
                )}

                <InfoNote>
                  {editingTransfer
                    ? 'Si la transferencia ya movió inventario, el ERP revertirá el movimiento anterior y aplicará el nuevo tanto en PostgreSQL como en Contífico (TRA).'
                    : 'La transferencia se creará como solicitud pendiente. Al confirmar la salida o recepción se actualizará el stock en PostgreSQL y se creará el movimiento TRA en Contífico.'}
                </InfoNote>
              </>
            )}

            {step === 2 && source && destination && (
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
                      No se encontraron productos en el catálogo.
                    </p>
                  )}
                  {searchResults.map((product) => (
                    <div
                      key={product.id}
                      className="flex items-center gap-3 rounded-md border border-gray-200 px-3 py-2.5 dark:border-slate-700"
                    >
                      <ProductThumb name={product.name} imageUrl={product.imageUrl} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-gray-900 dark:text-slate-100">
                          {product.name}
                        </p>
                        <p className="text-[10px] text-gray-500 dark:text-slate-400">
                          SKU: {product.sku} · {product.variants.length}{' '}
                          {product.variants.length === 1 ? 'variante' : 'variantes'}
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
                  <SectionLabel>Productos agregados ({cart.length})</SectionLabel>
                  {cart.length === 0 ? (
                    <div className="rounded-md border border-dashed border-gray-200 px-4 py-8 text-center dark:border-slate-700">
                      <Package className="mx-auto mb-2 h-5 w-5 text-gray-300 dark:text-slate-600" />
                      <p className="text-[10px] text-gray-500 dark:text-slate-400">
                        Aún no ha agregado productos a la transferencia
                      </p>
                    </div>
                  ) : (
                    cart.map((line) => {
                      const lookup = variantBySku.get(line.sku.toUpperCase());
                      const availableOrigin = lookup
                        ? getStockForWarehouseCode(lookup.variant, source.code)
                        : 0;
                      const availableDestination = lookup
                        ? getStockForWarehouseCode(lookup.variant, destination.code)
                        : 0;
                      return (
                        <div
                          key={line.sku}
                          className="rounded-md border border-gray-200 p-3 dark:border-slate-700"
                        >
                          <div className="flex items-start gap-2.5">
                            <ProductThumb
                              name={line.productName}
                              imageUrl={
                                line.imageUrl ??
                                lookup?.variant.imageUrl ??
                                lookup?.product.imageUrl ??
                                null
                              }
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold text-gray-900 dark:text-slate-100">
                                {line.productName}
                              </p>
                              <p className="text-[10px] text-gray-500 dark:text-slate-400">
                                SKU: {line.sku}
                              </p>
                              <p className="mt-1 text-[10px] text-gray-500 dark:text-slate-400">
                                Stock en {source.code}: {numberFormatter.format(availableOrigin)} uds
                              </p>
                              <p className="text-[10px] text-gray-500 dark:text-slate-400">
                                Stock en {destination.code}:{' '}
                                {numberFormatter.format(availableDestination)} uds
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeLine(line.sku)}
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
                                onChange={(value) => updateCartQuantity(line.sku, value)}
                                max={Math.max(availableOrigin, line.quantity, 9999)}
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
              </>
            )}

            {step === 3 && source && destination && (
              <>
                <SectionLabel>Información de la transferencia</SectionLabel>
                <div className="rounded-md border border-gray-200 p-3 dark:border-slate-700">
                  <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold text-gray-800 dark:text-slate-200">
                    <Store className="h-3.5 w-3.5 text-gray-500 dark:text-slate-400" />
                    <span>
                      {source.code} — {source.name}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />
                    <span>
                      {destination.code} — {destination.name}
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
                        <span className="text-gray-500 dark:text-slate-400">{row.label}</span>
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
                          <th className="px-3 py-2 text-left font-medium">Producto</th>
                          <th className="px-3 py-2 text-right font-medium">
                            Stock en {source.code}
                          </th>
                          <th className="px-3 py-2 text-right font-medium">Cantidad</th>
                        </tr>
                      </thead>
                      <tbody>
                        {cart.map((line) => {
                          const lookup = variantBySku.get(line.sku.toUpperCase());
                          const available = lookup
                            ? getStockForWarehouseCode(lookup.variant, source.code)
                            : 0;
                          return (
                            <tr
                              key={line.sku}
                              className="border-t border-gray-100 dark:border-slate-800"
                            >
                              <td className="px-3 py-2">
                                <div className="flex items-center gap-2">
                                  <ProductThumb
                                    name={line.productName}
                                    imageUrl={
                                      line.imageUrl ??
                                      lookup?.variant.imageUrl ??
                                      lookup?.product.imageUrl ??
                                      null
                                    }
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
                                {numberFormatter.format(available)} uds
                              </td>
                              <td className="px-3 py-2 text-right font-semibold text-gray-800 dark:text-slate-200">
                                {numberFormatter.format(line.quantity)} uds
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    <div className="flex items-center justify-between border-t border-gray-200 bg-gray-50/60 px-3 py-2 text-[10px] text-gray-600 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300">
                      <span>Variantes seleccionadas: {cart.length}</span>
                      <span>
                        Total:{' '}
                        <strong className="font-semibold">
                          {numberFormatter.format(totalUnits)} uds
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>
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
                onClick={() => setStep(2)}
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
                onClick={() => void handleSave()}
                disabled={submitting}
                className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                {submitting
                  ? editingTransfer
                    ? 'Guardando...'
                    : 'Creando...'
                  : editingTransfer
                    ? 'Guardar cambios'
                    : 'Crear transferencia'}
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
                    Stock en {source?.code ?? 'Origen'}
                  </th>
                  <th className="px-2 py-2 text-right font-medium">
                    Stock en {destination?.code ?? 'Destino'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {variantProduct?.variants.map((variant) => {
                  const origin = source ? getStockForWarehouseCode(variant, source.code) : 0;
                  const destinationAvailable = destination
                    ? getStockForWarehouseCode(variant, destination.code)
                    : 0;
                  const selected = variant.id === variantId;
                  return (
                    <tr
                      key={variant.id}
                      onClick={() => chooseVariant(variant)}
                      className={cn(
                        'cursor-pointer border-t border-gray-100 hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/60',
                        selected && 'bg-blue-50/40 dark:bg-blue-500/10'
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
                            imageUrl={variant.imageUrl ?? variantProduct.imageUrl}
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
                        {numberFormatter.format(origin)}
                      </td>
                      <td className="px-2 py-2 text-right text-gray-700 dark:text-slate-300">
                        {numberFormatter.format(destinationAvailable)}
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
                max={Math.max(selectedMax, 9999)}
                disabled={!selectedVariant}
              />
            </div>
            <p className="text-[10px] text-gray-500 dark:text-slate-400">
              Stock registrado en origen:{' '}
              {numberFormatter.format(
                selectedVariant && source
                  ? getStockForWarehouseCode(selectedVariant, source.code)
                  : 0
              )}{' '}
              unidades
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
              disabled={!selectedVariant}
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
