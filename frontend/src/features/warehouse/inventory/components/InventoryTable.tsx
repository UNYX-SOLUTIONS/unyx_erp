// frontend/src/features/warehouse/inventory/components/InventoryTable.tsx

'use client';

import { useMemo, type ReactNode } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { ChevronDown, Package } from 'lucide-react';
import { DataTable } from '@/components/data-table/DataTable';
import { DataTableEmptyState } from '@/components/data-table/DataTableEmptyState';
import { TableCell, TableRow } from '@/components/ui/table';
import type { Warehouse } from '@/features/warehouses/types/warehouse-types';
import { cn } from '@/lib/utils';
import type {
  InventoryProduct,
  InventoryVariant,
} from '../types/inventory.types';
import {
  getVariantAllocations,
  getWarehouseCodes,
} from '../utils/inventory-local';
import { InventoryActions } from './InventoryActions';

interface Props {
  products: InventoryProduct[];
  isLoading: boolean;
  reservedBySku: Record<string, number>;
  distributions: Record<string, Record<string, number>>;
  warehouses: Warehouse[];
  defaultWarehouseId: string | null;
  expandedProductId: string | null;
  onToggleExpand: (productId: string) => void;
  onViewProduct: (product: InventoryProduct) => void;
  onViewVariant: (product: InventoryProduct, variant: InventoryVariant) => void;
  onManageLocations: (product: InventoryProduct, variant: InventoryVariant) => void;
  footer?: ReactNode;
}

const numberFormatter = new Intl.NumberFormat('es-EC');

function reservedForSku(sku: string, reservedBySku: Record<string, number>): number {
  return reservedBySku[sku] ?? 0;
}

function productReserved(
  product: InventoryProduct,
  reservedBySku: Record<string, number>
): number {
  return product.variants.reduce(
    (sum, variant) => sum + reservedForSku(variant.sku, reservedBySku),
    0
  );
}

function variantCodes(
  variant: InventoryVariant,
  distributions: Record<string, Record<string, number>>,
  defaultWarehouseId: string | null,
  codeById: Map<string, string>
): string[] {
  return getWarehouseCodes(
    getVariantAllocations(variant, distributions[variant.id], defaultWarehouseId),
    codeById
  );
}

function productCodes(
  product: InventoryProduct,
  distributions: Record<string, Record<string, number>>,
  defaultWarehouseId: string | null,
  codeById: Map<string, string>
): string[] {
  const codes = new Set<string>();
  for (const variant of product.variants) {
    for (const code of variantCodes(variant, distributions, defaultWarehouseId, codeById)) {
      codes.add(code);
    }
  }
  return Array.from(codes);
}

function Thumb({ imageUrl, name }: { imageUrl: string | null; name: string }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800">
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

function CodeChips({ codes }: { codes: string[] }) {
  if (codes.length === 0) {
    return <span className="text-xs text-gray-400 dark:text-slate-500">Sin asignar</span>;
  }
  return (
    <span className="flex flex-wrap gap-1">
      {codes.slice(0, 3).map((code) => (
        <span
          key={code}
          className="rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[9px] font-medium text-gray-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400"
        >
          {code}
        </span>
      ))}
      {codes.length > 3 && (
        <span className="text-[9px] text-gray-400">+{codes.length - 3}</span>
      )}
    </span>
  );
}

function StockValue({ value, mutedZero = false }: { value: number; mutedZero?: boolean }) {
  return (
    <span
      className={cn(
        'text-sm font-medium',
        value === 0 && mutedZero
          ? 'text-gray-400 dark:text-slate-500'
          : 'text-gray-900 dark:text-slate-100'
      )}
    >
      {numberFormatter.format(value)}
    </span>
  );
}

export function InventoryTable({
  products,
  isLoading,
  reservedBySku,
  distributions,
  warehouses,
  defaultWarehouseId,
  expandedProductId,
  onToggleExpand,
  onViewProduct,
  onViewVariant,
  onManageLocations,
  footer,
}: Props) {
  const codeById = useMemo(
    () => new Map(warehouses.map((warehouse) => [warehouse.id, warehouse.code])),
    [warehouses]
  );

  const columns = useMemo<ColumnDef<InventoryProduct, unknown>[]>(
    () => [
      {
        id: 'product',
        header: () => <span className="block font-bold">Producto / SKU</span>,
        size: 340,
        enableSorting: false,
        cell: ({ row }) => {
          const product = row.original;
          const expanded = expandedProductId === product.id;
          return (
            <div className="flex min-w-0 items-center gap-3">
              <ChevronDown
                className={cn(
                  'h-4 w-4 shrink-0 text-gray-400 transition-transform dark:text-slate-500',
                  !expanded && '-rotate-90'
                )}
              />
              <Thumb imageUrl={product.imageUrl} name={product.name} />
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onViewProduct(product);
                  }}
                  className="truncate text-left text-sm font-semibold text-gray-900 hover:text-blue-700 hover:underline dark:text-slate-100 dark:hover:text-blue-400"
                >
                  {product.name}
                </button>
                <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-gray-500 dark:text-slate-400">
                  <span className="rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 font-medium dark:border-slate-700 dark:bg-slate-800/60">
                    {product.variantCount} {product.variantCount === 1 ? 'variante' : 'variantes'}
                  </span>
                  <span className="font-medium uppercase">{product.sku}</span>
                  {product.line && <span>· {product.line}</span>}
                </p>
              </div>
            </div>
          );
        },
      },
      {
        id: 'physical',
        header: () => <span className="block text-right font-bold">Stock físico</span>,
        size: 110,
        enableSorting: false,
        cell: ({ row }) => (
          <div className="text-right">
            <StockValue value={row.original.physicalStock} />
          </div>
        ),
      },
      {
        id: 'reserved',
        header: () => <span className="block text-right font-bold">Reservado</span>,
        size: 100,
        enableSorting: false,
        cell: ({ row }) => (
          <div className="text-right">
            <StockValue
              value={productReserved(row.original, reservedBySku)}
              mutedZero
            />
          </div>
        ),
      },
      {
        id: 'unavailable',
        header: () => <span className="block text-right font-bold">No disponible</span>,
        size: 110,
        enableSorting: false,
        cell: () => (
          <div className="text-right">
            <StockValue value={0} mutedZero />
          </div>
        ),
      },
      {
        id: 'available',
        header: () => <span className="block text-right font-bold">Disponible</span>,
        size: 100,
        enableSorting: false,
        cell: ({ row }) => {
          const reserved = productReserved(row.original, reservedBySku);
          return (
            <div className="text-right">
              <StockValue
                value={Math.max(0, row.original.physicalStock - reserved)}
              />
            </div>
          );
        },
      },
      {
        id: 'warehouses',
        header: () => <span className="block text-right font-bold">Bodegas</span>,
        size: 150,
        enableSorting: false,
        cell: ({ row }) => (
          <CodeChips
            codes={productCodes(
              row.original,
              distributions,
              defaultWarehouseId,
              codeById
            )}
          />
        ),
      },
      {
        id: 'actions',
        header: () => <span className="block text-right font-bold">Acciones</span>,
        size: 70,
        enableSorting: false,
        cell: ({ row }) => {
          const product = row.original;
          return (
            <div className="text-right">
              <InventoryActions
                onView={() => onViewProduct(product)}
                onManageLocations={() => {
                  const variant = product.variants[0];
                  if (variant) {
                    onManageLocations(product, variant);
                  }
                }}
              />
            </div>
          );
        },
      },
    ],
    [
      codeById,
      defaultWarehouseId,
      distributions,
      expandedProductId,
      onManageLocations,
      onViewProduct,
      reservedBySku,
    ]
  );

  return (
    <DataTable
      columns={columns}
      data={products}
      isLoading={isLoading}
      skeletonRows={8}
      onRowClick={(product) => onToggleExpand(product.id)}
      expandedRowId={expandedProductId}
      renderExpandedRows={(product) => (
        <InventoryVariantRows
          product={product}
          reservedBySku={reservedBySku}
          distributions={distributions}
          defaultWarehouseId={defaultWarehouseId}
          codeById={codeById}
          onViewVariant={onViewVariant}
          onManageLocations={onManageLocations}
        />
      )}
      getRowId={(product) => product.id}
      getRowClassName={(product) =>
        product.physicalStock === 0
          ? 'bg-gray-50/60 dark:bg-slate-900/40'
          : undefined
      }
      emptyState={
        <DataTableEmptyState
          icon={Package}
          title="No se encontraron productos"
          description="Ajusta los filtros o la búsqueda para ver resultados."
        />
      }
      footer={footer}
    />
  );
}

function InventoryVariantRows({
  product,
  reservedBySku,
  distributions,
  defaultWarehouseId,
  codeById,
  onViewVariant,
  onManageLocations,
}: {
  product: InventoryProduct;
  reservedBySku: Record<string, number>;
  distributions: Record<string, Record<string, number>>;
  defaultWarehouseId: string | null;
  codeById: Map<string, string>;
  onViewVariant: (product: InventoryProduct, variant: InventoryVariant) => void;
  onManageLocations: (product: InventoryProduct, variant: InventoryVariant) => void;
}) {
  return (
    <>
      {product.variants.map((variant) => {
        const reserved = reservedForSku(variant.sku, reservedBySku);
        return (
          <TableRow
            key={variant.id}
            className="border-b border-gray-100 bg-slate-50/50 hover:bg-slate-50 dark:border-slate-800/60 dark:bg-slate-900/40 dark:hover:bg-slate-800/50"
          >
            <TableCell className="border-l-2 border-l-blue-500/60 px-4 py-2.5 pl-14">
              <div className="flex min-w-0 items-center gap-3">
                <Thumb imageUrl={variant.imageUrl} name={variant.name} />
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onViewVariant(product, variant)}
                    className="truncate text-left text-[13px] font-medium text-gray-800 hover:text-blue-700 hover:underline dark:text-slate-200 dark:hover:text-blue-400"
                  >
                    {variant.name}
                  </button>
                  <p className="text-[10px] font-medium uppercase text-gray-400 dark:text-slate-500">
                    {variant.sku}
                  </p>
                </div>
              </div>
            </TableCell>
            <TableCell className="px-4 py-2.5 text-right">
              <StockValue value={variant.physicalStock} mutedZero />
            </TableCell>
            <TableCell className="px-4 py-2.5 text-right">
              <StockValue value={reserved} mutedZero />
            </TableCell>
            <TableCell className="px-4 py-2.5 text-right">
              <StockValue value={0} mutedZero />
            </TableCell>
            <TableCell className="px-4 py-2.5 text-right">
              <StockValue value={Math.max(0, variant.physicalStock - reserved)} />
            </TableCell>
            <TableCell className="px-4 py-2.5">
              <CodeChips
                codes={variantCodes(variant, distributions, defaultWarehouseId, codeById)}
              />
            </TableCell>
            <TableCell className="px-4 py-2.5 text-right">
              <InventoryActions
                onView={() => onViewVariant(product, variant)}
                onManageLocations={() => onManageLocations(product, variant)}
              />
            </TableCell>
          </TableRow>
        );
      })}
    </>
  );
}
