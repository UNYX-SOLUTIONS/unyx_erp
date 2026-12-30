// frontend/src/features/orders/components/wizard/ProductsStep.tsx

'use client';

import { useCallback, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useInventoryWarehouses } from '@/features/warehouse/inventory/hooks/useInventoryData';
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
    quantity: number,
    originNote?: string
  ) => void;
  onUpdateQuantity: (itemId: string, quantity: number) => void;
  onRemoveItem: (itemId: string) => void;
}

interface WarehouseRow {
  id: string;
  code: string;
  label: string;
  available: number;
  isUnassigned?: boolean;
}

const UNASSIGNED_WAREHOUSE_ID = '__UNASSIGNED__';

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
    <ProductThumbnail
      src={imageUrl}
      alt={name}
      className={cn('h-10 w-10', className)}
    />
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
  const [warehouseQuantities, setWarehouseQuantities] = useState<Record<string, number>>({});
  const [expandedVariantId, setExpandedVariantId] = useState<string | null>(null);

  const catalogQuery = useOrderCatalog(search);
  const { warehouses: companyWarehouses, isLoading: warehousesLoading } =
    useInventoryWarehouses();
  const products = catalogQuery.data?.items ?? [];

  const getVariantWarehouseRows = useCallback(
    (variant: OrderCatalogVariant): WarehouseRow[] => {
      const stocks = variant.warehouseStocks ?? [];
      const byId = new Map(stocks.map((ws) => [ws.warehouseId, ws]));
      const byCode = new Map(
        stocks.map((ws) => [ws.warehouseCode.trim().toUpperCase(), ws])
      );
      const includedIds = new Set<string>();
      const rows: WarehouseRow[] = [];

      for (const wh of companyWarehouses) {
        const match =
          byId.get(wh.id) ?? byCode.get(wh.code.trim().toUpperCase());
        if (match) {
          includedIds.add(match.warehouseId);
        }
        const available = match?.available ?? 0;
        if (available <= 0) {
          continue;
        }
        const label =
          wh.city && wh.city.trim().toLowerCase() !== wh.name.trim().toLowerCase()
            ? `${wh.name} (${wh.city})`
            : wh.name;
        rows.push({
          id: wh.id,
          code: wh.code,
          label,
          available,
        });
      }

      for (const ws of stocks) {
        if (includedIds.has(ws.warehouseId) || ws.available <= 0) {
          continue;
        }
        rows.push({
          id: ws.warehouseId,
          code: ws.warehouseCode,
          label: ws.warehouseName || ws.warehouseCode,
          available: ws.available,
        });
      }

      const assignedTotal = rows.reduce((sum, row) => sum + row.available, 0);
      const unassigned = Math.max(0, variant.stock - assignedTotal);
      if (unassigned > 0 || rows.length === 0) {
        rows.push({
          id: UNASSIGNED_WAREHOUSE_ID,
          code: 'SIN-BOD',
          label: 'Sin bodega asignada',
          available: unassigned,
          isUnassigned: true,
        });
      }

      return rows;
    },
    [companyWarehouses]
  );

  const subtotal = items.reduce((sum, item) => sum + item.variant.price * item.quantity, 0);
  const tax = items.reduce(
    (sum, item) =>
      sum + item.variant.price * item.quantity * (item.variant.taxRate / 100),
    0
  );
  const total = subtotal + tax;

  const variantSelectedQuantity = (variant: OrderCatalogVariant): number =>
    getVariantWarehouseRows(variant).reduce(
      (sum, row) => sum + (warehouseQuantities[`${variant.id}:${row.id}`] ?? 0),
      0
    );

  const dialogTotalUnits =
    dialogProduct?.variants.reduce(
      (sum, variant) => sum + variantSelectedQuantity(variant),
      0
    ) ?? 0;
  const dialogTotal =
    dialogProduct?.variants.reduce(
      (sum, variant) => sum + variant.price * variantSelectedQuantity(variant),
      0
    ) ?? 0;
  const originWarehousesCount = (() => {
    const selectedWarehouseIds = new Set<string>();
    for (const variant of dialogProduct?.variants ?? []) {
      for (const row of getVariantWarehouseRows(variant)) {
        if ((warehouseQuantities[`${variant.id}:${row.id}`] ?? 0) > 0) {
          selectedWarehouseIds.add(row.id);
        }
      }
    }
    return selectedWarehouseIds.size;
  })();

  const openVariantDialog = (product: OrderCatalogProduct) => {
    setDialogProduct(product);
    setWarehouseQuantities({});
    const withStock = [...product.variants]
      .filter((variant) => variant.stock > 0)
      .sort((a, b) => b.stock - a.stock);
    setExpandedVariantId(withStock[0]?.id ?? product.variants[0]?.id ?? null);
  };

  const closeVariantDialog = () => {
    setDialogProduct(null);
    setWarehouseQuantities({});
    setExpandedVariantId(null);
  };

  const updateWarehouseQuantity = (
    variant: OrderCatalogVariant,
    row: WarehouseRow,
    next: number
  ) => {
    const clamped = Math.max(0, Math.min(row.available, next));
    setWarehouseQuantities((current) => ({
      ...current,
      [`${variant.id}:${row.id}`]: clamped,
    }));
  };

  const handleAddFromDialog = () => {
    if (!dialogProduct || dialogTotalUnits === 0) {
      return;
    }
    dialogProduct.variants.forEach((variant) => {
      const rows = getVariantWarehouseRows(variant);
      const pickedRows = rows
        .map((row) => ({
          row,
          qty: warehouseQuantities[`${variant.id}:${row.id}`] ?? 0,
        }))
        .filter((entry) => entry.qty > 0);
      const quantity = pickedRows.reduce((sum, entry) => sum + entry.qty, 0);
      if (quantity > 0) {
        const originNote = `Origen: ${pickedRows
          .map((entry) => `${entry.row.code} (${entry.qty})`)
          .join(', ')}`;
        onAddItem(dialogProduct, variant, quantity, originNote);
      }
    });
    closeVariantDialog();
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
              Catálogo y existencias por bodega de la empresa activa.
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
                : 'No se encontraron productos activos para esta empresa.'}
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
                      <div>
                        {item.variant.sku} · {item.variant.name}
                      </div>
                      {item.originNote && (
                        <div className="mt-0.5 text-[10px] text-gray-400 dark:text-slate-500">
                          {item.originNote}
                        </div>
                      )}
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
            closeVariantDialog();
          }
        }}
      >
        <DialogContent className="flex max-h-[90dvh] w-[calc(100%-1.5rem)] flex-col gap-4 overflow-hidden sm:w-full sm:max-w-2xl">
          <DialogHeader className="shrink-0 pr-6">
            <DialogTitle>Agregar producto</DialogTitle>
            <DialogDescription>
              Selecciona las variantes y las bodegas de origen.
            </DialogDescription>
          </DialogHeader>

          {dialogProduct && (
            <>
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pr-1">
              <div className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                <ProductThumb
                  imageUrl={
                    dialogProduct.variants.find((variant) => variant.imageUrl)?.imageUrl ??
                    null
                  }
                  name={dialogProduct.name}
                  className="h-11 w-11"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-gray-900 dark:text-slate-100">
                    {dialogProduct.name}
                  </p>
                  <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
                    {dialogProduct.productLine ?? 'Sin línea'} ·{' '}
                    {dialogProduct.variants.length}{' '}
                    {dialogProduct.variants.length === 1 ? 'variante' : 'variantes'}
                  </p>
                </div>
              </div>

              <div>
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  Variantes del producto
                </p>
                <div className="space-y-2">
                  {dialogProduct.variants.map((variant) => {
                    const stock = getStockMeta(variant.stock);
                    const expanded = expandedVariantId === variant.id;
                    const warehouseRows = getVariantWarehouseRows(variant);
                    const variantImage =
                      variant.imageUrl ??
                      dialogProduct.variants.find((candidate) => candidate.imageUrl)
                        ?.imageUrl ??
                      null;

                    return (
                      <div
                        key={variant.id}
                        className={cn(
                          'overflow-hidden rounded-lg border bg-white transition-colors dark:bg-slate-900',
                          expanded
                            ? 'border-blue-500 ring-1 ring-blue-500'
                            : 'border-gray-200 dark:border-slate-700'
                        )}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedVariantId(expanded ? null : variant.id)
                          }
                          className={cn(
                            'flex w-full items-center gap-3 p-3 text-left transition-colors',
                            expanded && 'bg-blue-50/20 dark:bg-blue-500/5'
                          )}
                        >
                          <ProductThumb
                            imageUrl={variantImage}
                            name={variant.name}
                            className="h-10 w-10"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-gray-900 dark:text-slate-100">
                              {variant.name}
                            </p>
                            <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                              SKU: {variant.sku}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                              {variant.stock}
                            </p>
                            <p
                              className={cn(
                                'text-[10px] font-medium',
                                stock.tone
                              )}
                            >
                              {stock.label}
                            </p>
                          </div>
                          <div className="w-20 shrink-0 text-right text-sm font-medium text-gray-900 dark:text-slate-100">
                            {formatOrderMoney(variant.price)}
                          </div>
                          {expanded ? (
                            <ChevronUp className="h-4 w-4 shrink-0 text-gray-500 dark:text-slate-400" />
                          ) : (
                            <ChevronDown className="h-4 w-4 shrink-0 text-gray-400 dark:text-slate-500" />
                          )}
                        </button>

                        {expanded && (
                          <div className="border-t border-gray-100 px-3 pb-3 pt-2 dark:border-slate-800">
                            <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                              Disponibilidad por bodega
                            </p>
                            {warehousesLoading && warehouseRows.length === 0 ? (
                              <div className="flex items-center gap-2 py-3 text-xs text-gray-500 dark:text-slate-400">
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                Cargando bodegas...
                              </div>
                            ) : warehouseRows.length === 0 ? (
                              <p className="py-3 text-xs text-gray-500 dark:text-slate-400">
                                No hay bodegas activas registradas para esta empresa.
                              </p>
                            ) : (
                              <table className="mt-2 w-full text-xs">
                                <thead>
                                  <tr className="border-b border-gray-100 text-[9px] uppercase tracking-wider text-gray-400 dark:border-slate-800 dark:text-slate-500">
                                    <th className="py-1.5 text-left font-medium">
                                      Bodega
                                    </th>
                                    <th className="py-1.5 text-right font-medium">
                                      Disponible
                                    </th>
                                    <th className="w-36 py-1.5 text-right font-medium">
                                      Cantidad
                                    </th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {warehouseRows.map((row) => {
                                    const available = row.available;
                                    const quantity =
                                      warehouseQuantities[`${variant.id}:${row.id}`] ?? 0;
                                    return (
                                      <tr
                                        key={row.id}
                                        className="border-b border-gray-50 last:border-0 dark:border-slate-800/60"
                                      >
                                        <td className="py-2">
                                          <span className="inline-flex items-center gap-1.5 text-xs text-gray-700 dark:text-slate-300">
                                            <Store className="h-3.5 w-3.5 shrink-0 text-gray-400 dark:text-slate-500" />
                                            <span>
                                              <span className="block">{row.label}</span>
                                              {!row.isUnassigned && (
                                                <span className="block text-[9px] text-gray-400 dark:text-slate-500">
                                                  {row.code}
                                                </span>
                                              )}
                                            </span>
                                          </span>
                                        </td>
                                        <td className="py-2 text-right">
                                          <span
                                            className={cn(
                                              'block text-xs font-medium',
                                              available > 0
                                                ? 'text-gray-800 dark:text-slate-200'
                                                : 'text-red-600 dark:text-red-400'
                                            )}
                                          >
                                            {available}
                                          </span>
                                          {available <= 0 && (
                                            <span className="block text-[9px] text-red-500 dark:text-red-400">
                                              Sin stock
                                            </span>
                                          )}
                                        </td>
                                        <td className="py-2">
                                          <div className="flex items-center justify-end gap-1">
                                            <button
                                              type="button"
                                              disabled={available <= 0 || quantity <= 0}
                                              onClick={() =>
                                                updateWarehouseQuantity(
                                                  variant,
                                                  row,
                                                  quantity - 1
                                                )
                                              }
                                              className="flex h-7 w-7 items-center justify-center rounded-md border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                              aria-label={`Disminuir ${variant.name} en ${row.label}`}
                                            >
                                              <Minus className="h-3 w-3" />
                                            </button>
                                            <span className="w-8 text-center text-sm font-medium text-gray-900 dark:text-slate-100">
                                              {quantity}
                                            </span>
                                            <button
                                              type="button"
                                              disabled={
                                                available <= 0 ||
                                                quantity >= available
                                              }
                                              onClick={() =>
                                                updateWarehouseQuantity(
                                                  variant,
                                                  row,
                                                  quantity + 1
                                                )
                                              }
                                              className="flex h-7 w-7 items-center justify-center rounded-md border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                              aria-label={`Aumentar ${variant.name} en ${row.label}`}
                                            >
                                              <Plus className="h-3 w-3" />
                                            </button>
                                          </div>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-md border border-gray-200 bg-gray-50 px-3 py-2.5 text-xs dark:border-slate-700 dark:bg-slate-800/50">
                <div>
                  <p className="text-[10px] text-gray-500 dark:text-slate-400">
                    Cantidad total
                  </p>
                  <p className="mt-0.5 font-semibold text-gray-900 dark:text-slate-100">
                    {dialogTotalUnits} unidades
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-gray-500 dark:text-slate-400">
                    Bodegas de origen
                  </p>
                  <p className="mt-0.5 font-semibold text-gray-900 dark:text-slate-100">
                    {originWarehousesCount}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-gray-500 dark:text-slate-400">
                    Total del producto
                  </p>
                  <p className="mt-0.5 font-semibold text-gray-900 dark:text-slate-100">
                    {formatOrderMoney(dialogTotal)}
                  </p>
                </div>
              </div>

              <p className="text-[10px] text-gray-400 dark:text-slate-500">
                El stock disponible refleja las existencias registradas en las bodegas de la
                empresa y se valida nuevamente al confirmar el pedido.
              </p>
              </div>

              <DialogFooter className="shrink-0 gap-2 sm:space-x-0">
                <Button variant="ghost" onClick={closeVariantDialog}>
                  Cancelar
                </Button>
                <Button
                  onClick={handleAddFromDialog}
                  disabled={dialogTotalUnits === 0}
                  className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
                >
                  Agregar al pedido
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
