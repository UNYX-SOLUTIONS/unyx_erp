'use client';

import { MoreVertical, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SheetTitle } from '@/components/ui/sheet';
import { StatusBadge } from '@/components/ui/status-badge';
import { mapProductDtoToUi } from '../../mappers';
import { SyncCell } from '../SyncCell';
import { ValidationCell } from '../ValidationCell';
import { ProductContificoSyncButton } from './ProductContificoSyncButton';
import type { ProductDto } from '../../types/product.types';

function buildIdBase(sku: string): string {
  return `#KB-${sku.replace(/^ALT-P-/, '')}-UNX`;
}

interface ProductDetailHeaderProps {
  product: ProductDto | null;
  onClose: () => void;
  onRequestPermanentDelete?: () => void;
}

export function ProductDetailHeader({
  product,
  onClose,
  onRequestPermanentDelete,
}: ProductDetailHeaderProps) {
  const ui = product ? mapProductDtoToUi(product) : null;
  const hasExternalMappings = Boolean(
    product?.variants?.some(
      (variant) =>
        Boolean(variant.contificoId) ||
        Boolean(variant.contificoSku) ||
        Boolean(variant.metaRetailerId)
    )
  );

  return (
    <div className="flex items-start justify-between gap-4 border-b border-gray-200 dark:border-slate-800 px-6 py-5">
      <div className="min-w-0">
        <SheetTitle className="text-xl font-semibold text-gray-900 dark:text-slate-100">
          {product ? product.name : 'Nuevo producto'}
        </SheetTitle>
        {product && ui ? (
          <>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              {ui.estadoId === 3 ? (
                <StatusBadge variant="error" dot>
                  Anulado
                </StatusBadge>
              ) : ui.estadoId === 2 ? (
                <StatusBadge variant="neutral" dot>
                  Inactivo
                </StatusBadge>
              ) : null}
              <ValidationCell status={ui.status} />
              <SyncCell status={ui.syncStatus} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
              <span className="font-medium text-blue-600">{product.sku}</span>
              <span className="text-gray-300">•</span>
              <span className="text-gray-500 dark:text-slate-400">{ui.line || '—'}</span>
              <span className="text-gray-300">•</span>
              <span className="text-gray-400 dark:text-slate-500">
                ID Base: {buildIdBase(product.sku)}
              </span>
            </div>
          </>
        ) : (
          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
            Completa la información para registrar el producto en la base de conocimiento.
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {product ? <ProductContificoSyncButton product={product} /> : null}
        {ui?.estadoId === 3 && onRequestPermanentDelete ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Acciones del producto"
                className="text-gray-500 dark:text-slate-400"
              >
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                disabled={hasExternalMappings}
                title={
                  hasExternalMappings
                    ? 'Quita los mapeos de Contifico/Meta de sus variantes antes de eliminar'
                    : undefined
                }
                onClick={onRequestPermanentDelete}
                className="text-red-600 focus:text-red-600"
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Eliminar permanentemente
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Cerrar detalle"
          className="text-gray-500 dark:text-slate-400"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
