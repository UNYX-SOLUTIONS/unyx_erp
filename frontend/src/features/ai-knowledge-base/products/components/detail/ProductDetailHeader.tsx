'use client';

import { MoreVertical, RotateCcw, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import { SheetTitle } from '@/components/ui/sheet';
import { StatusBadge } from '@/components/ui/status-badge';
import { mapProductDtoToUi } from '../../mappers';
import { ValidationCell } from '../ValidationCell';
import type { ProductDto } from '../../types/product.types';

function buildIdBase(sku: string): string {
  return `#ERP-${sku.replace(/^ALT-P-/, '')}`;
}

interface ProductDetailHeaderProps {
  product: ProductDto | null;
  onClose: () => void;
  onRequestAnnul?: () => void;
  onRequestReactivate?: () => void;
  onRequestPermanentDelete?: () => void;
}

export function ProductDetailHeader({
  product,
  onClose,
  onRequestAnnul,
  onRequestReactivate,
  onRequestPermanentDelete,
}: ProductDetailHeaderProps) {
  const ui = product ? mapProductDtoToUi(product) : null;
  const totalStock = (product?.variants ?? [])
    .filter((variant) => variant.estadoId !== 3)
    .reduce((sum, variant) => sum + (variant.stock ?? 0), 0);

  return (
    <div className="flex items-start justify-between gap-4 border-b border-gray-200 px-6 py-5 dark:border-slate-800">
      <div className="flex min-w-0 items-start gap-3">
        {product && (
          <ProductThumbnail
            src={product.thumbnailUrl}
            alt={product.name}
            size="md"
            className="mt-0.5 shrink-0 rounded-lg"
          />
        )}
        <div className="min-w-0">
          <SheetTitle className="truncate text-xl font-semibold text-gray-900 dark:text-slate-100">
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
                ) : (
                  <StatusBadge variant="approved" dot>
                    Activo
                  </StatusBadge>
                )}
                <ValidationCell status={ui.status} />
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  Stock total: {totalStock} u.
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                <span className="font-medium text-blue-600">{product.sku}</span>
                <span className="text-gray-300">•</span>
                <span className="text-gray-500 dark:text-slate-400">
                  {ui.line || 'Sin categoría'}
                </span>
                <span className="text-gray-300">•</span>
                <span className="text-gray-400 dark:text-slate-500">
                  ID: {buildIdBase(product.sku)}
                </span>
              </div>
            </>
          ) : (
            <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
              Completa la información para registrar el producto en la base de datos del ERP.
            </p>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {product && ui && (onRequestAnnul || onRequestReactivate || onRequestPermanentDelete) ? (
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
              {ui.estadoId === 3 ? (
                <>
                  {onRequestReactivate && (
                    <DropdownMenuItem onClick={onRequestReactivate}>
                      <RotateCcw className="mr-2 h-4 w-4" />
                      Reactivar producto
                    </DropdownMenuItem>
                  )}
                  {onRequestPermanentDelete && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={onRequestPermanentDelete}
                        className="text-red-600 focus:text-red-600"
                      >
                        <Trash2 className="mr-2 h-4 w-4" />
                        Eliminar permanentemente
                      </DropdownMenuItem>
                    </>
                  )}
                </>
              ) : (
                onRequestAnnul && (
                  <DropdownMenuItem
                    onClick={onRequestAnnul}
                    className="text-red-600 focus:text-red-600"
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Anular producto
                  </DropdownMenuItem>
                )
              )}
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
