'use client';

import { useState } from 'react';
import Image from 'next/image';
import {
  AlertTriangle,
  GripVertical,
  Package,
  PackageOpen,
  Plus,
  QrCode,
  SquarePen,
} from 'lucide-react';
import {
  WarehouseQrLabelDialog,
  formatProductVariantDescription,
  generateShortProductCode,
} from '@/features/warehouse/components/WarehouseQrLabelDialog';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import { TableCell, TableRow } from '@/components/ui/table';
import { formatCurrency } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import type { Product, VariantDto } from '../types/product.types';
import { useExternalHealth } from '../hooks/useExternalHealth';
import {
  orderVariantsById,
  useProductVariantsUiStore,
} from '../stores/product-variants-ui-store';
import { ContificoMappingDialog } from './detail/sections/ContificoMappingDialog';
import { MetaMappingDialog } from './detail/sections/MetaMappingDialog';
import { ExternalHealthDialog } from './ExternalHealthDialog';

interface ProductVariantsPanelProps {
  product: Product;
  onEditVariant: (variantId: string) => void;
  onAddVariant: () => void;
}

function VariantStatus({ variant }: { variant: VariantDto }) {
  if (variant.estadoId === 3) {
    return (
      <StatusBadge variant="error" dot>
        Anulada
      </StatusBadge>
    );
  }

  if (!variant.isActive) {
    return (
      <StatusBadge variant="neutral" dot>
        Inactiva
      </StatusBadge>
    );
  }

  if (!variant.contificoId) {
    return (
      <StatusBadge
        variant="warning"
        className="border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300"
      >
        <span className="flex flex-col items-start leading-tight">
          <span className="text-[10px] font-semibold uppercase tracking-wider opacity-80">
            Falta precio
          </span>
          <span className="text-xs font-medium">Contifico</span>
        </span>
      </StatusBadge>
    );
  }

  if (variant.price === null || variant.price <= 0) {
    return (
      <StatusBadge variant="warning" dot>
        Falta precio
      </StatusBadge>
    );
  }

  return (
    <StatusBadge variant="info" dot>
      Válido
    </StatusBadge>
  );
}

export function ProductVariantsPanel({
  product,
  onEditVariant,
  onAddVariant,
}: ProductVariantsPanelProps) {
  const showAnnulled = useProductVariantsUiStore((state) =>
    Boolean(state.showAnnulledByProduct[product.id])
  );
  const savedOrder = useProductVariantsUiStore(
    (state) => state.orderByProduct[product.id]
  );
  const setOrder = useProductVariantsUiStore((state) => state.setOrder);
  const toggleAnnulled = useProductVariantsUiStore((state) => state.toggleAnnulled);
  const allVariants = product.variantDetails;
  const hiddenAnnulledCount = allVariants.filter(
    (variant) => variant.estadoId === 3
  ).length;
  const variants = orderVariantsById(
    allVariants.filter(
      (variant) => showAnnulled || variant.estadoId !== 3
    ),
    savedOrder
  );
  const canAddVariant = product.estadoId !== 3;
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [contificoVariant, setContificoVariant] = useState<VariantDto | null>(null);
  const [metaVariant, setMetaVariant] = useState<VariantDto | null>(null);
  const [qrVariant, setQrVariant] = useState<VariantDto | null>(null);
  const [healthOpen, setHealthOpen] = useState(false);
  const healthQuery = useExternalHealth();
  const healthByVariant = new Map(
    (healthQuery.data?.data.items ?? []).map((item) => [
      String(item.variantId),
      item,
    ])
  );

  const healthChip = (
    label: string,
    tone: 'danger' | 'warning'
  ) => (
    <button
      type="button"
      onClick={() => setHealthOpen(true)}
      title="Ver y reparar mapeos externos"
      className={
        tone === 'danger'
          ? 'inline-flex h-7 items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 text-xs font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300'
          : 'inline-flex h-7 items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 text-xs font-medium text-amber-700 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300'
      }
    >
      <AlertTriangle className="h-3.5 w-3.5" />
      {label}
    </button>
  );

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
    const hiddenIds = allVariants
      .filter((variant) => !next.includes(variant.id))
      .map((variant) => variant.id);
    setOrder(product.id, [...next, ...hiddenIds]);
    resetDrag();
  };

  return (
    <>
      {variants.length === 0 ? (
        <TableRow className="hover:bg-transparent">
          <TableCell
            colSpan={7}
            className="border-l-2 border-l-blue-500/60 px-4 py-4 pl-16"
          >
            <div className="flex flex-wrap items-center gap-3 text-sm text-gray-500 dark:text-slate-400">
              <span className="flex items-center gap-2">
                <PackageOpen className="h-4 w-4" />
                {hiddenAnnulledCount > 0
                  ? `Este producto tiene ${hiddenAnnulledCount} variante${
                      hiddenAnnulledCount === 1 ? '' : 's'
                    } anulada${hiddenAnnulledCount === 1 ? '' : 's'} oculta${
                      hiddenAnnulledCount === 1 ? '' : 's'
                    }.`
                  : 'Este producto todavía no tiene variantes registradas.'}
              </span>
              {hiddenAnnulledCount > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => toggleAnnulled(product.id)}
                  className="h-7 text-xs text-gray-600 dark:text-slate-300"
                >
                  Mostrar anuladas
                </Button>
              )}
              {canAddVariant && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onAddVariant}
                  className="h-7 gap-1 border-blue-200 bg-blue-50/60 px-2 text-xs text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-900/20 dark:text-blue-300"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Agregar variante
                </Button>
              )}
            </div>
          </TableCell>
        </TableRow>
      ) : (
        variants.map((variant, index) => {
          const health = healthByVariant.get(variant.id);
          const stockSource = !variant.contificoId
            ? 'Local / sin mapeo'
            : health?.contifico === 'missing'
              ? 'Contifico (no encontrado)'
              : health?.contifico === 'inactive'
                ? 'Contifico (inactivo)'
                : health?.contifico === 'mismatch'
                  ? 'Contifico (desactualizado)'
                  : 'Contifico';
          const stockSourceClass = !variant.contificoId
            ? 'text-gray-400 dark:text-slate-500'
            : health?.contifico && health.contifico !== 'ok'
              ? 'text-amber-600 dark:text-amber-400'
              : 'text-blue-600 dark:text-blue-400';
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
              index % 2 === 0 ? 'bg-slate-50/80 dark:bg-slate-900/50' : 'bg-white dark:bg-slate-900',
              variant.estadoId === 3
                ? 'bg-rose-50/50 dark:bg-rose-950/10'
                : !variant.isActive && 'bg-slate-100/70 dark:bg-slate-900/50',
              draggedId === variant.id && 'opacity-40',
              dragOverId === variant.id &&
                draggedId !== variant.id &&
                'ring-1 ring-inset ring-blue-400 dark:ring-blue-600'
            )}
          >
            {/* Variante: ocupa Producto + Variantes para alinear el precio */}
            <TableCell
              colSpan={2}
              className={cn(
                'border-l-2 px-4 py-3 pl-16',
                variant.estadoId === 3
                  ? 'border-l-rose-300/80 dark:border-l-rose-900'
                  : variant.isActive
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
                {variant.imageUrl ? (
                  <Image
                    src={variant.imageUrl}
                    alt={variant.name}
                    width={36}
                    height={36}
                    sizes="36px"
                    className="h-9 w-9 shrink-0 rounded-md border border-gray-200 object-cover dark:border-slate-700"
                  />
                ) : (
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-gray-200 bg-gray-50 text-gray-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
                    <Package className="h-4 w-4" />
                  </span>
                )}
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onEditVariant(variant.id)}
                    title="Editar variante"
                    className="truncate text-sm font-semibold leading-tight text-gray-900 dark:text-slate-100 hover:text-blue-700 hover:underline dark:hover:text-blue-400"
                  >
                    {variant.name || 'Variante sin nombre'}
                  </button>
                  <p className="mt-0.5 break-all text-left text-xs font-medium text-gray-500 underline-offset-2 dark:text-slate-400">
                    {variant.sku || 'Sin SKU'}
                  </p>
                </div>
              </div>
            </TableCell>

            {/* Precio: misma columna que la fila principal */}
            <TableCell className="px-4 py-2 text-sm font-semibold text-gray-900 dark:text-slate-100">
              {variant.price === null ? (
                <span className="text-xs font-normal text-gray-400 dark:text-slate-500">—</span>
              ) : (
                <span className="flex flex-col leading-tight">
                  <span>{formatCurrency(variant.price, 'USD', 4)}</span>
                  <span className="text-[10px] font-normal text-gray-500 dark:text-slate-400">
                    sin IVA
                  </span>
                  <span className="text-[10px] font-medium text-gray-500 dark:text-slate-400">
                    c/IVA{' '}
                    {formatCurrency(
                      variant.priceWithIva ??
                        variant.price * (1 + variant.ivaPercent / 100),
                      'USD',
                      4
                    )}
                  </span>
                </span>
              )}
            </TableCell>

            {/* Validación */}
            <TableCell className="px-4 py-3">
              <VariantStatus variant={variant} />
            </TableCell>

            {/* Sincronización */}
            <TableCell className="px-4 py-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {health?.contifico === 'missing' ? (
                  healthChip('Contifico no encontrado', 'warning')
                ) : health?.contifico === 'mismatch' ? (
                  healthChip('Contifico desactualizado', 'warning')
                ) : health?.contifico === 'inactive' ? (
                  healthChip('Contifico inactivo', 'warning')
                ) : variant.contificoId ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setContificoVariant(variant)}
                    className="h-7 gap-1 border-blue-200 bg-blue-50/60 px-2 text-xs text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-900/20 dark:text-blue-300"
                  >
                    <span className="text-blue-500">✓</span> Contifico
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setContificoVariant(variant)}
                    className="h-7 gap-1 border-gray-200 px-2 text-xs text-gray-600 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-300"
                  >
                    + Contifico
                  </Button>
                )}

                {health?.meta === 'missing' ? (
                  healthChip('Meta eliminado', 'danger')
                ) : variant.metaRetailerId ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setMetaVariant(variant)}
                    className="h-7 gap-1 border-gray-200 px-2 text-xs text-gray-600 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-300"
                  >
                    <span className="text-gray-400">✓</span> Meta
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setMetaVariant(variant)}
                    className="h-7 gap-1 border-gray-200 px-2 text-xs text-gray-600 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-300"
                  >
                    + Meta
                  </Button>
                )}
              </div>
            </TableCell>

            {/* Stock */}
            <TableCell className="whitespace-nowrap px-4 py-3 text-xs text-gray-500 dark:text-slate-400">
              <div className="flex flex-col">
                <span>
                  Stock:{' '}
                  <span className="font-medium text-gray-700 dark:text-slate-200">
                    {variant.stock} uds
                  </span>
                </span>
                <span
                  className={cn(
                    'text-[10px] font-medium uppercase tracking-wide',
                    stockSourceClass
                  )}
                  title={
                    variant.contificoId
                      ? 'Stock sincronizado desde Contifico'
                      : 'Stock local de Altosa; la variante no está mapeada a Contifico'
                  }
                >
                  {stockSource}
                </span>
              </div>
            </TableCell>

            {/* Acciones */}
            <TableCell className="px-4 py-3 text-right">
              <div className="flex items-center justify-end gap-0.5">
                {canAddVariant && (
                  <button
                    type="button"
                    onClick={onAddVariant}
                    title="Agregar variante"
                    aria-label="Agregar variante"
                    className="rounded p-1.5 text-gray-500 transition-colors hover:bg-blue-50 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-900/20 dark:hover:text-blue-300"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setQrVariant(variant)}
                  title="Generar código QR"
                  aria-label="Generar código QR"
                  className="rounded p-1.5 text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-800 dark:text-gray-400 dark:hover:bg-slate-800 dark:hover:text-gray-300"
                >
                  <QrCode className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onEditVariant(variant.id)}
                  title="Editar variante"
                  aria-label="Editar variante"
                  className="rounded p-1.5 text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-800 dark:text-gray-400 dark:hover:bg-slate-800 dark:hover:text-gray-300"
                >
                  <SquarePen className="h-4 w-4" />
                </button>
              </div>
            </TableCell>
          </TableRow>
          );
        })
      )}

      {variants.length > 0 && canAddVariant && (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={7} className="border-l-2 border-l-blue-500/60 px-4 py-2 pl-16">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onAddVariant}
              className="h-8 w-full justify-start gap-2 border border-dashed border-gray-300 text-xs font-medium text-gray-600 hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700 dark:border-slate-700 dark:text-slate-300 dark:hover:border-blue-800 dark:hover:bg-blue-900/20 dark:hover:text-blue-300"
            >
              <Plus className="h-3.5 w-3.5" />
              Agregar variante
            </Button>
          </TableCell>
        </TableRow>
      )}

      {contificoVariant && (
        <ContificoMappingDialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setContificoVariant(null);
            }
          }}
          productId={product.id}
          variantId={contificoVariant.id}
          variantName={contificoVariant.name}
          sku={contificoVariant.sku}
          selectedContificoSku={contificoVariant.contificoSku ?? null}
        />
      )}

      {metaVariant && (
        <MetaMappingDialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setMetaVariant(null);
            }
          }}
          productId={product.id}
          variantId={metaVariant.id}
          variantName={metaVariant.name}
          sku={metaVariant.sku}
          selectedRetailerId={metaVariant.metaRetailerId ?? null}
        />
      )}

      <ExternalHealthDialog open={healthOpen} onOpenChange={setHealthOpen} />

      {qrVariant && (
        <WarehouseQrLabelDialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setQrVariant(null);
            }
          }}
          variant="product"
          labelCode={generateShortProductCode({
            productName: product.name,
            variantName: qrVariant.name,
            color: qrVariant.color,
            fallbackCode: qrVariant.sku || product.sku || product.id,
          })}
          labelDescription={formatProductVariantDescription(
            product.name,
            qrVariant.name,
            qrVariant.color
          )}
          qrValue={String(product.id)}
          subtitle={formatProductVariantDescription(
            product.name,
            qrVariant.name,
            qrVariant.color
          )}
        />
      )}
    </>
  );
}
