// frontend/src/features/warehouse/inventory/components/InventoryVariantsPanel.tsx

'use client';

import { useState } from 'react';
import { GripVertical } from 'lucide-react';
import { TableCell, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import type {
  InventoryProduct,
  InventoryVariant,
} from '../types/inventory.types';
import {
  orderVariantsById,
  useInventoryVariantsUiStore,
} from '../stores/inventory-variants-ui-store';
import {
  CodeChips,
  StockValue,
  Thumb,
  reservedForSku,
  variantCodes,
} from './InventoryTablePrimitives';
import { InventoryVariantsActions } from './InventoryVariantsActions';

interface Props {
  product: InventoryProduct;
  reservedBySku: Record<string, number>;
  unavailableBySku?: Record<string, number>;
  distributions: Record<string, Record<string, number>>;
  defaultWarehouseId: string | null;
  codeById: Map<string, string>;
  onViewVariant: (product: InventoryProduct, variant: InventoryVariant) => void;
  onEditVariant: (product: InventoryProduct, variant: InventoryVariant) => void;
  onManageLocations: (product: InventoryProduct, variant: InventoryVariant) => void;
  onGenerateQr: (product: InventoryProduct, variant: InventoryVariant) => void;
}

const EMPTY_MAP: Record<string, number> = {};

export function InventoryVariantsPanel({
  product,
  reservedBySku,
  unavailableBySku = EMPTY_MAP,
  distributions,
  defaultWarehouseId,
  codeById,
  onViewVariant,
  onEditVariant,
  onManageLocations,
  onGenerateQr,
}: Props) {
  const savedOrder = useInventoryVariantsUiStore(
    (state) => state.orderByProduct[product.id]
  );
  const setOrder = useInventoryVariantsUiStore((state) => state.setOrder);
  const variants = orderVariantsById(product.variants, savedOrder);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const resetDrag = () => {
    setDraggedId(null);
    setDragOverId(null);
  };

  const handleDrop = (targetId: string) => {
    if (!draggedId || draggedId === targetId) {
      resetDrag();
      return;
    }
    const ids = variants.map((variant) => variant.id);
    const from = ids.indexOf(draggedId);
    const to = ids.indexOf(targetId);
    if (from === -1 || to === -1) {
      resetDrag();
      return;
    }
    const next = [...ids];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setOrder(product.id, next);
    resetDrag();
  };

  return (
    <>
      {variants.map((variant, index) => {
        const reserved = reservedForSku(variant.sku, reservedBySku);
        const unavailable = reservedForSku(variant.sku, unavailableBySku);
        return (
          <TableRow
            key={variant.id}
            draggable
            onDragStart={(event) => {
              setDraggedId(variant.id);
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', variant.id);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = 'move';
              if (dragOverId !== variant.id) {
                setDragOverId(variant.id);
              }
            }}
            onDrop={(event) => {
              event.preventDefault();
              handleDrop(variant.id);
            }}
            onDragEnd={resetDrag}
            className={cn(
              'border-b border-gray-100 hover:bg-transparent dark:border-slate-800/60',
              index % 2 === 0
                ? 'bg-slate-50/80 dark:bg-slate-900/50'
                : 'bg-white dark:bg-slate-900',
              draggedId === variant.id && 'opacity-40',
              dragOverId === variant.id &&
                draggedId !== variant.id &&
                'ring-1 ring-inset ring-blue-400 dark:ring-blue-600'
            )}
          >
            <TableCell
              className={cn(
                'border-l-2 px-4 py-3 pl-16',
                variant.isActive
                  ? 'border-l-blue-500/60'
                  : 'border-l-slate-300/80 dark:border-l-slate-700'
              )}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  title="Arrastra para reordenar"
                  aria-label="Arrastra para reordenar"
                  className="shrink-0 cursor-grab text-gray-300 active:cursor-grabbing dark:text-slate-600"
                >
                  <GripVertical className="h-4 w-4" />
                </span>
                <Thumb imageUrl={variant.imageUrl ?? product.imageUrl} name={variant.name} />
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onViewVariant(product, variant)}
                    className="truncate text-left text-sm font-semibold leading-tight text-gray-900 hover:text-blue-700 hover:underline dark:text-slate-100 dark:hover:text-blue-400"
                  >
                    {variant.name}
                  </button>
                  <p className="mt-0.5 text-xs font-medium text-gray-500 dark:text-slate-400">
                    {variant.sku}
                  </p>
                </div>
              </div>
            </TableCell>
            <TableCell className="px-4 py-3 text-right">
              <StockValue value={variant.physicalStock} mutedZero />
            </TableCell>
            <TableCell className="px-4 py-3 text-right">
              <StockValue value={reserved} mutedZero />
            </TableCell>
            <TableCell className="px-4 py-3 text-right">
              <StockValue value={unavailable} mutedZero />
            </TableCell>
            <TableCell className="px-4 py-3 text-right">
              <StockValue
                value={Math.max(0, variant.physicalStock - reserved - unavailable)}
              />
            </TableCell>
            <TableCell className="px-4 py-3">
              <CodeChips
                codes={variantCodes(
                  variant,
                  distributions,
                  defaultWarehouseId,
                  codeById
                )}
              />
            </TableCell>
            <TableCell className="px-4 py-3 text-right ml-20">
              <InventoryVariantsActions
                onManageLocations={() => onManageLocations(product, variant)}
                onEditVariant={() => onEditVariant(product, variant)}
                onGenerateQr={() => onGenerateQr(product, variant)}
              />
            </TableCell>
          </TableRow>
        );
      })}
    </>
  );
}
