// frontend/src/features/orders/components/wizard/ProductsStep.tsx

'use client';

import { useState } from 'react';
import {
  Loader2,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { useOrderCatalog } from '../../hooks/useOrders';
import { getOrderErrorMessage } from '../../utils/errors';
import type {
  OrderCatalogProduct,
  OrderCatalogVariant,
  SelectedOrderItem,
} from '../../types/order-api.types';
import { formatOrderMoney } from '../../utils/format';

interface Props {
  items: SelectedOrderItem[];
  onAddItem: (
    product: OrderCatalogProduct,
    variant: OrderCatalogVariant,
    quantity: number
  ) => void;
  onUpdateQuantity: (itemId: string, quantity: number) => void;
  onRemoveItem: (itemId: string) => void;
}

function getStockMeta(stock: number): { label: string; tone: string; dot: string } {
  if (stock <= 0) {
    return {
      label: 'Sin stock',
      tone: 'text-red-600 dark:text-red-400',
      dot: 'bg-red-500',
    };
  }
  if (stock <= 5) {
    return {
      label: 'Stock bajo',
      tone: 'text-amber-600 dark:text-amber-400',
      dot: 'bg-amber-500',
    };
  }
  return {
    label: 'Disponible',
    tone: 'text-emerald-600 dark:text-emerald-400',
    dot: 'bg-emerald-500',
  };
}

function ProductThumb({
  imageUrl,
  name,
  className,
}: {
  imageUrl: string | null | undefined;
  name: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800',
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
        <Package className="h-4 w-4 text-gray-400 dark:text-slate-500" />
      )}
    </span>
  );
}

export function ProductsStep({
  items,
  onAddItem,
  onUpdateQuantity,
  onRemoveItem,
}: Props) {
  const [search, setSearch] = useState('');
  const [dialogProduct, setDialogProduct] = useState<OrderCatalogProduct | null>(null);
  const [dialogQuantities, setDialogQuantities] = useState<Record<string, number>>({});

  const catalogQuery = useOrderCatalog(search);
  const products = catalogQuery.data?.items ?? [];

  const subtotal = items.reduce((sum, item) => sum + item.variant.price * item.quantity, 0);
  const tax = items.reduce(
    (sum, item) =>
      sum + item.variant.price * item.quantity * (item.variant.taxRate / 100),
    0
  );
  const total = subtotal + tax;

  const dialogTotalUnits =
    dialogProduct?.variants.reduce(
      (sum, variant) => sum + (dialogQuantities[variant.id] ?? 0),
      0
    ) ?? 0;
  const dialogTotal =
    dialogProduct?.variants.reduce(
      (sum, variant) =>
        sum + variant.price * (dialogQuantities[variant.id] ?? 0),
      0
    ) ?? 0;

  const openVariantDialog = (product: OrderCatalogProduct) => {
    setDialogProduct(product);
    setDialogQuantities({});
  };

  const updateDialogQuantity = (variant: OrderCatalogVariant, next: number) => {
    const clamped = Math.max(0, Math.min(variant.stock, next));
    setDialogQuantities((current) => ({ ...current, [variant.id]: clamped }));
  };

  const handleAddFromDialog = () => {
    if (!dialogProduct || dialogTotalUnits === 0) {
      return;
    }
    dialogProduct.variants.forEach((variant) => {
      const quantity = dialogQuantities[variant.id] ?? 0;
      if (quantity > 0) {
        onAddItem(dialogProduct, variant, quantity);
      }
    });
    setDialogProduct(null);
    setDialogQuantities({});
  };

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 p-4 dark:border-slate-700">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
              Productos disponibles
            </p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
              Catálogo de productos Altosa.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-slate-500" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nombre, SKU o línea..."
              className={cn('pl-9', search && 'pr-9')}
              autoComplete="off"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {catalogQuery.isLoading && (
          <div className="flex items-center gap-2 px-4 py-6 text-sm text-gray-500 dark:text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            Cargando productos...
          </div>
        )}

        {catalogQuery.isError && !catalogQuery.isLoading && (
          <div className="m-4 space-y-2 rounded-md border border-red-100 bg-red-50 px-3 py-2 dark:border-red-500/30 dark:bg-red-500/10">
            <p className="text-xs text-red-700 dark:text-red-300">
              {getOrderErrorMessage(catalogQuery.error, 'No se pudieron cargar los productos.')}
            </p>
            <Button variant="outline" size="sm" onClick={() => void catalogQuery.refetch()}>
              Reintentar
            </Button>
          </div>
        )}

        {!catalogQuery.isLoading && !catalogQuery.isError && products.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 text-gray-400 dark:bg-slate-800 dark:text-slate-500">
              <Search className="h-4 w-4" />
            </span>
            <p className="text-sm font-medium text-gray-700 dark:text-slate-200">
              {search.trim() ? 'No se encontraron productos' : 'No hay productos disponibles'}
            </p>
            <p className="max-w-xs text-xs text-gray-500 dark:text-slate-400">
              {search.trim()
                ? 'Intenta buscar por otro nombre, SKU o línea de producto.'
                : 'El catálogo de Altosa no devolvió productos para esta empresa.'}
            </p>
            {search.trim() && (
              <Button variant="outline" size="sm" onClick={() => setSearch('')}>
                Limpiar búsqueda
              </Button>
            )}
          </div>
        )}

        {!catalogQuery.isLoading && !catalogQuery.isError && products.length > 0 && (
          <ul className="max-h-80 overflow-auto">
            {products.map((product) => {
              const totalStock = product.variants.reduce(
                (sum, variant) => sum + variant.stock,
                0
              );
              const stock = getStockMeta(totalStock);
              const imageUrl =
                product.variants.find((variant) => variant.imageUrl)?.imageUrl ?? null;

              return (
                <li
                  key={product.id}
                  className="border-b border-gray-100 last:border-b-0 dark:border-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => openVariantDialog(product)}
                    disabled={totalStock <= 0}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60 dark:hover:bg-slate-800/60"
                  >
                    <ProductThumb imageUrl={imageUrl} name={product.name} />

                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-gray-900 dark:text-slate-100">
                        {product.name}
                      </span>
                      <span className="mt-0.5 block text-xs text-gray-500 dark:text-slate-400">
                        {product.productLine ?? 'Sin línea'} · {product.variants.length}{' '}
                        {product.variants.length === 1 ? 'variante' : 'variantes'}
                      </span>
                    </span>

                    <span className="shrink-0 text-right">
                      <span
                        className={cn(
                          'block text-sm font-semibold',
                          totalStock > 0
                            ? 'text-gray-900 dark:text-slate-100'
                            : 'text-red-600 dark:text-red-400'
                        )}
                      >
                        {totalStock}
                      </span>
                      <span className={cn('block text-[10px] font-medium', stock.tone)}>
                        {stock.label}
                      </span>
                    </span>

                    <span
                      className={cn(
                        'w-20 shrink-0 text-right text-xs font-medium',
                        totalStock > 0
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-gray-400 dark:text-slate-500'
                      )}
                    >
                      + Agregar
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-gray-200 p-4 dark:border-slate-700">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
            Productos del pedido
          </p>
          {items.length > 0 && (
            <span className="text-xs text-gray-500 dark:text-slate-400">
              {items.length} {items.length === 1 ? 'ítem' : 'ítems'}
            </span>
          )}
        </div>

        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-1 px-6 py-10 text-center">
            <ShoppingCart className="mb-1 h-8 w-8 text-gray-300 dark:text-slate-600" />
            <p className="text-sm text-gray-500 dark:text-slate-400">
              Aún no hay productos en el pedido
            </p>
            <p className="text-xs text-gray-400 dark:text-slate-500">
              Usa el buscador para agregar el primer producto.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-xs">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/80 text-[10px] uppercase tracking-wide text-gray-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                  <th className="px-4 py-2.5 text-left font-medium">Producto</th>
                  <th className="px-3 py-2.5 text-left font-medium">Variante</th>
                  <th className="px-3 py-2.5 text-center font-medium">Cant.</th>
                  <th className="px-3 py-2.5 text-right font-medium">Precio</th>
                  <th className="px-4 py-2.5 text-right font-medium">Subtotal</th>
                  <th className="px-3 py-2.5 text-center font-medium">Acción</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-gray-100 last:border-0 dark:border-slate-800"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <ProductThumb
                          imageUrl={item.variant.imageUrl}
                          name={item.product.name}
                          className="h-8 w-8"
                        />
                        <div>
                          <div className="text-[13px] font-medium text-gray-900 dark:text-slate-100">
                            {item.product.name}
                          </div>
                          <div className="text-[10px] text-blue-600 dark:text-blue-400">
                            {item.product.sku ?? `ALT-${item.product.id}`}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-gray-700 dark:text-slate-300">
                      {item.variant.sku} · {item.variant.name}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuantity(item.id, Math.max(1, item.quantity - 1))
                          }
                          className="flex h-6 w-6 items-center justify-center rounded border border-gray-200 text-xs hover:bg-gray-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          aria-label={`Disminuir cantidad de ${item.product.name}`}
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-8 text-center text-sm dark:text-slate-200">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={item.quantity >= item.variant.stock}
                          onClick={() =>
                            onUpdateQuantity(
                              item.id,
                              Math.min(item.variant.stock, item.quantity + 1)
                            )
                          }
                          className="flex h-6 w-6 items-center justify-center rounded border border-gray-200 text-xs hover:bg-gray-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          aria-label={`Aumentar cantidad de ${item.product.name}`}
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right text-gray-700 dark:text-slate-300">
                      {formatOrderMoney(item.variant.price)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-gray-900 dark:text-slate-100">
                      {formatOrderMoney(item.variant.price * item.quantity)}
                    </td>
                    <td className="px-3 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.id)}
                        className="rounded p-1.5 text-gray-400 hover:bg-red-100 dark:text-slate-500 dark:hover:bg-red-500/20"
                        aria-label={`Quitar ${item.product.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-700 dark:text-red-400" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {items.length > 0 && (
          <div className="flex justify-end border-t border-gray-200 p-4 dark:border-slate-700">
            <div className="w-full max-w-xs space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-slate-400">Subtotal</span>
                <span className="font-medium text-gray-800 dark:text-slate-200">
                  {formatOrderMoney(subtotal)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-slate-400">IVA</span>
                <span className="font-medium text-gray-800 dark:text-slate-200">
                  {formatOrderMoney(tax)}
                </span>
              </div>
              <div className="flex justify-between border-t border-gray-200 pt-1.5 dark:border-slate-700">
                <span className="font-semibold uppercase tracking-wide text-gray-900 dark:text-slate-100">
                  Total
                </span>
                <span className="text-base font-bold text-gray-900 dark:text-slate-100">
                  {formatOrderMoney(total)}
                </span>
              </div>
            </div>
          </div>
        )}
      </section>

      <Dialog
        open={Boolean(dialogProduct)}
        onOpenChange={(open) => {
          if (!open) {
            setDialogProduct(null);
            setDialogQuantities({});
          }
        }}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Agregar producto</DialogTitle>
            <DialogDescription>
              Selecciona las variantes y cantidades que deseas agregar al pedido.
            </DialogDescription>
          </DialogHeader>

          {dialogProduct && (
            <div className="flex items-center gap-3 rounded-md border border-gray-100 bg-gray-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
              <ProductThumb
                imageUrl={
                  dialogProduct.variants.find((variant) => variant.imageUrl)?.imageUrl ?? null
                }
                name={dialogProduct.name}
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-gray-900 dark:text-slate-100">
                  {dialogProduct.name}
                </p>
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  {dialogProduct.productLine ?? 'Sin línea'} · {dialogProduct.variants.length}{' '}
                  {dialogProduct.variants.length === 1 ? 'variante' : 'variantes'}
                </p>
              </div>
            </div>
          )}

          <div className="max-h-80 space-y-2 overflow-auto">
            {dialogProduct?.variants.map((variant) => {
              const stock = getStockMeta(variant.stock);
              const quantity = dialogQuantities[variant.id] ?? 0;

              return (
                <div
                  key={variant.id}
                  className={cn(
                    'flex items-center gap-3 rounded-md border p-3 transition-colors',
                    quantity > 0
                      ? 'border-blue-500 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-500/10'
                      : 'border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                  )}
                >
                  <ProductThumb imageUrl={variant.imageUrl} name={variant.name} className="h-9 w-9" />

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gray-900 dark:text-slate-100">
                      {variant.name}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-gray-500 dark:text-slate-400">
                      <span className="font-mono text-[10px]">{variant.sku}</span>
                      <span className={cn('inline-flex items-center gap-1 font-medium', stock.tone)}>
                        <span className={cn('h-1.5 w-1.5 rounded-full', stock.dot)} />
                        {stock.label} · {variant.stock}
                      </span>
                    </p>
                  </div>

                  <span className="shrink-0 text-sm font-medium text-gray-900 dark:text-slate-100">
                    {formatOrderMoney(variant.price)}
                  </span>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={quantity <= 0}
                      onClick={() => updateDialogQuantity(variant, quantity - 1)}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                      aria-label={`Disminuir ${variant.name}`}
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-7 text-center text-sm font-medium dark:text-slate-200">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      disabled={variant.stock <= 0 || quantity >= variant.stock}
                      onClick={() => updateDialogQuantity(variant, quantity + 1)}
                      className="flex h-7 w-7 items-center justify-center rounded-md border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                      aria-label={`Aumentar ${variant.name}`}
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-md border border-gray-200 bg-gray-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/50">
            <div>
              <p className="text-[10px] uppercase tracking-wide text-gray-400 dark:text-slate-500">
                Cantidad total
              </p>
              <p className="mt-0.5 font-semibold text-gray-900 dark:text-slate-100">
                {dialogTotalUnits} unidades
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wide text-gray-400 dark:text-slate-500">
                Origen
              </p>
              <p className="mt-0.5 font-semibold text-gray-900 dark:text-slate-100">Altosa</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] uppercase tracking-wide text-gray-400 dark:text-slate-500">
                Total del producto
              </p>
              <p className="mt-0.5 font-semibold text-gray-900 dark:text-slate-100">
                {formatOrderMoney(dialogTotal)}
              </p>
            </div>
          </div>

          <p className="text-[10px] text-gray-400 dark:text-slate-500">
            El stock y precio se validan nuevamente contra Altosa al confirmar el pedido.
          </p>

          <DialogFooter className="gap-2 sm:space-x-0">
            <Button
              variant="ghost"
              onClick={() => {
                setDialogProduct(null);
                setDialogQuantities({});
              }}
            >
              Cancelar
            </Button>
            <Button
              onClick={handleAddFromDialog}
              disabled={dialogTotalUnits === 0}
              className="gap-2 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              <ShoppingCart className="h-4 w-4" />
              Agregar al pedido
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
