'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import {
  Boxes,
  Check,
  Loader2,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { useInventoryProducts } from '@/features/warehouse/inventory/hooks/useInventoryData';
import { cn, getApiErrorMessage } from '@/lib/utils';
import { useBoxTypesStore } from '../stores/box-types-store';
import type {
  BoxType,
  BoxTypeInput,
  BoxTypeKind,
} from '../types/warehouse-location.types';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface VariantOption {
  variantId: string;
  productId: string;
  productName: string;
  productSku: string;
  variantName: string;
  variantSku: string;
  imageUrl: string | null;
}

const KIND_OPTIONS: Array<{ value: BoxTypeKind; label: string }> = [
  { value: 'BOX', label: 'Caja' },
  { value: 'STACK', label: 'Grupo apilado' },
  { value: 'UNIT', label: 'Unidad sin embalaje' },
];

const KIND_LABELS: Record<BoxTypeKind, string> = {
  BOX: 'Caja',
  STACK: 'Grupo apilado',
  UNIT: 'Unidad',
};

const KIND_BADGE: Record<BoxTypeKind, string> = {
  BOX: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
  STACK:
    'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-300',
  UNIT: 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

const DEFAULT_COLORS: Record<BoxTypeKind, string> = {
  BOX: '#d6a36a',
  STACK: '#a97f52',
  UNIT: '#8da2c0',
};

const PRESET_COLORS = [
  '#d6a36a',
  '#c78d4f',
  '#a97f52',
  '#8da2c0',
  '#7c9a92',
  '#b58ac2',
  '#d97a7a',
  '#6b8fc9',
];

const fieldClass =
  'h-10 w-full rounded-md border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none transition-colors focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';

const labelClass =
  'mb-1.5 block text-sm font-medium text-gray-700 dark:text-slate-200';

interface FormState {
  name: string;
  kind: BoxTypeKind;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  unitsCapacity: string;
  maxWeightKg: string;
  color: string;
  description: string;
  isActive: boolean;
  isDefault: boolean;
}

const EMPTY_FORM: FormState = {
  name: '',
  kind: 'BOX',
  lengthCm: '100',
  widthCm: '60',
  heightCm: '100',
  unitsCapacity: '1',
  maxWeightKg: '',
  color: '#d6a36a',
  description: '',
  isActive: true,
  isDefault: false,
};

function formFromBoxType(boxType: BoxType): FormState {
  return {
    name: boxType.name,
    kind: boxType.kind,
    lengthCm: String(boxType.lengthCm),
    widthCm: String(boxType.widthCm),
    heightCm: String(boxType.heightCm),
    unitsCapacity: String(boxType.unitsCapacity),
    maxWeightKg:
      boxType.maxWeightKg !== null ? String(boxType.maxWeightKg) : '',
    color: boxType.color ?? DEFAULT_COLORS[boxType.kind],
    description: boxType.description,
    isActive: boxType.isActive,
    isDefault: boxType.isDefault,
  };
}

export function BoxTypePreview({
  kind,
  color,
  size = 'md',
  className,
}: {
  kind: BoxTypeKind;
  color?: string | null;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const gradientId = useId().replace(/:/g, '');
  const baseColor = color ?? DEFAULT_COLORS[kind];
  const dimensions = size === 'sm' ? 'h-14 w-16' : 'h-28 w-32';
  return (
    <svg
      viewBox="0 0 110 92"
      className={cn(dimensions, 'shrink-0 overflow-visible', className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.08" />
        </linearGradient>
      </defs>
      <ellipse cx="55" cy="82" rx="38" ry="7" fill="#0f172a" opacity="0.09" />
      <polygon points="55,10 96,31 55,52 14,31" fill={baseColor} />
      <polygon points="55,10 96,31 55,52 14,31" fill={`url(#${gradientId})`} />
      <polygon points="14,31 55,52 55,80 14,58" fill="#000000" opacity="0.16" />
      <polygon points="55,52 96,31 96,58 55,80" fill="#000000" opacity="0.3" />
      <polyline
        points="14,31 55,52 96,31"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.35"
        strokeWidth="1.4"
      />
      <polyline
        points="55,52 55,80"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.28"
        strokeWidth="1.2"
      />
      <polygon
        points="55,10 66,15.6 55,21.3 44,15.6"
        fill="#f5e9d7"
        opacity="0.85"
      />
      <polyline
        points="44,15.6 55,21.3 66,15.6 66,27 55,32.7 44,27 44,15.6"
        fill="none"
        stroke="#f5e9d7"
        strokeOpacity="0.85"
        strokeWidth="1.4"
      />
      {kind === 'STACK' && (
        <>
          <polyline
            points="14,42 55,63 96,42"
            fill="none"
            stroke="#ffffff"
            strokeOpacity="0.35"
            strokeWidth="1.3"
          />
          <polyline
            points="14,50 55,71 96,50"
            fill="none"
            stroke="#ffffff"
            strokeOpacity="0.25"
            strokeWidth="1.2"
          />
        </>
      )}
      {kind === 'UNIT' && (
        <polyline
          points="30,22 30,46 55,60 80,46 80,22"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.3"
          strokeWidth="1.2"
          strokeDasharray="3 3"
        />
      )}
    </svg>
  );
}

export function BoxTypesSheet({ open, onOpenChange }: Props) {
  const items = useBoxTypesStore((state) => state.items);
  const isLoading = useBoxTypesStore((state) => state.isLoading);
  const loaded = useBoxTypesStore((state) => state.loaded);
  const fetchBoxTypes = useBoxTypesStore((state) => state.fetchBoxTypes);
  const createBoxType = useBoxTypesStore((state) => state.createBoxType);
  const updateBoxType = useBoxTypesStore((state) => state.updateBoxType);
  const deleteBoxType = useBoxTypesStore((state) => state.deleteBoxType);
  const productsQuery = useInventoryProducts();
  const products = useMemo(
    () => productsQuery.data ?? [],
    [productsQuery.data]
  );

  const [search, setSearch] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    null
  );
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BoxType | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(
    null
  );

  const variantOptions = useMemo(() => {
    const list: VariantOption[] = [];
    for (const product of products) {
      for (const variant of product.variants) {
        if (!variant.isActive) continue;
        list.push({
          variantId: variant.id,
          productId: product.id,
          productName: product.name,
          productSku: product.sku,
          variantName: variant.name,
          variantSku: variant.sku,
          imageUrl: variant.imageUrl ?? product.imageUrl,
        });
      }
    }
    return list.sort(
      (a, b) =>
        a.productName.localeCompare(b.productName, 'es') ||
        a.variantName.localeCompare(b.variantName, 'es') ||
        a.variantSku.localeCompare(b.variantSku, 'es')
    );
  }, [products]);

  const boxesByVariant = useMemo(() => {
    const map = new Map<string, BoxType[]>();
    for (const item of items) {
      const list = map.get(item.variantId) ?? [];
      list.push(item);
      map.set(item.variantId, list);
    }
    for (const list of Array.from(map.values())) {
      list.sort(
        (a, b) =>
          Number(b.isDefault) - Number(a.isDefault) ||
          a.sortOrder - b.sortOrder ||
          a.name.localeCompare(b.name, 'es')
      );
    }
    return map;
  }, [items]);

  const configuredVariants = useMemo(() => {
    const list: Array<{
      variantId: string;
      productName: string;
      variantName: string;
      variantSku: string;
      productSku: string;
      imageUrl: string | null;
      count: number;
    }> = [];
    for (const [variantId, boxes] of Array.from(boxesByVariant.entries())) {
      const first = boxes[0];
      list.push({
        variantId,
        productName: first.productName,
        variantName: first.variantName,
        variantSku: first.variantSku,
        productSku: first.productSku,
        imageUrl: first.productImageUrl,
        count: boxes.length,
      });
    }
    return list.sort(
      (a, b) =>
        a.productName.localeCompare(b.productName, 'es') ||
        a.variantName.localeCompare(b.variantName, 'es')
    );
  }, [boxesByVariant]);

  const normalizedQuery = search.trim().toLowerCase();
  const searchResults = useMemo(() => {
    if (!normalizedQuery) return [];
    return variantOptions
      .filter((option) =>
        [
          option.productName,
          option.productSku,
          option.variantName,
          option.variantSku,
          `${option.productName} ${option.variantName}`,
        ]
          .join(' ')
          .toLowerCase()
          .includes(normalizedQuery)
      )
      .slice(0, 10);
  }, [normalizedQuery, variantOptions]);

  const selectedInfo = useMemo(() => {
    if (!selectedVariantId) return null;
    const fromCatalog = variantOptions.find(
      (option) => option.variantId === selectedVariantId
    );
    if (fromCatalog) return fromCatalog;
    const first = items.find((item) => item.variantId === selectedVariantId);
    if (first) {
      return {
        variantId: first.variantId,
        productId: first.productId,
        productName: first.productName,
        productSku: first.productSku,
        variantName: first.variantName,
        variantSku: first.variantSku,
        imageUrl: first.productImageUrl,
      };
    }
    return null;
  }, [items, selectedVariantId, variantOptions]);

  const selectedBoxes = useMemo(
    () =>
      selectedVariantId ? boxesByVariant.get(selectedVariantId) ?? [] : [],
    [boxesByVariant, selectedVariantId]
  );

  useEffect(() => {
    if (!open) {
      setSearch('');
      setFormOpen(false);
      setEditing(null);
      setConfirmingDeleteId(null);
      return;
    }
    void fetchBoxTypes(true).catch((error) => {
      toast.error(
        getApiErrorMessage(error, 'No se pudieron cargar las cajas por producto.')
      );
    });
  }, [fetchBoxTypes, open]);

  useEffect(() => {
    if (!open) {
      setSelectedVariantId(null);
      return;
    }
    if (!selectedVariantId && configuredVariants.length > 0) {
      setSelectedVariantId(configuredVariants[0].variantId);
    }
  }, [configuredVariants, open, selectedVariantId]);

  const activeCount = useMemo(
    () => items.filter((item) => item.isActive).length,
    [items]
  );
  const packagesInUse = useMemo(
    () => items.reduce((sum, item) => sum + item.packagesCount, 0),
    [items]
  );

  const previewVolume = useMemo(() => {
    const l = Number(form.lengthCm) || 0;
    const w = Number(form.widthCm) || 0;
    const h = Number(form.heightCm) || 0;
    return Number(((l * w * h) / 1_000_000).toFixed(4));
  }, [form.heightCm, form.lengthCm, form.widthCm]);

  const formValid =
    Boolean(selectedVariantId) &&
    form.name.trim().length > 0 &&
    Number(form.lengthCm) > 0 &&
    Number(form.widthCm) > 0 &&
    Number(form.heightCm) > 0 &&
    Number(form.unitsCapacity) >= 1;

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditing(null);
    setFormOpen(false);
  };

  const selectVariant = (variantId: string) => {
    setSelectedVariantId(variantId);
    setSearch('');
    setFormOpen(false);
    setEditing(null);
    setConfirmingDeleteId(null);
  };

  const startCreate = () => {
    if (!selectedVariantId) return;
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      isDefault: selectedBoxes.length === 0,
    });
    setFormOpen(true);
  };

  const startEdit = (boxType: BoxType) => {
    setEditing(boxType);
    setForm(formFromBoxType(boxType));
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (!formValid || saving || !selectedVariantId) return;
    setSaving(true);
    try {
      const payload: BoxTypeInput = {
        name: form.name.trim(),
        kind: form.kind,
        lengthCm: Math.max(1, Math.round(Number(form.lengthCm))),
        widthCm: Math.max(1, Math.round(Number(form.widthCm))),
        heightCm: Math.max(1, Math.round(Number(form.heightCm))),
        unitsCapacity:
          form.kind === 'UNIT'
            ? 1
            : Math.max(1, Math.round(Number(form.unitsCapacity))),
        maxWeightKg: form.maxWeightKg.trim()
          ? Math.max(0, Number(form.maxWeightKg))
          : null,
        color: form.color,
        description: form.description.trim(),
        isActive: form.isActive,
        isDefault: form.isDefault,
      };
      if (editing) {
        await updateBoxType(editing.id, payload);
        toast.success('Caja del producto actualizada correctamente.');
      } else {
        await createBoxType({
          ...payload,
          variantId: selectedVariantId,
        });
        toast.success('Caja agregada al producto correctamente.');
      }
      resetForm();
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, 'No se pudo guardar la caja del producto.')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (boxType: BoxType) => {
    if (deletingId) return;
    setDeletingId(boxType.id);
    try {
      await deleteBoxType(boxType.id);
      toast.success(`Caja ${boxType.name} eliminada.`);
      setConfirmingDeleteId(null);
      if (editing?.id === boxType.id) resetForm();
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, 'No se pudo eliminar la caja.')
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl"
      >
        <SheetHeader className="border-b border-gray-100 px-6 py-5 dark:border-slate-800">
          <div className="flex items-center gap-3 pr-8">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
              <Boxes className="h-5 w-5" />
            </span>
            <div>
              <SheetTitle className="text-xl">Cajas por producto</SheetTitle>
              <SheetDescription className="text-sm">
                Configura las cajas, grupos apilados y unidades de cada
                producto. Cada caja puede guardar distintas unidades y medidas
                según cómo llegue la mercadería.
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-gray-200 bg-white px-3.5 py-3 dark:border-slate-700 dark:bg-slate-900">
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Productos con cajas
              </p>
              <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-slate-100">
                {configuredVariants.length}
              </p>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white px-3.5 py-3 dark:border-slate-700 dark:bg-slate-900">
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Cajas configuradas
              </p>
              <p className="mt-1 text-xl font-semibold text-emerald-600 dark:text-emerald-400">
                {activeCount}
              </p>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white px-3.5 py-3 dark:border-slate-700 dark:bg-slate-900">
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Empaques en uso
              </p>
              <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-slate-100">
                {packagesInUse}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <label htmlFor="box-type-product-search" className={labelClass}>
              Producto
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                id="box-type-product-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar producto por nombre o SKU..."
                className="h-10 pl-9 text-sm"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {normalizedQuery ? (
              <div className="space-y-1.5 rounded-lg border border-gray-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
                {productsQuery.isLoading ? (
                  <div className="flex items-center justify-center gap-2 py-5 text-xs text-gray-500 dark:text-slate-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Cargando productos...
                  </div>
                ) : searchResults.length === 0 ? (
                  <p className="px-2 py-4 text-center text-xs text-gray-500 dark:text-slate-400">
                    No se encontraron productos para “{search.trim()}”.
                  </p>
                ) : (
                  searchResults.map((option) => {
                    const count = boxesByVariant.get(option.variantId)?.length ?? 0;
                    return (
                      <button
                        key={option.variantId}
                        type="button"
                        onClick={() => selectVariant(option.variantId)}
                        className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-gray-50 dark:hover:bg-slate-800/60"
                      >
                        <ProductThumbnail
                          src={option.imageUrl}
                          alt={option.productName}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-gray-800 dark:text-slate-100">
                            {option.productName}
                            {option.variantName ? ` · ${option.variantName}` : ''}
                          </p>
                          <p className="truncate font-mono text-[11px] text-gray-500 dark:text-slate-400">
                            {option.variantSku}
                          </p>
                        </div>
                        <span
                          className={cn(
                            'shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium',
                            count > 0
                              ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300'
                              : 'border-gray-200 bg-gray-50 text-gray-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                          )}
                        >
                          {count > 0
                            ? `${count} ${count === 1 ? 'caja' : 'cajas'}`
                            : 'Sin cajas'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            ) : configuredVariants.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-gray-500 dark:text-slate-400">
                  Productos configurados
                </p>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {configuredVariants.map((option) => (
                    <button
                      key={option.variantId}
                      type="button"
                      onClick={() => selectVariant(option.variantId)}
                      className={cn(
                        'flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors',
                        selectedVariantId === option.variantId
                          ? 'border-blue-400 bg-blue-50/60 ring-1 ring-blue-200 dark:border-blue-500/60 dark:bg-blue-500/10 dark:ring-blue-500/20'
                          : 'border-gray-200 bg-white hover:border-blue-200 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-500/40 dark:hover:bg-slate-800/50'
                      )}
                    >
                      <ProductThumbnail
                        src={option.imageUrl}
                        alt={option.productName}
                        size="sm"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-gray-800 dark:text-slate-100">
                          {option.productName}
                          {option.variantName ? ` · ${option.variantName}` : ''}
                        </span>
                        <span className="block truncate font-mono text-[10px] text-gray-500 dark:text-slate-400">
                          {option.variantSku}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[10px] font-medium text-gray-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {option.count}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-gray-200 px-3 py-3 text-xs text-gray-500 dark:border-slate-700 dark:text-slate-400">
                Busca un producto por nombre o SKU para agregar su primera caja.
              </p>
            )}
          </div>

          {selectedInfo && (
            <section className="space-y-4 rounded-xl border border-gray-200 bg-gray-50/60 p-4 dark:border-slate-700 dark:bg-slate-900/60">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <ProductThumbnail
                    src={selectedInfo.imageUrl}
                    alt={selectedInfo.productName}
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-900 dark:text-slate-100">
                      {selectedInfo.productName}
                      {selectedInfo.variantName
                        ? ` · ${selectedInfo.variantName}`
                        : ''}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-xs text-gray-500 dark:text-slate-400">
                      {selectedInfo.variantSku}
                      {selectedInfo.productSku &&
                      selectedInfo.productSku !== selectedInfo.variantSku
                        ? ` · Producto ${selectedInfo.productSku}`
                        : ''}
                    </p>
                    <p className="mt-0.5 text-[11px] text-gray-500 dark:text-slate-400">
                      {selectedBoxes.length}{' '}
                      {selectedBoxes.length === 1
                        ? 'caja configurada'
                        : 'cajas configuradas'}
                    </p>
                  </div>
                </div>
                {!formOpen && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={startCreate}
                    className="h-9 gap-1.5 bg-blue-600 px-3 text-xs text-gray-50 hover:bg-blue-700 dark:text-slate-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Agregar caja
                  </Button>
                )}
              </div>

              {formOpen && (
                <div className="space-y-4 rounded-xl border border-blue-200 bg-blue-50/40 p-4 dark:border-blue-500/30 dark:bg-blue-500/5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                        {editing
                          ? `Editar ${editing.name}`
                          : `Nueva caja para ${selectedInfo.productName}`}
                      </p>
                      <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                        Define las medidas y unidades sugeridas. Al empaquetar
                        podrás ajustar las unidades y medidas de cada caja en
                        particular.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={resetForm}
                      className="h-8 w-8 p-0 text-gray-500"
                      aria-label="Cerrar formulario"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>

                  <div className="flex items-center gap-4 rounded-lg border border-gray-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                    <BoxTypePreview kind={form.kind} color={form.color} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-gray-900 dark:text-slate-100">
                          {form.name.trim() || 'Vista previa'}
                        </p>
                        <span
                          className={cn(
                            'rounded-full border px-2 py-0.5 text-[11px] font-medium',
                            KIND_BADGE[form.kind]
                          )}
                        >
                          {KIND_LABELS[form.kind]}
                        </span>
                        {form.isDefault && (
                          <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                            Principal
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                        {form.lengthCm || 0} × {form.widthCm || 0} ×{' '}
                        {form.heightCm || 0} cm · {previewVolume} m³
                      </p>
                      <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                        Sugerido:{' '}
                        {form.kind === 'UNIT' ? 1 : form.unitsCapacity || 0}{' '}
                        {Number(form.unitsCapacity) === 1
                          ? 'unidad'
                          : 'unidades'}{' '}
                        por caja
                        {form.maxWeightKg.trim()
                          ? ` · Peso máx. ${form.maxWeightKg} kg`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label htmlFor="box-type-name" className={labelClass}>
                        Nombre de la caja{' '}
                        <span className="text-red-500">*</span>
                      </label>
                      <Input
                        id="box-type-name"
                        value={form.name}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            name: event.target.value,
                          }))
                        }
                        placeholder={`Ej. Caja ${selectedInfo.productName} x3`}
                        className="h-10 text-sm"
                        maxLength={80}
                      />
                    </div>
                    <div>
                      <label htmlFor="box-type-kind" className={labelClass}>
                        Tipo de empaque
                      </label>
                      <select
                        id="box-type-kind"
                        value={form.kind}
                        onChange={(event) => {
                          const kind = event.target.value as BoxTypeKind;
                          setForm((current) => ({
                            ...current,
                            kind,
                            color: DEFAULT_COLORS[kind],
                            unitsCapacity:
                              kind === 'UNIT' ? '1' : current.unitsCapacity,
                          }));
                        }}
                        className={fieldClass}
                      >
                        {KIND_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="box-type-capacity" className={labelClass}>
                        Unidades sugeridas por caja
                      </label>
                      <Input
                        id="box-type-capacity"
                        type="number"
                        min={1}
                        max={1000}
                        disabled={form.kind === 'UNIT'}
                        value={
                          form.kind === 'UNIT' ? '1' : form.unitsCapacity
                        }
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            unitsCapacity: event.target.value,
                          }))
                        }
                        className="h-10 text-sm disabled:bg-gray-50 disabled:text-gray-400 dark:disabled:bg-slate-800"
                      />
                    </div>
                    <div>
                      <label htmlFor="box-type-length" className={labelClass}>
                        Largo (cm) <span className="text-red-500">*</span>
                      </label>
                      <Input
                        id="box-type-length"
                        type="number"
                        min={1}
                        max={500}
                        value={form.lengthCm}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            lengthCm: event.target.value,
                          }))
                        }
                        className="h-10 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="box-type-width" className={labelClass}>
                        Ancho (cm) <span className="text-red-500">*</span>
                      </label>
                      <Input
                        id="box-type-width"
                        type="number"
                        min={1}
                        max={500}
                        value={form.widthCm}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            widthCm: event.target.value,
                          }))
                        }
                        className="h-10 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="box-type-height" className={labelClass}>
                        Alto (cm) <span className="text-red-500">*</span>
                      </label>
                      <Input
                        id="box-type-height"
                        type="number"
                        min={1}
                        max={500}
                        value={form.heightCm}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            heightCm: event.target.value,
                          }))
                        }
                        className="h-10 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="box-type-weight" className={labelClass}>
                        Peso máximo (kg)
                      </label>
                      <Input
                        id="box-type-weight"
                        type="number"
                        min={0}
                        step={5}
                        value={form.maxWeightKg}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            maxWeightKg: event.target.value,
                          }))
                        }
                        placeholder="Opcional"
                        className="h-10 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="box-type-description"
                        className={labelClass}
                      >
                        Descripción
                      </label>
                      <Textarea
                        id="box-type-description"
                        value={form.description}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            description: event.target.value,
                          }))
                        }
                        rows={2}
                        placeholder="Notas sobre cómo se arma o transporta esta caja..."
                        className="text-sm"
                        maxLength={300}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <p className={labelClass}>Color de referencia</p>
                      <div className="flex flex-wrap items-center gap-2">
                        {PRESET_COLORS.map((color) => (
                          <button
                            key={color}
                            type="button"
                            onClick={() =>
                              setForm((current) => ({ ...current, color }))
                            }
                            className={cn(
                              'h-8 w-8 rounded-full border-2 transition-transform hover:scale-105',
                              form.color.toLowerCase() === color.toLowerCase()
                                ? 'border-blue-500 ring-2 ring-blue-200 dark:ring-blue-500/40'
                                : 'border-white shadow-sm dark:border-slate-700'
                            )}
                            style={{ backgroundColor: color }}
                            aria-label={`Color ${color}`}
                          />
                        ))}
                        <label className="ml-1 inline-flex cursor-pointer items-center gap-2 text-xs text-gray-500 dark:text-slate-400">
                          <input
                            type="color"
                            value={form.color}
                            onChange={(event) =>
                              setForm((current) => ({
                                ...current,
                                color: event.target.value,
                              }))
                            }
                            className="h-8 w-10 cursor-pointer rounded border border-gray-200 bg-transparent p-0.5 dark:border-slate-700"
                          />
                          Personalizado
                        </label>
                      </div>
                    </div>
                    <div className="sm:col-span-2 flex flex-col gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={form.isDefault}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              isDefault: event.target.checked,
                            }))
                          }
                          className="h-4 w-4 rounded border-gray-300 text-blue-600"
                        />
                        Caja principal del producto (se selecciona por defecto al
                        empaquetar)
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={form.isActive}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              isActive: event.target.checked,
                            }))
                          }
                          className="h-4 w-4 rounded border-gray-300 text-blue-600"
                        />
                        Disponible para empaquetar mercadería
                      </label>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={resetForm}
                      className="h-9 text-sm"
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="button"
                      onClick={() => void handleSave()}
                      disabled={!formValid || saving}
                      className="h-9 bg-blue-600 px-4 text-sm text-gray-50 hover:bg-blue-700 dark:text-slate-100"
                    >
                      {saving ? (
                        <>
                          <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                          Guardando...
                        </>
                      ) : editing ? (
                        'Guardar cambios'
                      ) : (
                        'Agregar caja'
                      )}
                    </Button>
                  </div>
                </div>
              )}

              {!formOpen && selectedBoxes.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 px-6 py-10 text-center dark:border-slate-700">
                  <Package className="h-8 w-8 text-gray-400" />
                  <p className="mt-3 text-sm font-medium text-gray-700 dark:text-slate-200">
                    Este producto aún no tiene cajas
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-gray-500 dark:text-slate-400">
                    Agrega una caja con las medidas y unidades sugeridas; luego
                    podrás empaquetar sus existencias en cada ubicación.
                  </p>
                </div>
              ) : (
                !formOpen && (
                  <div className="space-y-3">
                    {selectedBoxes.map((boxType) => {
                      const isDeleting = deletingId === boxType.id;
                      const confirming = confirmingDeleteId === boxType.id;
                      return (
                        <article
                          key={boxType.id}
                          className={cn(
                            'rounded-xl border bg-white p-4 transition-colors dark:bg-slate-900',
                            boxType.isActive
                              ? 'border-gray-200 dark:border-slate-700'
                              : 'border-gray-200 bg-gray-50/70 opacity-80 dark:border-slate-800 dark:bg-slate-900/50'
                          )}
                        >
                          <div className="flex items-start gap-4">
                            <div className="flex h-16 w-20 shrink-0 items-center justify-center rounded-lg border border-gray-100 bg-gray-50/70 dark:border-slate-800 dark:bg-slate-800/40">
                              <BoxTypePreview
                                kind={boxType.kind}
                                color={boxType.color}
                                size="sm"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="truncate text-sm font-semibold text-gray-900 dark:text-slate-100">
                                  {boxType.name}
                                </p>
                                <span
                                  className={cn(
                                    'rounded-full border px-2 py-0.5 text-[11px] font-medium',
                                    KIND_BADGE[boxType.kind]
                                  )}
                                >
                                  {KIND_LABELS[boxType.kind]}
                                </span>
                                {boxType.isDefault && (
                                  <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                                    Principal
                                  </span>
                                )}
                                {!boxType.isActive && (
                                  <span className="rounded-full border border-gray-200 bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                                    Inactiva
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-slate-400">
                                <span className="font-mono font-medium text-gray-600 dark:text-slate-300">
                                  {boxType.code}
                                </span>
                                <span>
                                  {boxType.lengthCm} × {boxType.widthCm} ×{' '}
                                  {boxType.heightCm} cm
                                </span>
                                <span>{boxType.volumeM3} m³</span>
                              </div>
                              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-slate-400">
                                <span className="inline-flex items-center gap-1.5">
                                  <span
                                    className="h-2 w-2 rounded-full"
                                    style={{
                                      backgroundColor: boxType.color ?? '#d6a36a',
                                    }}
                                  />
                                  Sugerido: {boxType.unitsCapacity}{' '}
                                  {boxType.unitsCapacity === 1
                                    ? 'unidad'
                                    : 'unidades'}
                                </span>
                                {boxType.maxWeightKg !== null && (
                                  <span>Peso máx. {boxType.maxWeightKg} kg</span>
                                )}
                                {boxType.packagesCount > 0 && (
                                  <span className="inline-flex items-center gap-1 text-gray-400 dark:text-slate-500">
                                    <Package className="h-3 w-3" />
                                    En uso: {boxType.packagesCount}
                                  </span>
                                )}
                              </div>
                              {boxType.description.trim() && (
                                <p className="mt-2 line-clamp-2 text-xs text-gray-500 dark:text-slate-400">
                                  {boxType.description}
                                </p>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              {confirming ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleDelete(boxType)}
                                    disabled={isDeleting}
                                    className="flex h-8 w-8 items-center justify-center rounded-md border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
                                    aria-label="Confirmar eliminación"
                                  >
                                    {isDeleting ? (
                                      <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                      <Check className="h-4 w-4" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmingDeleteId(null)}
                                    disabled={isDeleting}
                                    className="flex h-8 w-8 items-center justify-center rounded-md border border-gray-200 text-gray-500 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                                    aria-label="Cancelar eliminación"
                                  >
                                    <X className="h-4 w-4" />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => startEdit(boxType)}
                                    className="flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400"
                                    aria-label={`Editar ${boxType.name}`}
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmingDeleteId(boxType.id)
                                    }
                                    disabled={
                                      boxType.packagesCount > 0 || isDeleting
                                    }
                                    title={
                                      boxType.packagesCount > 0
                                        ? 'No se puede eliminar: está en uso en ubicaciones.'
                                        : 'Eliminar caja'
                                    }
                                    className="flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-400 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                                    aria-label={`Eliminar ${boxType.name}`}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )
              )}
            </section>
          )}

          {isLoading && !loaded && (
            <div className="flex items-center justify-center py-6 text-sm text-gray-500 dark:text-slate-400">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Cargando cajas por producto...
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
