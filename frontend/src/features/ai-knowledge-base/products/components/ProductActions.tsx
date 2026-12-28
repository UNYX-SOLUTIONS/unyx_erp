'use client';

import { useState } from 'react';
import { Eye, EyeOff, MapPin, MoreVertical, Plus, QrCode, Trash2 } from 'lucide-react';
import { AssignProductLocationDialog } from '@/features/warehouse/components/AssignProductLocationDialog';
import {
  WarehouseQrLabelDialog,
  formatProductVariantDescription,
} from '@/features/warehouse/components/WarehouseQrLabelDialog';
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
import { usePermanentDeleteProduct } from '../hooks/usePermanentDeleteProduct';
import { useProductDetailStore } from '../stores/product-detail-store';
import { useProductVariantsUiStore } from '../stores/product-variants-ui-store';
import type { Product } from '../types/product.types';

export function ProductActions({ product }: { product: Product }) {
  const openProductDetail = useProductDetailStore((state) => state.open);
  const deleteProduct = useDeleteProduct();
  const permanentDeleteProduct = usePermanentDeleteProduct();
  const showAnnulled = useProductVariantsUiStore((state) =>
    Boolean(state.showAnnulledByProduct[product.id])
  );
  const toggleAnnulled = useProductVariantsUiStore((state) => state.toggleAnnulled);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmPermanentOpen, setConfirmPermanentOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [assignLocationOpen, setAssignLocationOpen] = useState(false);
  const isAnnulled = product.estadoId === 3;
  const annulledCount = product.variantDetails.filter(
    (variant) => variant.estadoId === 3
  ).length;
  const hasExternalMappings = product.variantDetails.some((variant) =>
    Boolean(variant.metaRetailerId)
  );

  const openVariants = (createVariant = false) => {
    openProductDetail(product.id, {
      tab: 'variants',
      ...(createVariant ? { createVariant: true } : {}),
    });
  };

  const singleVariant =
    product.variantDetails.length === 1 ? product.variantDetails[0] : null;
  const qrLabelCode = (singleVariant?.sku || product.sku || product.id)
    .trim()
    .toUpperCase();
  const qrLabelDescription = singleVariant
    ? formatProductVariantDescription(
        product.name,
        singleVariant.name,
        singleVariant.color
      )
    : product.name;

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
          <DropdownMenuItem onClick={() => setQrOpen(true)}>
            <QrCode className="mr-2 h-4 w-4" />
            Imprimir código QR
          </DropdownMenuItem>
          {!isAnnulled && (
            <DropdownMenuItem onClick={() => setAssignLocationOpen(true)}>
              <MapPin className="mr-2 h-4 w-4" />
              Asignar ubicación en bodega
            </DropdownMenuItem>
          )}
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
          ) : (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={hasExternalMappings}
                title={
                  hasExternalMappings
                    ? 'Quita el mapeo de Meta de sus variantes antes de eliminar'
                    : undefined
                }
                onClick={() => setConfirmPermanentOpen(true)}
                className="text-red-600 focus:text-red-600"
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Eliminar permanentemente
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Anular producto</DialogTitle>
            <DialogDescription>
              «{product.name}» y todas sus variantes pasarán a la lista de
              anulados. No se borran de la base de datos.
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

      <Dialog open={confirmPermanentOpen} onOpenChange={setConfirmPermanentOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar producto permanentemente</DialogTitle>
            <DialogDescription>
              ¿Estás seguro de eliminar permanentemente este producto? Se
              borrará de la base de datos del ERP junto con sus variantes y no
              se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmPermanentOpen(false)}
              className="border-gray-300 text-gray-700 dark:text-slate-300"
            >
              Cancelar
            </Button>
            <Button
              onClick={() =>
                permanentDeleteProduct.mutate(product.id, {
                  onSuccess: () => setConfirmPermanentOpen(false),
                })
              }
              disabled={permanentDeleteProduct.isPending}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              Eliminar permanentemente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <WarehouseQrLabelDialog
        open={qrOpen}
        onOpenChange={setQrOpen}
        variant="product"
        labelCode={qrLabelCode}
        labelDescription={qrLabelDescription}
        qrValue={String(product.id)}
        subtitle={qrLabelDescription}
      />

      {assignLocationOpen && (
        <AssignProductLocationDialog
          open={assignLocationOpen}
          onOpenChange={setAssignLocationOpen}
          productName={product.name}
          productSku={product.sku}
          variants={product.variantDetails
            .filter((variant) => variant.isActive && variant.estadoId !== 3)
            .map((variant) => ({
              id: variant.id,
              sku: variant.sku,
              name: variant.name,
              stock: variant.stock,
              color: variant.color,
              imageUrl: variant.imageUrl ?? product.thumbnailUrl,
            }))}
        />
      )}
    </div>
  );
}
