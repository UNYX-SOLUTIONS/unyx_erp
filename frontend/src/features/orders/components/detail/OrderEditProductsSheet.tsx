// frontend/src/features/orders/components/detail/OrderEditProductsSheet.tsx

'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShoppingCart,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useInventoryWarehouses } from '@/features/warehouse/inventory/hooks/useInventoryData';
import { cn } from '@/lib/utils';
import { useOrderCatalog, useUpdateOrderItems } from '../../hooks/useOrders';
import type {
  CreateOrderItemPayload,
  OrderCatalogProduct,
  OrderCatalogVariant,
  OrderDetailDto,
  OrderItemDto,
} from '../../types/order-api.types';
import type { PreparationAuthorization } from '../../types/order-payments.types';
import { getOrderErrorMessage } from '../../utils/errors';
import { formatOrderMoney } from '../../utils/format';
import { getAuthorizedQuantityByItem } from '../../utils/order-payments';

interface Props {
  order: OrderDetailDto;
  authorizations?: PreparationAuthorization[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface EditableOrderItem {
  key: string;
  existingItemId: string | null;
  isNew: boolean;
  originalQuantity: number | null;
  altosaProductId: string | null;
  altosaVariantId: string | null;
  productSku: string;
  variantSku: string;
  productName: string;
  variantName: string | null;
  productLine: string | null;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  taxRate: number;
  maxStock: number | null;
  originNote?: string;
}

interface WarehouseRow {
  id: string;
  code: string;
  label: string;
  available: number;
  isUnassigned?: boolean;
}

const UNASSIGNED_WAREHOUSE_ID = '__UNASSIGNED__';

function skuKey(sku: string): string {
  return sku.trim().toLowerCase();
}

function getStockMeta(stock: number): { label: string; tone: string } {
  if (stock <= 0) {
    return { label: 'Sin stock', tone: 'text-red-600 dark:text-red-400' };
  }
  if (stock <= 5) {
    return { label: 'Stock bajo', tone: 'text-amber-600 dark:text-amber-400' };
  }
  return { label: 'Disponible', tone: 'text-emerald-600 dark:text-emerald-400' };
}

function toEditableFromOrderItem(item: OrderItemDto): EditableOrderItem {
  return {
    key: skuKey(item.variantSku),
    existingItemId: item.id,
    isNew: false,
    originalQuantity: item.quantity,
    altosaProductId: item.altosaProductId,
    altosaVariantId: item.altosaVariantId,
    productSku: item.productSku,
    variantSku: item.variantSku,
    productName: item.productName,
    variantName: item.variantName,
    productLine: item.productLine,
    imageUrl: item.imageUrl,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    discountPercent: item.discountPercent,
    taxRate: item.taxRate,
    maxStock: null,
    originNote: item.notes ?? undefined,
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

export function OrderEditProductsSheet({
  order,
  authorizations = [],
  open,
  onOpenChange,
}: Props) {
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<EditableOrderItem[]>(() =>
    order.items.map(toEditableFromOrderItem)
  );
  const [dialogProduct, setDialogProduct] = useState<OrderCatalogProduct | null>(null);
  const [warehouseQuantities, setWarehouseQuantities] = useState<Record<string, number>>({});
  const [expandedVariantId, setExpandedVariantId] = useState<string | null>(null);

  const catalogQuery = useOrderCatalog(search);
  const { warehouses: companyWarehouses, isLoading: warehousesLoading } =
    useInventoryWarehouses();
  const updateOrderItems = useUpdateOrderItems(order.id);

  const products = useMemo(
    () => catalogQuery.data?.items ?? [],
    [catalogQuery.data?.items]
  );

  useEffect(() => {
    if (open) {
      setItems(order.items.map(toEditableFromOrderItem));
      setSearch('');
      setDialogProduct(null);
      setWarehouseQuantities({});
      setExpandedVariantId(null);
    }
  }, [open, order]);

  const authorizedByItemId = useMemo(
    () => getAuthorizedQuantityByItem(authorizations),
    [authorizations]
  );

  const catalogVariantBySku = useMemo(() => {
    const map = new Map<string, OrderCatalogVariant>();
    for (const product of products) {
      for (const variant of product.variants) {
        map.set(skuKey(variant.sku), variant);
      }
    }
    return map;
  }, [products]);

  const itemsBySku = useMemo(
    () => new Map(items.map((item) => [item.key, item])),
    [items]
  );

  const originalBySku = useMemo(
    () => new Map(order.items.map((item) => [skuKey(item.variantSku), item])),
    [order.items]
  );

  const removedOriginalItems = useMemo(
    () => order.items.filter((item) => !itemsBySku.has(skuKey(item.variantSku))),
    [order.items, itemsBySku]
  );

  const existingItems = useMemo(() => items.filter((item) => !item.isNew), [items]);
  const newItems = useMemo(() => items.filter((item) => item.isNew), [items]);

  const modifiedCount = useMemo(
    () =>
      existingItems.filter(
        (item) =>
          item.originalQuantity !== null && item.quantity !== item.originalQuantity
      ).length,
    [existingItems]
  );

  const hasChanges = useMemo(() => {
    if (newItems.length > 0 || removedOriginalItems.length > 0 || modifiedCount > 0) {
      return true;
    }
    return existingItems.some((item) => {
      const original = originalBySku.get(item.key);
      return (original?.notes ?? '') !== (item.originNote ?? '');
    });
  }, [newItems.length, removedOriginalItems.length, modifiedCount, existingItems, originalBySku]);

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
    const alreadyInOrder = product.variants.find((variant) =>
      itemsBySku.has(skuKey(variant.sku))
    );
    const withStock = [...product.variants]
      .filter((variant) => variant.stock > 0)
      .sort((a, b) => b.stock - a.stock);
    setExpandedVariantId(
      alreadyInOrder?.id ?? withStock[0]?.id ?? product.variants[0]?.id ?? null
    );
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

    setItems((current) => {
      const next = [...current];
      for (const variant of dialogProduct.variants) {
        const rows = getVariantWarehouseRows(variant);
        const pickedRows = rows
          .map((row) => ({
            row,
            qty: warehouseQuantities[`${variant.id}:${row.id}`] ?? 0,
          }))
          .filter((entry) => entry.qty > 0);
        const quantity = pickedRows.reduce((sum, entry) => sum + entry.qty, 0);
        if (quantity <= 0) {
          continue;
        }

        const originNote = `Origen: ${pickedRows
          .map((entry) => `${entry.row.code} (${entry.qty})`)
          .join(', ')}`;
        const key = skuKey(variant.sku);
        const existingIndex = next.findIndex((item) => item.key === key);

        if (existingIndex >= 0) {
          const existing = next[existingIndex];
          next[existingIndex] = {
            ...existing,
            quantity: Math.min(variant.stock, existing.quantity + quantity),
            maxStock: variant.stock,
            originNote,
          };
        } else {
          const original = originalBySku.get(key);
          next.push({
            key,
            existingItemId: original?.id ?? null,
            isNew: !original,
            originalQuantity: original?.quantity ?? null,
            altosaProductId: String(dialogProduct.id),
            altosaVariantId: String(variant.id),
            productSku: dialogProduct.sku ?? `ALT-${dialogProduct.id}`,
            variantSku: variant.sku,
            productName: dialogProduct.name,
            variantName: variant.name,
            productLine: dialogProduct.productLine,
            imageUrl: variant.imageUrl,
            quantity: Math.min(variant.stock, quantity),
            unitPrice: variant.price,
            discountPercent: original?.discountPercent ?? 0,
            taxRate: variant.taxRate,
            maxStock: variant.stock,
            originNote,
          });
        }
      }
      return next;
    });

    closeVariantDialog();
  };

  const resolveMaxStock = (item: EditableOrderItem): number | null => {
    const live = catalogVariantBySku.get(item.key);
    if (live) {
      return live.stock;
    }
    return item.maxStock;
  };

  const getMinAllowedQuantity = (item: EditableOrderItem): number => {
    const authorized = item.existingItemId
      ? (authorizedByItemId[item.existingItemId] ?? 0)
      : 0;
    return Math.max(1, authorized);
  };

  const handleUpdateQuantity = (key: string, nextQuantity: number) => {
    setItems((current) =>
      current.map((item) => {
        if (item.key !== key) {
          return item;
        }
        const minQty = getMinAllowedQuantity(item);
        const maxStock = resolveMaxStock(item);
        const clamped =
          maxStock !== null
            ? Math.max(minQty, Math.min(maxStock, nextQuantity))
            : Math.max(minQty, nextQuantity);
        return { ...item, quantity: clamped };
      })
    );
  };

  const handleRemoveItem = (key: string) => {
    const target = itemsBySku.get(key);
    if (!target) {
      return;
    }
    const authorized = target.existingItemId
      ? (authorizedByItemId[target.existingItemId] ?? 0)
      : 0;
    if (authorized > 0) {
      toast.error(
        `No puedes quitar ${target.productName} porque ya tiene ${authorized} uds. autorizadas.`
      );
      return;
    }
    setItems((current) => current.filter((item) => item.key !== key));
  };

  const handleRestoreOriginalItem = (original: OrderItemDto) => {
    setItems((current) => {
      const key = skuKey(original.variantSku);
      if (current.some((item) => item.key === key)) {
        return current;
      }
      return [...current, toEditableFromOrderItem(original)];
    });
  };

  const subtotal = items.reduce(
    (sum, item) =>
      sum + item.unitPrice * item.quantity * (1 - item.discountPercent / 100),
    0
  );
  const tax = items.reduce(
    (sum, item) =>
      sum +
      item.unitPrice *
        item.quantity *
        (1 - item.discountPercent / 100) *
        (item.taxRate / 100),
    0
  );
  const total = subtotal + tax;

  const handleSave = () => {
    if (items.length === 0) {
      toast.error('El pedido debe tener al menos un producto.');
      return;
    }

    const payloadItems: CreateOrderItemPayload[] = items.map((item) => ({
      ...(item.altosaProductId ? { altosaProductId: item.altosaProductId } : {}),
      ...(item.altosaVariantId ? { altosaVariantId: item.altosaVariantId } : {}),
      productSku: item.productSku,
      variantSku: item.variantSku,
      productName: item.productName,
      ...(item.variantName ? { variantName: item.variantName } : {}),
      ...(item.productLine ? { productLine: item.productLine } : {}),
      ...(item.imageUrl ? { imageUrl: item.imageUrl } : {}),
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discountPercent: item.discountPercent,
      taxRate: item.taxRate,
      ...(item.originNote ? { notes: item.originNote } : {}),
    }));

    updateOrderItems.mutate(
      { items: payloadItems },
      {
        onSuccess: () => {
          toast.success('Productos del pedido actualizados.');
          onOpenChange(false);
        },
        onError: (error) => {
          toast.error(
            getOrderErrorMessage(
              error,
              'No se pudieron actualizar los productos del pedido.'
            )
          );
        },
      }
    );
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-4xl"
        >
          <SheetHeader className="shrink-0 border-b border-gray-200 px-6 py-4 dark:border-slate-800">
            <SheetTitle className="text-base">
              Editar productos · #{order.number}
            </SheetTitle>
            <SheetDescription>
              Agrega nuevos productos desde el catálogo o modifica las cantidades de los que ya están en el pedido.
            </SheetDescription>
          </SheetHeader>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain bg-gray-50/70 px-6 py-5 dark:bg-slate-950/60">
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
                    {getOrderErrorMessage(
                      catalogQuery.error,
                      'No se pudieron cargar los productos.'
                    )}
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void catalogQuery.refetch()}
                  >
                    Reintentar
                  </Button>
                </div>
              )}

              {!catalogQuery.isLoading &&
                !catalogQuery.isError &&
                products.length === 0 && (
                  <div className="flex flex-col items-center justify-center gap-2 px-6 py-8 text-center">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 text-gray-400 dark:bg-slate-800 dark:text-slate-500">
                      <Search className="h-4 w-4" />
                    </span>
                    <p className="text-sm font-medium text-gray-700 dark:text-slate-200">
                      {search.trim()
                        ? 'No se encontraron productos'
                        : 'No hay productos disponibles'}
                    </p>
                    {search.trim() && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSearch('')}
                      >
                        Limpiar búsqueda
                      </Button>
                    )}
                  </div>
                )}

              {!catalogQuery.isLoading &&
                !catalogQuery.isError &&
                products.length > 0 && (
                  <ul className="max-h-72 overflow-auto">
                    {products.map((product) => {
                      const totalStock = product.variants.reduce(
                        (sum, variant) => sum + variant.stock,
                        0
                      );
                      const stock = getStockMeta(totalStock);
                      const imageUrl =
                        product.variants.find((variant) => variant.imageUrl)
                          ?.imageUrl ?? null;
                      const inOrderUnits = product.variants.reduce((sum, variant) => {
                        const existing = itemsBySku.get(skuKey(variant.sku));
                        return sum + (existing?.quantity ?? 0);
                      }, 0);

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
                              <span className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-sm font-medium text-gray-900 dark:text-slate-100">
                                  {product.name}
                                </span>
                                {inOrderUnits > 0 && (
                                  <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
                                    En pedido ({inOrderUnits})
                                  </span>
                                )}
                              </span>
                              <span className="mt-0.5 block text-xs text-gray-500 dark:text-slate-400">
                                {product.productLine ?? 'Sin línea'} ·{' '}
                                {product.variants.length}{' '}
                                {product.variants.length === 1
                                  ? 'variante'
                                  : 'variantes'}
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
                              <span
                                className={cn(
                                  'block text-[10px] font-medium',
                                  stock.tone
                                )}
                              >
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
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 p-4 dark:border-slate-700">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                    Productos del pedido
                  </p>
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600 dark:bg-slate-800 dark:text-slate-300">
                    {existingItems.length}{' '}
                    {existingItems.length === 1 ? 'existente' : 'existentes'}
                  </span>
                  {newItems.length > 0 && (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                      +{newItems.length} {newItems.length === 1 ? 'nuevo' : 'nuevos'}
                    </span>
                  )}
                  {modifiedCount > 0 && (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                      {modifiedCount}{' '}
                      {modifiedCount === 1 ? 'modificado' : 'modificados'}
                    </span>
                  )}
                </div>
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
                    El pedido no tiene productos seleccionados
                  </p>
                  <p className="text-xs text-gray-400 dark:text-slate-500">
                    Agrega al menos un producto desde el catálogo superior o restaura alguno quitado.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-xs">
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
                      {items.map((item) => {
                        const maxStock = resolveMaxStock(item);
                        const minQty = getMinAllowedQuantity(item);
                        const authorized = item.existingItemId
                          ? (authorizedByItemId[item.existingItemId] ?? 0)
                          : 0;
                        const isModified =
                          !item.isNew &&
                          item.originalQuantity !== null &&
                          item.quantity !== item.originalQuantity;
                        const lineSubtotal =
                          item.unitPrice *
                          item.quantity *
                          (1 - item.discountPercent / 100);

                        return (
                          <tr
                            key={item.key}
                            className={cn(
                              'border-b border-gray-100 last:border-0 dark:border-slate-800',
                              item.isNew && 'bg-emerald-50/40 dark:bg-emerald-500/5'
                            )}
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2.5">
                                <ProductThumb
                                  imageUrl={item.imageUrl}
                                  name={item.productName}
                                  className="h-8 w-8"
                                />
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[13px] font-medium text-gray-900 dark:text-slate-100">
                                      {item.productName}
                                    </span>
                                    {item.isNew ? (
                                      <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                                        Nuevo
                                      </span>
                                    ) : isModified ? (
                                      <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                                        Modificado
                                      </span>
                                    ) : (
                                      <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-gray-500 dark:bg-slate-800 dark:text-slate-400">
                                        En pedido
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-blue-600 dark:text-blue-400">
                                    {item.productSku}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3 text-gray-700 dark:text-slate-300">
                              <div>
                                {item.variantSku}
                                {item.variantName ? ` · ${item.variantName}` : ''}
                              </div>
                              {item.originNote && (
                                <div className="mt-0.5 text-[10px] text-gray-400 dark:text-slate-500">
                                  {item.originNote}
                                </div>
                              )}
                              {authorized > 0 && (
                                <div className="mt-0.5 text-[10px] text-amber-600 dark:text-amber-400">
                                  Mín. {authorized} uds. autorizadas
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-3">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  disabled={item.quantity <= minQty}
                                  onClick={() =>
                                    handleUpdateQuantity(item.key, item.quantity - 1)
                                  }
                                  className="flex h-6 w-6 items-center justify-center rounded border border-gray-200 text-xs hover:bg-gray-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                  aria-label={`Disminuir cantidad de ${item.productName}`}
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="w-8 text-center text-sm dark:text-slate-200">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  disabled={
                                    maxStock !== null && item.quantity >= maxStock
                                  }
                                  onClick={() =>
                                    handleUpdateQuantity(item.key, item.quantity + 1)
                                  }
                                  className="flex h-6 w-6 items-center justify-center rounded border border-gray-200 text-xs hover:bg-gray-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                  aria-label={`Aumentar cantidad de ${item.productName}`}
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                              {isModified && item.originalQuantity !== null && (
                                <p className="mt-0.5 text-center text-[9px] text-amber-600 dark:text-amber-400">
                                  Antes: {item.originalQuantity}
                                </p>
                              )}
                            </td>
                            <td className="px-3 py-3 text-right text-gray-700 dark:text-slate-300">
                              {formatOrderMoney(item.unitPrice)}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold text-gray-900 dark:text-slate-100">
                              {formatOrderMoney(lineSubtotal)}
                            </td>
                            <td className="px-3 py-3 text-center">
                              <button
                                type="button"
                                disabled={authorized > 0}
                                onClick={() => handleRemoveItem(item.key)}
                                title={
                                  authorized > 0
                                    ? 'Tiene unidades autorizadas para preparación'
                                    : `Quitar ${item.productName}`
                                }
                                className="rounded p-1.5 text-gray-400 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-500 dark:hover:bg-red-500/20"
                                aria-label={`Quitar ${item.productName}`}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-red-700 dark:text-red-400" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {removedOriginalItems.length > 0 && (
                <div className="border-t border-red-100 bg-red-50/50 px-4 py-3 dark:border-red-500/20 dark:bg-red-500/5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-300">
                    Productos que se quitarán al guardar ({removedOriginalItems.length})
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {removedOriginalItems.map((removed) => (
                      <li
                        key={removed.id}
                        className="flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-slate-300"
                      >
                        <span className="truncate line-through">
                          {removed.productName}
                          {removed.variantName ? ` — ${removed.variantName}` : ''} ({removed.variantSku} · {removed.quantity} uds.)
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRestoreOriginalItem(removed)}
                          className="inline-flex shrink-0 items-center gap-1 rounded border border-gray-200 bg-white px-2 py-1 text-[10px] font-medium text-gray-700 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Restaurar
                        </button>
                      </li>
                    ))}
                  </ul>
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
                    {Math.abs(total - order.totals.total) > 0.005 && (
                      <div className="flex justify-between text-[10px] text-gray-400 dark:text-slate-500">
                        <span>Total anterior</span>
                        <span>{formatOrderMoney(order.totals.total)}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-gray-200 bg-white px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs text-gray-500 dark:text-slate-400">
              {hasChanges
                ? `${existingItems.length} existentes · ${newItems.length} nuevos${
                    removedOriginalItems.length > 0
                      ? ` · ${removedOriginalItems.length} quitados`
                      : ''
                  }`
                : 'Sin cambios pendientes.'}
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={updateOrderItems.isPending}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={handleSave}
                disabled={
                  !hasChanges || items.length === 0 || updateOrderItems.isPending
                }
                className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
              >
                {updateOrderItems.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Guardar productos
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <Dialog
        open={Boolean(dialogProduct)}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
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
                      dialogProduct.variants.find((variant) => variant.imageUrl)
                        ?.imageUrl ?? null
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
                      {dialogProduct.variants.length === 1
                        ? 'variante'
                        : 'variantes'}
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
                      const currentInOrder = itemsBySku.get(skuKey(variant.sku));
                      const variantImage =
                        variant.imageUrl ??
                        dialogProduct.variants.find(
                          (candidate) => candidate.imageUrl
                        )?.imageUrl ??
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
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="truncate text-sm font-semibold text-gray-900 dark:text-slate-100">
                                  {variant.name}
                                </p>
                                {currentInOrder && (
                                  <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
                                    Ya en pedido ({currentInOrder.quantity})
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                                SKU: {variant.sku}
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                                {variant.stock}
                              </p>
                              <p className={cn('text-[10px] font-medium', stock.tone)}>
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
                                                  available <= 0 || quantity >= available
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

                <p className="text-[11px] text-gray-400 dark:text-slate-500">
                  El stock disponible refleja las existencias registradas en las bodegas de la empresa y se valida nuevamente al guardar los cambios.
                </p>
              </div>

              <DialogFooter className="shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={closeVariantDialog}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={handleAddFromDialog}
                  disabled={dialogTotalUnits === 0}
                  className="bg-blue-600 text-white hover:bg-blue-700"
                >
                  Agregar al pedido
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
