// frontend/src/features/warehouse/inventory/components/InventoryTable.tsx

'use client';

import { useMemo, type ReactNode } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { Boxes, ChevronRight, Package } from 'lucide-react';
import { DataTable } from '@/components/data-table/DataTable';
import { DataTableEmptyState } from '@/components/data-table/DataTableEmptyState';
import type { Warehouse } from '@/features/warehouses/types/warehouse-types';
import type {
  InventoryProduct,
  InventoryVariant,
} from '../types/inventory.types';
import { InventoryActions } from './InventoryActions';
import { InventoryVariantsPanel } from './InventoryVariantsPanel';
import {
  CodeChips,
  StockValue,
  Thumb,
  productCodes,
  productReserved,
} from './InventoryTablePrimitives';

interface Props {
  products: InventoryProduct[];
  isLoading: boolean;
  reservedBySku: Record<string, number>;
  unavailableBySku?: Record<string, number>;
  distributions: Record<string, Record<string, number>>;
  warehouses: Warehouse[];
  defaultWarehouseId: string | null;
  expandedProductId: string | null;
  onToggleExpand: (productId: string) => void;
  onViewProduct: (product: InventoryProduct) => void;
  onViewVariant: (product: InventoryProduct, variant: InventoryVariant) => void;
  onEditVariant: (product: InventoryProduct, variant: InventoryVariant) => void;
  onManageLocations: (product: InventoryProduct, variant: InventoryVariant) => void;
  onAdjustInventory?: (product: InventoryProduct, variant: InventoryVariant) => void;
  onGenerateProductQr: (product: InventoryProduct) => void;
  onGenerateVariantQr: (product: InventoryProduct, variant: InventoryVariant) => void;
  footer?: ReactNode;
}

const EMPTY_MAP: Record<string, number> = {};

export function InventoryTable({
  products,
  isLoading,
  reservedBySku,
  unavailableBySku = EMPTY_MAP,
  distributions,
  warehouses,
  defaultWarehouseId,
  expandedProductId,
  onToggleExpand,
  onViewProduct,
  onViewVariant,
  onEditVariant,
  onManageLocations,
  onAdjustInventory,
  onGenerateProductQr,
  onGenerateVariantQr,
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
        header: 'Producto / SKU',
        size: 340,
        enableSorting: false,
        cell: ({ row }) => {
          const product = row.original;
          return (
            <div className="flex min-w-0 items-center gap-3">
              <ChevronRight className="h-4 w-4 shrink-0 text-gray-400 transition-transform duration-200 group-data-[expanded=true]:rotate-90 dark:text-slate-500" />
              <Thumb imageUrl={product.imageUrl} name={product.name} size="md" />
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onViewProduct(product);
                  }}
                  className="block max-w-full truncate text-left text-sm font-medium text-gray-900 hover:text-blue-700 hover:underline dark:text-slate-100 dark:hover:text-blue-400"
                >
                  {product.name}
                </button>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-gray-500 dark:text-slate-400">
                  <span>{product.sku}</span>
                  <span className="inline-flex items-center gap-1">
                    <Boxes className="h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />
                    {product.variantCount}{' '}
                    {product.variantCount === 1 ? 'variante' : 'variantes'}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-blue-600">{product.line}</p>
              </div>
            </div>
          );
        },
      },
      {
        id: 'physical',
        header: () => <span className="block text-right">Stock físico</span>,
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
        header: () => <span className="block text-right">Reservado</span>,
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
        header: () => <span className="block text-right">No disponible</span>,
        size: 110,
        enableSorting: false,
        cell: ({ row }) => (
          <div className="text-right">
            <StockValue
              value={productReserved(row.original, unavailableBySku)}
              mutedZero
            />
          </div>
        ),
      },
      {
        id: 'available',
        header: () => <span className="block text-right">Disponible</span>,
        size: 100,
        enableSorting: false,
        cell: ({ row }) => {
          const reserved = productReserved(row.original, reservedBySku);
          const unavailable = productReserved(row.original, unavailableBySku);
          return (
            <div className="text-right">
              <StockValue
                value={Math.max(
                  0,
                  row.original.physicalStock - reserved - unavailable
                )}
              />
            </div>
          );
        },
      },
      {
        id: 'warehouses',
        header: () => <span className="block text-right">Bodegas</span>,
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
        header: () => <span className="block text-right">Acciones</span>,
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
                onAdjustInventory={
                  onAdjustInventory
                    ? () => {
                        const variant = product.variants[0];
                        if (variant) {
                          onAdjustInventory(product, variant);
                        }
                      }
                    : undefined
                }
                onGenerateQr={() => onGenerateProductQr(product)}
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
      onAdjustInventory,
      onGenerateProductQr,
      onManageLocations,
      onViewProduct,
      reservedBySku,
      unavailableBySku,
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
        <InventoryVariantsPanel
          product={product}
          reservedBySku={reservedBySku}
          unavailableBySku={unavailableBySku}
          distributions={distributions}
          defaultWarehouseId={defaultWarehouseId}
          codeById={codeById}
          onViewVariant={onViewVariant}
          onEditVariant={onEditVariant}
          onManageLocations={onManageLocations}
          onGenerateQr={onGenerateVariantQr}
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
