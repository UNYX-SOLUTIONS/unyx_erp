'use client';

import { useState } from 'react';
import { Eye, EyeOff, MoreVertical, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useDeleteProduct } from '../hooks/useDeleteProduct';
import { useProductDetailStore } from '../stores/product-detail-store';
import { useProductVariantsUiStore } from '../stores/product-variants-ui-store';
import type { Product } from '../types/product.types';

export function ProductActions({ product }: { product: Product }) {
  const openProductDetail = useProductDetailStore((state) => state.open);
  const deleteProduct = useDeleteProduct();
  const showAnnulled = useProductVariantsUiStore((state) =>
    Boolean(state.showAnnulledByProduct[product.id])
  );
  const toggleAnnulled = useProductVariantsUiStore((state) => state.toggleAnnulled);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const isAnnulled = product.estadoId === 3;
  const annulledCount = product.variantDetails.filter(
    (variant) => variant.estadoId === 3
  ).length;

  const openVariants = (createVariant = false) => {
    openProductDetail(product.id, {
      tab: 'variants',
      ...(createVariant ? { createVariant: true } : {}),
    });
  };

  return (
    <div
      className="flex items-center justify-end gap-1.5"
      onClick={(event) => event.stopPropagation()}
    >
      {!isAnnulled && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => openVariants(true)}
          className="gap-1.5 border-blue-200 bg-blue-50/60 text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-900/20 dark:text-blue-300 dark:hover:bg-blue-900/40"
        >
          <Plus className="h-3.5 w-3.5" />
          Agregar variante
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-gray-500 dark:text-slate-400"
            aria-label={`Acciones para ${product.name}`}
          >
            <MoreVertical className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => openProductDetail(product.id)}>
            Editar producto
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => openVariants()}>
            Ver variantes
          </DropdownMenuItem>
          {!isAnnulled ? (
            <DropdownMenuItem onClick={() => openVariants(true)}>
              <Plus className="mr-2 h-4 w-4" />
              Agregar variante
            </DropdownMenuItem>
          ) : null}
          {annulledCount > 0 ? (
            <DropdownMenuItem onClick={() => toggleAnnulled(product.id)}>
              {showAnnulled ? (
                <EyeOff className="mr-2 h-4 w-4" />
              ) : (
                <Eye className="mr-2 h-4 w-4" />
              )}
              {showAnnulled
                ? 'Ocultar variantes anuladas'
                : `Mostrar variantes anuladas (${annulledCount})`}
            </DropdownMenuItem>
          ) : null}
          {!isAnnulled ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setConfirmOpen(true)}
                className="text-red-600 focus:text-red-600"
              >
                Anular
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Anular producto</DialogTitle>
            <DialogDescription>
              «{product.name}» y todas sus variantes pasarán a la lista de
              anulados y se desactivarán en Contifico y Meta. No se borran de la
              base de datos ni de los catálogos externos.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmOpen(false)}
              className="border-gray-300 text-gray-700 dark:text-slate-300"
            >
              Cancelar
            </Button>
            <Button
              onClick={() =>
                deleteProduct.mutate(product.id, {
                  onSuccess: () => setConfirmOpen(false),
                })
              }
              disabled={deleteProduct.isPending}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              Anular
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
