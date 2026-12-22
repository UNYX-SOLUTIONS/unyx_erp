// frontend/src/features/warehouse/inventory/components/InventoryPageContent.tsx

'use client';

import { useCallback, useMemo, useState } from 'react';
import { Download, RefreshCw, Building2 } from 'lucide-react';
import { toast } from 'sonner';
import { DataTablePagination } from '@/components/data-table/DataTablePagination';
import { Button } from '@/components/ui/button';
import { useDebounce } from '@/hooks/useDebounce';
import { cn } from '@/lib/utils';
import {
  useInventoryLocalState,
  useInventoryProducts,
  useInventoryWarehouses,
} from '../hooks/useInventoryData';
import type {
  InventoryProduct,
  InventoryVariant,
} from '../types/inventory.types';
import { getVariantAllocations } from '../utils/inventory-local';
import { InventoryDetailSheet } from './InventoryDetailSheet';
import { InventoryFilters } from './InventoryFilters';
import { InventorySummaryCards } from './InventorySummaryCards';
import { InventoryTable } from './InventoryTable';
import { ManageLocationsDialog } from './ManageLocationsDialog';
import { InventoryAdjustmentSheet } from '@/features/warehouse/movements/components/InventoryAdjustmentSheet';
import { getBlockedQuantity } from '@/features/warehouse/movements/utils/movements-local';
import { ContificoStatusBadge } from '@/features/warehouse/components/ContificoStatusBadge';
import {
  WarehouseQrLabelDialog,
  formatProductVariantDescription,
} from '@/features/warehouse/components/WarehouseQrLabelDialog';

interface DetailTarget {
  product: InventoryProduct;
  variant: InventoryVariant;
}

interface ManageTarget {
  product: InventoryProduct;
  variant: InventoryVariant;
}

interface QrTarget {
  labelCode: string;
  labelDescription: string;
  qrValue: string;
  subtitle: string;
}

const numberFormatter = new Intl.NumberFormat('es-EC');

function csvEscape(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function InventoryPageContent() {
  const productsQuery = useInventoryProducts();
  const { warehouses, defaultWarehouse } = useInventoryWarehouses();
  const local = useInventoryLocalState();

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [category, setCategory] = useState('all');
  const [availability, setAvailability] = useState('all');
  const [warehouseFilter, setWarehouseFilter] = useState('all');
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);
  const [detailTarget, setDetailTarget] = useState<DetailTarget | null>(null);
  const [manageTarget, setManageTarget] = useState<ManageTarget | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<DetailTarget | null>(null);
  const [qrTarget, setQrTarget] = useState<QrTarget | null>(null);

  const products = useMemo(() => productsQuery.data ?? [], [productsQuery.data]);
  const defaultWarehouseId = defaultWarehouse?.id ?? null;

  const categoryOptions = useMemo(() => {
    const categories = new Set<string>();
    for (const product of products) {
      const label = product.line ?? product.category ?? product.subcategory;
      if (label) {
        categories.add(label);
      }
    }
    return [
      { label: 'Todas las categorías', value: 'all' },
      ...Array.from(categories)
        .sort((a, b) => a.localeCompare(b))
        .map((label) => ({ label, value: label })),
    ];
  }, [products]);

  const warehouseOptions = useMemo(
    () => [
      { label: 'Todas las bodegas', value: 'all' },
      ...warehouses.map((warehouse) => ({
        label: `${warehouse.code} — ${warehouse.name}`,
        value: warehouse.id,
      })),
    ],
    [warehouses]
  );

  const unavailableBySku = useMemo(() => {
    const map: Record<string, number> = {};
    for (const product of products) {
      for (const variant of product.variants) {
        const dbByWarehouse =
          local.unavailable[variant.id] ?? local.unavailable[variant.sku] ?? {};
        const dbSum = Object.values(dbByWarehouse).reduce(
          (sum, qty) => sum + Math.max(0, qty),
          0
        );
        const movSum = getBlockedQuantity(local.movements, variant.sku);
        const total = Math.max(dbSum, movSum);
        if (total > 0) {
          map[variant.sku] = total;
        }
      }
    }
    return map;
  }, [local.movements, local.unavailable, products]);

  const reservedForProduct = useCallback(
    (product: InventoryProduct) =>
      product.variants.reduce(
        (sum, variant) => sum + (local.reservedBySku[variant.sku] ?? 0),
        0
      ),
    [local.reservedBySku]
  );

  const unavailableForProduct = useCallback(
    (product: InventoryProduct) =>
      product.variants.reduce(
        (sum, variant) => sum + (unavailableBySku[variant.sku] ?? 0),
        0
      ),
    [unavailableBySku]
  );

  const productHasWarehouse = useCallback(
    (product: InventoryProduct, warehouseId: string) =>
      product.variants.some((variant) =>
        getVariantAllocations(
          variant,
          local.distributions[variant.id] ?? local.distributions[variant.sku],
          defaultWarehouseId
        ).some(
          (allocation) =>
            allocation.warehouseId === warehouseId && allocation.quantity > 0
        )
      ),
    [defaultWarehouseId, local.distributions]
  );

  const filteredProducts = useMemo(() => {
    const query = debouncedSearch.trim().toLowerCase();
    return products.filter((product) => {
      if (category !== 'all') {
        const candidates = [product.line, product.category, product.subcategory]
          .filter((value): value is string => Boolean(value))
          .map((value) => value.toLowerCase());
        if (!candidates.includes(category.toLowerCase())) {
          return false;
        }
      }
      if (warehouseFilter !== 'all' && !productHasWarehouse(product, warehouseFilter)) {
        return false;
      }
      const reserved = product.variants.reduce(
        (sum, variant) => sum + (local.reservedBySku[variant.sku] ?? 0),
        0
      );
      const unavailable = product.variants.reduce(
        (sum, variant) => sum + (unavailableBySku[variant.sku] ?? 0),
        0
      );
      const available = Math.max(0, product.physicalStock - reserved - unavailable);
      if (availability === 'available' && available <= 0) {
        return false;
      }
      if (availability === 'out' && available > 0) {
        return false;
      }
      if (availability === 'low' && (available <= 0 || available > 5)) {
        return false;
      }
      if (query) {
        const haystack = [
          product.name,
          product.sku,
          product.line,
          product.category,
          product.subcategory,
          ...product.variants.map((variant) => variant.sku),
          ...product.variants.map((variant) => variant.name),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [
    availability,
    category,
    debouncedSearch,
    local.reservedBySku,
    productHasWarehouse,
    products,
    unavailableBySku,
    warehouseFilter,
  ]);

  const summary = useMemo(() => {
    const activeVariants = products.reduce(
      (sum, product) => sum + product.variantCount,
      0
    );
    const physicalStock = products.reduce(
      (sum, product) => sum + product.physicalStock,
      0
    );
    const reservedStock = products.reduce(
      (sum, product) => sum + reservedForProduct(product),
      0
    );
    const unavailableStock = products.reduce(
      (sum, product) => sum + unavailableForProduct(product),
      0
    );
    return {
      activeVariants,
      physicalStock,
      reservedStock,
      unavailableStock,
      availableStock: Math.max(0, physicalStock - reservedStock - unavailableStock),
    };
  }, [products, reservedForProduct, unavailableForProduct]);

  const pageProducts = filteredProducts.slice(
    pageIndex * pageSize,
    pageIndex * pageSize + pageSize
  );

  const resetPage = () => {
    setPageIndex(0);
    setExpandedProductId(null);
  };

  const clearFilters = () => {
    setSearch('');
    setCategory('all');
    setAvailability('all');
    setWarehouseFilter('all');
    resetPage();
  };

  const hasFilters =
    Boolean(search.trim()) ||
    category !== 'all' ||
    availability !== 'all' ||
    warehouseFilter !== 'all';

  const openDetail = (product: InventoryProduct, variant?: InventoryVariant) => {
    const target = variant ?? product.variants[0];
    if (!target) {
      return;
    }
    setDetailTarget({ product, variant: target });
  };

  const openManage = (product: InventoryProduct, variant?: InventoryVariant) => {
    const target = variant ?? product.variants[0];
    if (!target) {
      return;
    }
    setManageTarget({ product, variant: target });
  };

  const openAdjust = (product: InventoryProduct, variant?: InventoryVariant) => {
    const target = variant ?? product.variants[0];
    if (!target) {
      return;
    }
    setDetailTarget(null);
    setAdjustTarget({ product, variant: target });
  };

  const openProductQr = useCallback((product: InventoryProduct) => {
    const singleVariant =
      product.variants.length === 1 ? product.variants[0] : null;
    const description = singleVariant
      ? formatProductVariantDescription(
          product.name,
          singleVariant.name,
          singleVariant.color
        )
      : product.name;
    setQrTarget({
      labelCode: (singleVariant?.sku || product.sku || product.id).trim().toUpperCase(),
      labelDescription: description,
      qrValue: String(product.id),
      subtitle: description,
    });
  }, []);

  const openVariantQr = useCallback(
    (product: InventoryProduct, variant: InventoryVariant) => {
      const description = formatProductVariantDescription(
        product.name,
        variant.name,
        variant.color
      );
      setQrTarget({
        labelCode: (variant.sku || product.sku || product.id).trim().toUpperCase(),
        labelDescription: description,
        qrValue: String(product.id),
        subtitle: description,
      });
    },
    []
  );

  const exportCsv = () => {
    const header = [
      'Producto',
      'SKU producto',
      'Variante',
      'SKU variante',
      'Stock fisico',
      'Reservado',
      'No disponible',
      'Disponible',
      'Bodegas',
    ];
    const lines = [header.map(csvEscape).join(',')];
    for (const product of filteredProducts) {
      for (const variant of product.variants) {
        const reserved = local.reservedBySku[variant.sku] ?? 0;
        const unavailable = unavailableBySku[variant.sku] ?? 0;
        const allocations = getVariantAllocations(
          variant,
          local.distributions[variant.id] ?? local.distributions[variant.sku],
          defaultWarehouseId
        );
        const codes = allocations
          .map(
            (allocation) =>
              warehouses.find((warehouse) => warehouse.id === allocation.warehouseId)
                ?.code ?? allocation.warehouseId
          )
          .join(' | ');
        lines.push(
          [
            product.name,
            product.sku,
            variant.name,
            variant.sku,
            variant.physicalStock,
            reserved,
            unavailable,
            Math.max(0, variant.physicalStock - reserved - unavailable),
            codes,
          ]
            .map(csvEscape)
            .join(',')
        );
      }
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `inventario-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Inventario exportado.');
  };

  const refresh = () => {
    void productsQuery.refetch();
    local.reloadReservations();
    toast.success('Inventario actualizado.');
  };

  const manageAllocations = manageTarget
    ? getVariantAllocations(
        manageTarget.variant,
        local.distributions[manageTarget.variant.id] ??
          local.distributions[manageTarget.variant.sku],
        defaultWarehouseId
      )
    : [];

  if (productsQuery.isError) {
    return (
      <div className="mx-auto max-w-[1600px] space-y-4">
        <div className="flex flex-col items-center justify-center rounded-lg border border-gray-200 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm text-gray-600 dark:text-slate-300">
            No se pudo cargar el inventario. Verifica la conexión con el backend.
          </p>
          <Button
            variant="outline"
            onClick={() => void productsQuery.refetch()}
            className="mt-3 gap-2"
          >
            <RefreshCw className="h-4 w-4" />
            Reintentar
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1600px] space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
            Inventario
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
            Consulta las existencias y ubicaciones de los productos por bodega.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <ContificoStatusBadge />
          <div className="relative">
            <Building2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
            <select
              value={warehouseFilter}
              onChange={(event) => {
                setWarehouseFilter(event.target.value);
                resetPage();
              }}
              className="h-9 rounded-md border border-gray-200 bg-white pl-8 pr-3 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {warehouseOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={exportCsv}
            className="gap-1.5"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={refresh}
            className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Actualizar stock
          </Button>
        </div>
      </div>

      <InventorySummaryCards summary={summary} />

      <InventoryFilters
        search={search}
        onSearchChange={(value) => {
          setSearch(value);
          resetPage();
        }}
        category={category}
        onCategoryChange={(value) => {
          setCategory(value);
          resetPage();
        }}
        categoryOptions={categoryOptions}
        availability={availability}
        onAvailabilityChange={(value) => {
          setAvailability(value);
          resetPage();
        }}
        warehouse={warehouseFilter}
        onWarehouseChange={(value) => {
          setWarehouseFilter(value);
          resetPage();
        }}
        warehouseOptions={warehouseOptions}
        onClear={clearFilters}
        hasFilters={hasFilters}
      />

      <InventoryTable
        products={pageProducts}
        isLoading={productsQuery.isLoading}
        reservedBySku={local.reservedBySku}
        unavailableBySku={unavailableBySku}
        distributions={local.distributions}
        warehouses={warehouses}
        defaultWarehouseId={defaultWarehouseId}
        expandedProductId={expandedProductId}
        onToggleExpand={(productId) =>
          setExpandedProductId((current) => (current === productId ? null : productId))
        }
        onViewProduct={(product) => openDetail(product)}
        onViewVariant={openDetail}
        onEditVariant={openDetail}
        onManageLocations={openManage}
        onAdjustInventory={openAdjust}
        onGenerateProductQr={openProductQr}
        onGenerateVariantQr={openVariantQr}
        footer={
          <DataTablePagination
            page={pageIndex + 1}
            pageSize={pageSize}
            total={filteredProducts.length}
            onPageChange={(page) => {
              setPageIndex(page - 1);
              setExpandedProductId(null);
            }}
            onPageSizeChange={(nextPageSize) => {
              setPageSize(nextPageSize);
              setPageIndex(0);
              setExpandedProductId(null);
            }}
            itemLabel="productos"
          />
        }
      />

      <div className="flex items-center justify-between text-[11px] text-gray-400 dark:text-slate-500">
        <span>
          {numberFormatter.format(summary.activeVariants)} variantes ·{' '}
          {numberFormatter.format(summary.physicalStock)} unidades físicas
        </span>
        <span>
          {numberFormatter.format(summary.reservedStock)} reservadas ·{' '}
          {numberFormatter.format(summary.availableStock)} disponibles
        </span>
      </div>

      <InventoryDetailSheet
        open={Boolean(detailTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDetailTarget(null);
          }
        }}
        product={detailTarget?.product ?? null}
        variant={detailTarget?.variant ?? null}
        warehouses={warehouses}
        distributions={local.distributions}
        unavailable={local.unavailable}
        defaultWarehouseId={defaultWarehouseId}
        reservedBySku={local.reservedBySku}
        reservations={local.reservations}
        movements={local.movements}
        onSaveDistribution={local.saveDistribution}
        onAdjustInventory={openAdjust}
        onRefresh={refresh}
      />

      <InventoryAdjustmentSheet
        open={Boolean(adjustTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setAdjustTarget(null);
          }
        }}
        products={products}
        warehouses={warehouses}
        distributions={local.distributions}
        unavailable={local.unavailable}
        defaultWarehouseId={defaultWarehouseId}
        reservedBySku={local.reservedBySku}
        movements={local.movements}
        initialProduct={adjustTarget?.product ?? null}
        initialVariant={adjustTarget?.variant ?? null}
        onRegister={local.registerMovement}
      />

      <ManageLocationsDialog
        open={Boolean(manageTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setManageTarget(null);
          }
        }}
        product={manageTarget?.product ?? null}
        variant={manageTarget?.variant ?? null}
        warehouses={warehouses}
        allocations={manageAllocations}
        onSaved={() => {
          toast.success('Distribución de ubicaciones actualizada.');
          refresh();
        }}
      />

      <WarehouseQrLabelDialog
        open={Boolean(qrTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setQrTarget(null);
          }
        }}
        variant="product"
        labelCode={qrTarget?.labelCode ?? ''}
        labelDescription={qrTarget?.labelDescription}
        qrValue={qrTarget?.qrValue ?? ''}
        subtitle={qrTarget?.subtitle}
      />
    </div>
  );
}
