// frontend/src/features/warehouse/inventory/components/InventoryTablePrimitives.tsx

'use client';

import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import { cn } from '@/lib/utils';
import type {
  InventoryProduct,
  InventoryVariant,
} from '../types/inventory.types';
import {
  getVariantAllocations,
  getWarehouseCodes,
} from '../utils/inventory-local';

const numberFormatter = new Intl.NumberFormat('es-EC');

export function reservedForSku(
  sku: string,
  reservedBySku: Record<string, number>
): number {
  return reservedBySku[sku] ?? reservedBySku[sku.toUpperCase()] ?? 0;
}

export function productReserved(
  product: InventoryProduct,
  reservedBySku: Record<string, number>
): number {
  return product.variants.reduce(
    (sum, variant) => sum + reservedForSku(variant.sku, reservedBySku),
    0
  );
}

export function variantCodes(
  variant: InventoryVariant,
  distributions: Record<string, Record<string, number>>,
  defaultWarehouseId: string | null,
  codeById: Map<string, string>
): string[] {
  return getWarehouseCodes(
    getVariantAllocations(
      variant,
      distributions[variant.id] ?? distributions[variant.sku],
      defaultWarehouseId
    ),
    codeById
  );
}

export function productCodes(
  product: InventoryProduct,
  distributions: Record<string, Record<string, number>>,
  defaultWarehouseId: string | null,
  codeById: Map<string, string>
): string[] {
  const codes = new Set<string>();
  for (const variant of product.variants) {
    for (const code of variantCodes(
      variant,
      distributions,
      defaultWarehouseId,
      codeById
    )) {
      codes.add(code);
    }
  }
  return Array.from(codes);
}

export function Thumb({
  imageUrl,
  name,
  size = 'sm',
}: {
  imageUrl: string | null;
  name: string;
  size?: 'sm' | 'md';
}) {
  return <ProductThumbnail src={imageUrl} alt={name} size={size} />;
}

export function CodeChips({ codes }: { codes: string[] }) {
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

export function StockValue({
  value,
  mutedZero = false,
}: {
  value: number;
  mutedZero?: boolean;
}) {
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
