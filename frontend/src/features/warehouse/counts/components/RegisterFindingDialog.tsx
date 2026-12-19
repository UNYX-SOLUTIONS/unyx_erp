// frontend/src/features/warehouse/counts/components/RegisterFindingDialog.tsx

'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Info,
  Minus,
  Package,
  Plus,
  Search,
  X,
} from 'lucide-react';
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
import { Textarea } from '@/components/ui/textarea';
import type {
  CountFindingInput,
  CountLocationScope,
  InventoryCount,
} from '../types/inventory-count.types';
import {
  COUNT_FINDING_PRODUCTS,
  type CountRecordTemplate,
} from '../utils/count-catalog';

interface Props {
  count: InventoryCount;
  location: CountLocationScope | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (finding: CountFindingInput) => void;
}

export function RegisterFindingDialog({
  count,
  location,
  open,
  onOpenChange,
  onSubmit,
}: Props) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<CountRecordTemplate | null>(null);
  const [quantity, setQuantity] = useState('1');
  const [observation, setObservation] = useState('');
  const [evidenceName, setEvidenceName] = useState<string | null>(null);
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

  useEffect(() => {
    if (open) {
      setSearch('');
      setSelected(null);
      setQuantity('1');
      setObservation('Producto encontrado durante la verificación física.');
      setEvidenceName(null);
    }
  }, [open]);

  const query = search.trim().toLowerCase();
  const results = useMemo(() => {
    if (query.length < 2) {
      return [];
    }
    return COUNT_FINDING_PRODUCTS.filter((product) =>
      `${product.name} ${product.sku}`.toLowerCase().includes(query)
    ).slice(0, 8);
  }, [query]);

  const quantityNumber = Math.max(1, Math.trunc(Number(quantity) || 1));

  const handleSubmit = () => {
    if (!selected || !location) {
      return;
    }
    onSubmit({
      variantId: selected.variantId,
      name: selected.name,
      sku: selected.sku,
      quantity: quantityNumber,
      observation,
      evidenceName,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base">
            Registrar producto encontrado
          </DialogTitle>
          <DialogDescription className="text-xs">
            Conteo #{count.code}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
            Ubicación del hallazgo
          </p>
          <div className="grid grid-cols-3 gap-3 rounded-md border border-gray-200 bg-gray-50/60 px-3 py-2.5 text-[10px] dark:border-slate-700 dark:bg-slate-800/40">
            <div>
              <p className="text-gray-400 dark:text-slate-500">Bodega</p>
              <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                {count.warehouse.city} — {count.warehouse.code}
              </p>
            </div>
            <div>
              <p className="text-gray-400 dark:text-slate-500">Ubicación</p>
              <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                {location?.code ?? '—'}
              </p>
            </div>
            <div>
              <p className="text-gray-400 dark:text-slate-500">Zona</p>
              <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                {location?.zone ?? '—'}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
            Producto encontrado
          </p>

          {selected ? (
            <div className="flex items-center gap-2.5 rounded-md border border-gray-200 px-3 py-2.5 dark:border-slate-700">
              <ProductThumbnail
                src={imageBySku.get(selected.sku.toUpperCase()) ?? null}
                alt={selected.name}
                size="xs"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                  {selected.name}
                </p>
                <p className="text-[10px] text-gray-500 dark:text-slate-400">
                  {selected.sku}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelected(null);
                  setSearch('');
                }}
                className="text-[10px] font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                Cambiar variante
              </button>
            </div>
          ) : (
            <>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Buscar producto por nombre o SKU..."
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
              {query.length >= 2 && (
                <div className="max-h-44 overflow-y-auto rounded-md border border-gray-200 dark:border-slate-700">
                  {results.length === 0 ? (
                    <p className="px-3 py-4 text-center text-[10px] text-gray-500 dark:text-slate-400">
                      No se encontraron productos.
                    </p>
                  ) : (
                    results.map((product) => (
                      <button
                        key={product.sku}
                        type="button"
                        onClick={() => {
                          setSelected(product);
                          setSearch('');
                        }}
                        className="flex w-full items-center gap-2 border-b border-gray-100 px-3 py-2 text-left last:border-0 hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                      >
                        <ProductThumbnail
                          src={imageBySku.get(product.sku.toUpperCase()) ?? null}
                          alt={product.name}
                          size="xs"
                        />
                        <div>
                          <p className="text-[10px] font-semibold text-gray-800 dark:text-slate-200">
                            {product.name}
                          </p>
                          <p className="text-[9px] text-gray-500 dark:text-slate-400">
                            {product.sku}
                          </p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div>
          <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
            Cantidad física encontrada
            <span className="ml-0.5 text-red-500">*</span>
          </p>
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center overflow-hidden rounded-md border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() =>
                  setQuantity(String(Math.max(1, quantityNumber - 1)))
                }
                disabled={quantityNumber <= 1}
                aria-label="Disminuir cantidad"
                className="flex h-8 w-8 items-center justify-center text-gray-500 hover:bg-gray-50 disabled:cursor-not-allowed dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <Minus className="h-3 w-3" />
              </button>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                className="h-8 w-12 border-x border-gray-200 bg-transparent text-center text-xs text-gray-800 focus:outline-none dark:border-slate-700 dark:text-slate-200 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <button
                type="button"
                onClick={() => setQuantity(String(quantityNumber + 1))}
                aria-label="Aumentar cantidad"
                className="flex h-8 w-8 items-center justify-center text-gray-500 hover:bg-gray-50 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
            <span className="text-[10px] text-gray-500 dark:text-slate-400">
              unidades
            </span>
          </div>
        </div>

        <div>
          <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
            Observaciones
          </p>
          <Textarea
            value={observation}
            onChange={(event) => setObservation(event.target.value)}
            rows={2}
            className="text-xs"
            maxLength={500}
          />
        </div>

        <div>
          <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
            Evidencia fotográfica
          </p>
          <label className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border border-dashed border-gray-300 px-3 py-2 text-[10px] font-medium text-gray-600 hover:bg-gray-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800/60">
            <Camera className="h-3.5 w-3.5" />
            {evidenceName ?? 'Adjuntar fotografía (opcional)'}
            <input
              type="file"
              accept=".jpg,.jpeg,.png"
              className="hidden"
              onChange={(event) => {
                setEvidenceName(event.target.files?.[0]?.name ?? null);
                event.target.value = '';
              }}
            />
          </label>
        </div>

        <p className="flex items-start gap-2 rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          El producto se incorporará al conteo como un hallazgo. No se
          modificarán las existencias hasta que se revisen y aprueben las
          diferencias.
        </p>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!selected || quantityNumber <= 0}
            className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            Registrar hallazgo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
