// frontend/src/features/warehouse/inventory/components/InventoryDetailSheet.tsx

'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, SlidersHorizontal, X } from 'lucide-react';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { Warehouse } from '@/features/warehouses/types/warehouse-types';
import { formatLastUpdate } from '@/lib/formatters';
import type {
  InventoryLocalReservation,
  InventoryMovement,
  InventoryProduct,
  InventoryTab,
  InventoryVariant,
  WarehouseAllocation,
} from '../types/inventory.types';
import { getVariantAllocations } from '../utils/inventory-local';
import { InventoryHistoryTab } from './detail/InventoryHistoryTab';
import { InventoryLocationsTab } from './detail/InventoryLocationsTab';
import { InventoryReservationsTab } from './detail/InventoryReservationsTab';
import { InventoryStockTab } from './detail/InventoryStockTab';
import { ManageLocationsDialog } from './ManageLocationsDialog';
import { ManageWarehouseDistributionDialog } from './ManageWarehouseDistributionDialog';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: InventoryProduct | null;
  variant: InventoryVariant | null;
  warehouses: Warehouse[];
  distributions: Record<string, Record<string, number>>;
  unavailable?: Record<string, Record<string, number>>;
  defaultWarehouseId: string | null;
  selectedWarehouseId?: string | null;
  reservedBySku: Record<string, number>;
  reservations: InventoryLocalReservation[];
  movements: InventoryMovement[];
  onSaveDistribution: (
    variant: InventoryVariant,
    allocations: WarehouseAllocation[],
    note: string
  ) => void;
  onAdjustInventory?: (product: InventoryProduct, variant: InventoryVariant) => void;
  onRefresh: () => void;
}

const EMPTY_UNAVAILABLE: Record<string, Record<string, number>> = {};

export function InventoryDetailSheet({
  open,
  onOpenChange,
  product,
  variant,
  warehouses,
  distributions,
  unavailable = EMPTY_UNAVAILABLE,
  defaultWarehouseId,
  selectedWarehouseId = null,
  reservedBySku,
  reservations,
  movements,
  onSaveDistribution,
  onAdjustInventory,
  onRefresh,
}: Props) {
  const [activeTab, setActiveTab] = useState<InventoryTab>('stock');
  const [manageDistributionOpen, setManageDistributionOpen] = useState(false);
  const [manageLocationsOpen, setManageLocationsOpen] = useState(false);
  const [locationsWarehouseId, setLocationsWarehouseId] = useState<string | null>(
    null
  );

  useEffect(() => {
    if (open) {
      setActiveTab('stock');
    }
  }, [open, variant?.id]);

  if (!product || !variant) {
    return null;
  }

  const allocations = getVariantAllocations(
    variant,
    distributions[variant.id] ?? distributions[variant.sku],
    defaultWarehouseId
  );
  const reservedQuantity = reservedBySku[variant.sku] ?? 0;
  const variantReservations = reservations.filter(
    (reservation) => reservation.variantSku === variant.sku
  );

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          showClose={false}
          aria-describedby={undefined}
          className="w-full gap-0 p-0 sm:max-w-3xl"
        >
          <SheetTitle className="sr-only">
            Inventario de {variant.name}
          </SheetTitle>

          <div className="border-b border-gray-100 px-6 py-5 dark:border-slate-800">
            <div className="flex items-start gap-4">
              <ProductThumbnail
                src={variant.imageUrl ?? product.imageUrl}
                alt={variant.name}
                size="lg"
                className="rounded-lg"
              />

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-gray-900 dark:text-slate-100">
                    {variant.name}
                  </h2>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[9px] font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                    Activa
                  </span>
                </div>
                <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                  SKU: <span className="font-medium">{variant.sku}</span> · Producto:{' '}
                  {product.name} · {product.line ?? product.category ?? 'Sin categoría'}
                </p>
                <Link
                  href="/operations/warehouse/products"
                  className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
                >
                  Ver ficha del producto
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>

              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Cerrar"
                className="rounded p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:text-slate-500 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <Tabs
            value={activeTab}
            onValueChange={(value) => setActiveTab(value as InventoryTab)}
            className="flex min-h-0 flex-1 flex-col"
          >
            <TabsList className="h-auto w-full justify-start gap-0 rounded-none border-b border-gray-100 bg-transparent p-0 px-6 dark:border-slate-800">
              {[
                ['stock', 'Existencias'],
                ['locations', 'Ubicaciones'],
                ['reservations', 'Reservas'],
                ['history', 'Historial'],
              ].map(([value, label]) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="rounded-none border-b-2 border-transparent px-3 py-3 text-sm font-medium text-gray-500 data-[state=active]:border-blue-600 data-[state=active]:bg-transparent data-[state=active]:text-blue-700 data-[state=active]:shadow-none dark:text-slate-400 dark:data-[state=active]:text-blue-300"
                >
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>

            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 bg-slate-50 dark:bg-slate-900">
              <TabsContent value="stock" className="mt-0">
                <InventoryStockTab
                  product={product}
                  variant={variant}
                  warehouses={warehouses}
                  allocations={allocations}
                  reservedQuantity={reservedQuantity}
                  unavailable={unavailable}
                  movements={movements}
                  onManageDistribution={() => setManageDistributionOpen(true)}
                />
              </TabsContent>
              <TabsContent value="locations" className="mt-0">
                <InventoryLocationsTab
                  variant={variant}
                  warehouses={warehouses}
                  allocations={allocations}
                  reservedQuantity={reservedQuantity}
                  unavailable={unavailable}
                  movements={movements}
                  initialWarehouseId={selectedWarehouseId}
                  onManageLocations={(warehouseId) => {
                    setLocationsWarehouseId(warehouseId ?? null);
                    setManageLocationsOpen(true);
                  }}
                  onViewHistory={() => setActiveTab('history')}
                />
              </TabsContent>
              <TabsContent value="reservations" className="mt-0">
                <InventoryReservationsTab
                  variant={variant}
                  reservations={variantReservations}
                  allocations={allocations}
                  warehouses={warehouses}
                />
              </TabsContent>
              <TabsContent value="history" className="mt-0">
                <InventoryHistoryTab
                  variant={variant}
                  movements={movements}
                  reservations={reservations}
                  allocations={allocations}
                  warehouses={warehouses}
                />
              </TabsContent>
            </div>
          </Tabs>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-6 py-3 dark:border-slate-800">
            <p className="text-[10px] text-gray-400 dark:text-slate-500">
              Última sincronización: {formatLastUpdate(product.updatedAt)}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
              >
                Cerrar
              </Button>
              {onAdjustInventory && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onAdjustInventory(product, variant)}
                  className="gap-1.5"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Ajustar inventario
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  onRefresh();
                  toast.success('Inventario actualizado.');
                }}
                className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Actualizar stock
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <ManageWarehouseDistributionDialog
        open={manageDistributionOpen}
        onOpenChange={setManageDistributionOpen}
        product={product}
        variant={variant}
        warehouses={warehouses}
        allocations={allocations}
        reservedQuantity={reservedQuantity}
        onSave={(nextAllocations, note) => {
          onSaveDistribution(variant, nextAllocations, note);
          toast.success('Distribución por bodega actualizada.');
        }}
      />

      <ManageLocationsDialog
        open={manageLocationsOpen}
        onOpenChange={(next) => {
          setManageLocationsOpen(next);
          if (!next) {
            setLocationsWarehouseId(null);
          }
        }}
        product={product}
        variant={variant}
        warehouses={warehouses}
        allocations={allocations}
        initialWarehouseId={locationsWarehouseId}
        onSaved={() => {
          toast.success('Distribución de ubicaciones actualizada.');
          onRefresh();
        }}
      />
    </>
  );
}
