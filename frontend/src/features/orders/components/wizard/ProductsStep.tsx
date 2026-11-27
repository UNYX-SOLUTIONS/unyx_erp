// frontend/src/features/orders/components/wizard/ProductsStep.tsx

'use client';

import { useState } from 'react';
import {
  Loader2,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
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

export function ProductsStep({
  items,
  onAddItem,
  onUpdateQuantity,
  onRemoveItem,
}: Props) {
  const [search, setSearch] = useState('');
  const [dialogProduct, setDialogProduct] = useState<OrderCatalogProduct | null>(null);
  const [dialogVariantId, setDialogVariantId] = useState<number | null>(null);
  const [dialogQuantity, setDialogQuantity] = useState(1);

  const catalogQuery = useOrderCatalog(search);
  const products = catalogQuery.data?.items ?? [];
  const dialogVariant =
    dialogProduct?.variants.find((variant) => variant.id === dialogVariantId) ??
    dialogProduct?.variants[0] ??
    null;

  const subtotal = items.reduce((sum, item) => sum + item.variant.price * item.quantity, 0);
  const tax = items.reduce(
    (sum, item) =>
      sum + item.variant.price * item.quantity * (item.variant.taxRate / 100),
    0
  );
  const total = subtotal + tax;

  const openVariantDialog = (product: OrderCatalogProduct) => {
    setDialogProduct(product);
    setDialogVariantId(product.variants[0]?.id ?? null);
    setDialogQuantity(1);
  };

  const handleAddFromDialog = () => {
    if (!dialogProduct || !dialogVariant) {
      return;
    }
    onAddItem(dialogProduct, dialogVariant, dialogQuantity);
    setDialogProduct(null);
    setDialogVariantId(null);
    setDialogQuantity(1);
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
              Catálogo Altosa con stock disponible.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-slate-500" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nombre, SKU o línea..."
              className="pl-9"
              autoComplete="off"
            />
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
          <p className="px-4 py-6 text-sm text-gray-500 dark:text-slate-400">
            No se encontraron productos con stock disponible.
          </p>
        )}

        {!catalogQuery.isLoading && !catalogQuery.isError && products.length > 0 && (
          <ul className="max-h-72 overflow-auto">
            {products.map((product) => (
              <li
                key={product.id}
                className="border-b border-gray-100 last:border-b-0 dark:border-slate-800"
              >
                <button
                  type="button"
                  onClick={() => openVariantDialog(product)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-gray-50 dark:hover:bg-slate-800/60"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-gray-900 dark:text-slate-100">
                      {product.name}
                    </span>
                    <span className="mt-0.5 block text-xs text-gray-500 dark:text-slate-400">
                      {product.productLine ?? 'Sin línea'} · {product.variants.length}{' '}
                      {product.variants.length === 1 ? 'variante' : 'variantes'}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-medium text-blue-600 dark:text-blue-400">
                    Agregar
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="border-b border-gray-200 p-4 dark:border-slate-700">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
            Productos del pedido
          </p>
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
                      <div className="text-[13px] font-medium text-gray-900 dark:text-slate-100">
                        {item.product.name}
                      </div>
                      <div className="text-[10px] text-blue-600 dark:text-blue-400">
                        ALT-{item.product.id}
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
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Selecciona la variante</DialogTitle>
            <DialogDescription>{dialogProduct?.name}</DialogDescription>
          </DialogHeader>

          <div className="max-h-64 space-y-2 overflow-auto">
            {dialogProduct?.variants.map((variant) => {
              const isSelected = variant.id === dialogVariantId;
              return (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => setDialogVariantId(variant.id)}
                  className={cn(
                    'flex w-full items-start gap-3 rounded-md border p-3 text-left transition-colors',
                    isSelected
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-500/15'
                      : 'border-gray-200 bg-white hover:border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600'
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2',
                      isSelected
                        ? 'border-blue-600 bg-blue-600'
                        : 'border-gray-300 bg-white dark:border-slate-600 dark:bg-slate-900'
                    )}
                  >
                    {isSelected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                  </span>
                  <span className="flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          'text-sm font-medium',
                          isSelected
                            ? 'text-blue-700 dark:text-blue-300'
                            : 'text-gray-900 dark:text-slate-100'
                        )}
                      >
                        {variant.name}
                      </span>
                      <span className="text-sm font-medium text-gray-900 dark:text-slate-100">
                        {formatOrderMoney(variant.price)}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-xs text-gray-500 dark:text-slate-400">
                      {variant.sku} · Stock: {variant.stock}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between rounded-md border border-gray-200 bg-gray-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
            <span className="text-sm text-gray-600 dark:text-slate-400">Cantidad</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDialogQuantity((current) => Math.max(1, current - 1))}
                className="flex h-7 w-7 items-center justify-center rounded-md border border-gray-200 bg-white hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Minus className="h-3 w-3" />
              </button>
              <span className="w-8 text-center text-sm font-medium dark:text-slate-200">
                {dialogQuantity}
              </span>
              <button
                type="button"
                disabled={Boolean(dialogVariant && dialogQuantity >= dialogVariant.stock)}
                onClick={() =>
                  setDialogQuantity((current) =>
                    dialogVariant
                      ? Math.min(dialogVariant.stock, current + 1)
                      : current + 1
                  )
                }
                className="flex h-7 w-7 items-center justify-center rounded-md border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:space-x-0">
            <Button variant="ghost" onClick={() => setDialogProduct(null)}>
              Cancelar
            </Button>
            <Button
              onClick={handleAddFromDialog}
              disabled={!dialogVariant}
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
