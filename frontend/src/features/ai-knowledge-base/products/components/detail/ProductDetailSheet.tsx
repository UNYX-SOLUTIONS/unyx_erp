'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { formatLastUpdate } from '@/lib/formatters';
import { useAddVariant } from '../../hooks/useAddVariant';
import { useCreateProduct } from '../../hooks/useCreateProduct';
import { useDeleteProduct } from '../../hooks/useDeleteProduct';
import { useDeleteVariant } from '../../hooks/useDeleteVariant';
import { usePermanentDeleteVariant } from '../../hooks/usePermanentDeleteVariant';
import { useProduct } from '../../hooks/useProduct';
import { useProductDetail } from '../../hooks/useProductDetail';
import { useUpdateProduct } from '../../hooks/useUpdateProduct';
import { useUpdateVariant } from '../../hooks/useUpdateVariant';
import { usePermanentDeleteProduct } from '../../hooks/usePermanentDeleteProduct';
import { useProductDetailStore } from '../../stores/product-detail-store';
import { useProductVariantsUiStore } from '../../stores/product-variants-ui-store';
import { GeneralTab } from './tabs/GeneralTab';
import { SpecificationsTab } from './tabs/SpecificationsTab';
import { VariantsTab } from './tabs/VariantsTab';
import { ProductDetailFooter } from './ProductDetailFooter';
import { ProductDetailHeader } from './ProductDetailHeader';
import { ProductDetailTabs, type DetailTab } from './ProductDetailTabs';
import type { VariantDto } from '../../types/product.types';
import type { VariantsFormValues } from '../../schemas/product-schema';

const SPEC_FIELDS = [
  'material',
  'tapizado',
  'estructura',
  'mecanismo',
  'proteccionUv',
  'resistenciaIntemperie',
  'apilable',
  'brazos',
  'soporteLumbar',
  'cabecera',
  'usoRecomendado',
] as const;

const MEASURE_FIELDS = [
  'anchoTotalCm',
  'profundidadAsientoCm',
  'alturaTotalCm',
  'alturaAsientoCm',
  'anchoAsientoCm',
  'pesoKg',
] as const;

function toNumberOrNull(value: string | undefined): number | null {
  const trimmed = (value ?? '').trim();
  if (!trimmed) {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function variantHasChanges(
  original: VariantDto | undefined,
  variant: VariantsFormValues['variants'][number]
): boolean {
  if (!original) {
    return true;
  }
  const specChanged = SPEC_FIELDS.some(
    (field) => (variant[field] ?? '') !== (original[field] ?? '')
  );
  const measuresChanged = MEASURE_FIELDS.some(
    (field) =>
      (variant.medidas?.[field] ?? '') !==
      (original.medidas?.[field] === null || original.medidas?.[field] === undefined
        ? ''
        : String(original.medidas[field]))
  );
  const originalWhMap = new Map(
    (original.warehouseStocks ?? []).map((ws) => [ws.warehouseId, ws.quantity])
  );
  const warehouseStocksChanged = (variant.warehouseStocks ?? []).some(
    (ws) => (originalWhMap.get(ws.warehouseId) ?? 0) !== Number(ws.quantity ?? 0)
  );
  return (
    (variant.name ?? '') !== (original.name ?? '') ||
    (variant.sku ?? '') !== (original.sku ?? '') ||
    (variant.colorLabel ?? '') !== (original.color ?? '') ||
    Number(variant.price ?? 0) !== Number(original.price ?? 0) ||
    Number(variant.ivaPercent ?? 15) !== Number(original.ivaPercent ?? 15) ||
    Number(variant.stock ?? 0) !== Number(original.stock ?? 0) ||
    (variant.description ?? '') !== (original.description ?? '') ||
    (variant.imageUrl ?? '') !== (original.imageUrl ?? '') ||
    Boolean(variant.isActive) !== Boolean(original.isActive) ||
    (variant.kommoTemplateId ?? null) !== (original.kommoTemplateId ?? null) ||
    (variant.garantiaId ?? null) !== (original.garantiaId ?? null) ||
    (variant.catalogoId ?? null) !== (original.catalogoId ?? null) ||
    specChanged ||
    measuresChanged ||
    warehouseStocksChanged
  );
}

export function ProductDetailSheet() {
  const isOpen = useProductDetailStore((state) => state.isOpen);
  const mode = useProductDetailStore((state) => state.mode);
  const productId = useProductDetailStore((state) => state.productId);
  const initialTab = useProductDetailStore((state) => state.initialTab);
  const focusVariantId = useProductDetailStore((state) => state.focusVariantId);
  const createVariantRequest = useProductDetailStore(
    (state) => state.createVariantRequest
  );
  const showAnnulled = useProductVariantsUiStore((state) =>
    productId ? Boolean(state.showAnnulledByProduct[productId]) : false
  );
  const close = useProductDetailStore((state) => state.close);
  const openProduct = useProductDetailStore((state) => state.open);
  const isCreate = mode === 'create';
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<DetailTab>('general');
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [confirmAnnulOpen, setConfirmAnnulOpen] = useState(false);
  const [confirmPermanentOpen, setConfirmPermanentOpen] = useState(false);
  const deleteProduct = useDeleteProduct();
  const permanentDeleteProduct = usePermanentDeleteProduct();

  const { data, isLoading } = useProduct(isOpen && !isCreate ? productId : null);
  const product = isCreate ? null : (data?.data ?? null);
  const productForForm = useMemo(() => {
    if (!product) {
      return null;
    }
    return {
      ...product,
      variants: showAnnulled
        ? product.variants
        : product.variants.filter((variant) => variant.estadoId !== 3),
    };
  }, [product, showAnnulled]);

  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct(productId ?? '');
  const addVariantMutation = useAddVariant(productId ?? '');
  const updateVariantMutation = useUpdateVariant(productId ?? '');
  const deleteVariantMutation = useDeleteVariant(productId ?? '');
  const permanentDeleteVariantMutation = usePermanentDeleteVariant(productId ?? '');

  const { generalForm, variantsForm, variantsArray, formProductId, isDirty, resetAll } =
    useProductDetail(productForForm, isCreate, isOpen);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, productId, mode, initialTab]);

  useEffect(() => {
    if (isOpen && createVariantRequest > 0) {
      setActiveTab('variants');
    }
  }, [isOpen, createVariantRequest]);

  const activeTabIsDirty =
    activeTab === 'general'
      ? generalForm.formState.isDirty
      : activeTab === 'variants' || activeTab === 'specifications'
        ? variantsForm.formState.isDirty
        : false;

  const isSaving = isCreate
    ? createProduct.isPending
    : activeTab === 'variants' || activeTab === 'specifications'
      ? updateVariantMutation.isPending || addVariantMutation.isPending
      : updateProduct.isPending;

  const closeWithRefresh = () => {
    close();
    const listIsStale = queryClient
      .getQueryCache()
      .findAll({ queryKey: ['products'] })
      .some((query) => query.state.isInvalidated);
    if (listIsStale) {
      void queryClient.invalidateQueries({ queryKey: ['products'] });
    }
  };

  const requestClose = () => {
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    closeWithRefresh();
  };

  const handleDiscard = () => {
    resetAll();
    setConfirmDiscardOpen(false);
    closeWithRefresh();
  };

  const handleCreate = generalForm.handleSubmit((values) => {
    createProduct.mutate(
      {
        name: values.name,
        sku: values.sku,
        line: values.line,
        category: values.category,
        subcategory: values.subcategory,
        categoryId: values.categoryId,
        subcategoryId: values.subcategoryId,
        commercialDescription: values.commercialDescription,
        keywords: values.keywords,
        isActive: values.isActive,
      },
      {
        onSuccess: (response) => {
          resetAll();
          openProduct(String(response.data.id));
        },
      }
    );
  });

  const handleSaveGeneral = generalForm.handleSubmit((values) => {
    if (!productId) {
      return;
    }
    updateProduct.mutate(
      {
        name: values.name,
        sku: values.sku,
        line: values.line,
        category: values.category,
        subcategory: values.subcategory,
        categoryId: values.categoryId,
        subcategoryId: values.subcategoryId,
        commercialDescription: values.commercialDescription,
        keywords: values.keywords,
        isActive: values.isActive,
      },
      {
        onSuccess: () => {
          generalForm.reset(values);
          closeWithRefresh();
        },
      }
    );
  });

  const handleSaveVariants = variantsForm.handleSubmit(async (values) => {
    if (!productId) {
      return;
    }

    const updates = values.variants
      .map((variant, index) => ({ variant, index }))
      .filter(({ variant }) => {
        if (!variant.id) {
          return true;
        }
        const original = product?.variants.find((item) => item.id === variant.id);
        return variantHasChanges(original, variant);
      });

    if (updates.length === 0) {
      toast.info('No hay cambios en las variantes');
      return;
    }

    const results = await Promise.allSettled(
      updates.map(async ({ variant, index }) => {
        const payload = {
          name: variant.name,
          sku: variant.sku,
          color: variant.colorLabel || undefined,
          colorHex: variant.color || undefined,
          price: variant.price,
          ivaPercent: variant.ivaPercent ?? 15,
          stock: Math.max(0, Math.trunc(Number(variant.stock ?? 0) || 0)),
          ...(variant.warehouseStocks && variant.warehouseStocks.length > 0
            ? { warehouseStocks: variant.warehouseStocks }
            : {}),
          description: variant.description ?? '',
          imageUrl: variant.imageUrl ?? '',
          isActive: variant.isActive,
          kommoTemplateId: variant.kommoTemplateId ?? null,
          garantiaId: variant.garantiaId ?? null,
          catalogoId: variant.catalogoId ?? null,
          material: variant.material ?? '',
          tapizado: variant.tapizado ?? '',
          estructura: variant.estructura ?? '',
          mecanismo: variant.mecanismo ?? '',
          proteccionUv: variant.proteccionUv ?? '',
          resistenciaIntemperie: variant.resistenciaIntemperie ?? '',
          apilable: variant.apilable ?? '',
          brazos: variant.brazos ?? '',
          soporteLumbar: variant.soporteLumbar ?? '',
          cabecera: variant.cabecera ?? '',
          usoRecomendado: variant.usoRecomendado ?? '',
          anchoTotalCm: toNumberOrNull(variant.medidas?.anchoTotalCm),
          profundidadAsientoCm: toNumberOrNull(
            variant.medidas?.profundidadAsientoCm
          ),
          alturaTotalCm: variant.medidas?.alturaTotalCm ?? '',
          alturaAsientoCm: variant.medidas?.alturaAsientoCm ?? '',
          anchoAsientoCm: toNumberOrNull(variant.medidas?.anchoAsientoCm),
          pesoKg: toNumberOrNull(variant.medidas?.pesoKg),
        };

        if (!variant.id) {
          const response = await addVariantMutation.mutateAsync(payload);
          return { index, id: response.data.id, contificoSync: response.data.contificoSync };
        }

        const response = await updateVariantMutation.mutateAsync({
          variantId: variant.id,
          payload,
        });
        return { index, id: response.data.id, contificoSync: response.data.contificoSync };
      })
    );

    let nextVariants = values.variants;
    for (const result of results) {
      if (result.status === 'fulfilled') {
        const { index, id } = result.value;
        if (nextVariants[index] && nextVariants[index].id !== id) {
          nextVariants = nextVariants.map((item, itemIndex) =>
            itemIndex === index ? { ...item, id } : item
          );
        }
      }
    }

    const hasFailures = results.some((result) => result.status === 'rejected');
    if (!hasFailures) {
      variantsForm.reset({ variants: nextVariants });
      void queryClient.invalidateQueries({ queryKey: ['inventory', 'products'] });
      void queryClient.invalidateQueries({ queryKey: ['products'] });

      const syncResults: NonNullable<VariantDto['contificoSync']>[] = [];
      for (const result of results) {
        if (result.status === 'fulfilled' && result.value.contificoSync) {
          syncResults.push(result.value.contificoSync);
        }
      }

      const anySynced = syncResults.some((sync) => sync.synced);
      const firstIssue = syncResults.find((sync) => !sync.synced);

      if (anySynced && !firstIssue) {
        toast.success('Cambios guardados y sincronizados con Contífico');
      } else if (firstIssue) {
        toast.warning('Cambios guardados en el ERP', {
          description: firstIssue.message || 'No se pudo completar la sincronización en Contífico.',
        });
      } else {
        toast.success('Cambios guardados en el ERP');
      }
    } else {
      // Conserva los IDs de las variantes nuevas que sí se crearon para que
      // reintentar el guardado no las duplique.
      for (const result of results) {
        if (result.status === 'fulfilled') {
          variantsForm.setValue(`variants.${result.value.index}.id`, result.value.id);
        }
      }
    }
  });

  const handleSave = () => {
    if (isCreate) {
      void handleCreate();
      return;
    }
    if (activeTab === 'variants' || activeTab === 'specifications') {
      void handleSaveVariants();
      return;
    }
    void handleSaveGeneral();
  };

  return (
    <>
      <Sheet
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) {
            requestClose();
          }
        }}
      >
        <SheetContent
          side="right"
          showClose={false}
          aria-describedby={undefined}
          className="w-full gap-0 p-0 sm:max-w-3xl"
        >
          {isCreate ? (
            <>
              <ProductDetailHeader product={null} onClose={requestClose} />
              <div className="flex-1 overflow-y-auto bg-white dark:bg-slate-900 px-6 py-6">
                <GeneralTab form={generalForm} />
              </div>
              <ProductDetailFooter
                canSave
                isSaving={isSaving}
                saveLabel="Crear producto"
                onCancel={requestClose}
                onSave={handleSave}
              />
            </>
          ) : isLoading && !product ? (
            <div className="flex-1 space-y-4 px-6 py-6">
              <Skeleton className="h-7 w-1/3" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-48 w-full" />
            </div>
          ) : product ? (
            <>
              <ProductDetailHeader
                product={product}
                onClose={requestClose}
                onRequestAnnul={() => setConfirmAnnulOpen(true)}
                onRequestReactivate={() => {
                  if (!productId) {
                    return;
                  }
                  updateProduct.mutate({ isActive: true });
                }}
                onRequestPermanentDelete={() => setConfirmPermanentOpen(true)}
              />
              <ProductDetailTabs
                activeTab={activeTab}
                onTabChange={setActiveTab}
                variantCount={variantsArray.fields.length}
              />
              <div className="flex-1 overflow-y-auto bg-white dark:bg-slate-900 px-6 py-6">
                {activeTab === 'general' && (
                  <GeneralTab
                    form={generalForm}
                    onToggleActive={(isActive) => {
                      if (!productId) {
                        return;
                      }
                      updateProduct.mutate({ isActive });
                    }}
                  />
                )}
                {activeTab === 'variants' && (
                  <VariantsTab
                    product={productForForm ?? product}
                    form={variantsForm}
                    variantsArray={variantsArray}
                    addVariant={addVariantMutation}
                    updateVariant={updateVariantMutation}
                    deleteVariant={deleteVariantMutation}
                    permanentDeleteVariant={permanentDeleteVariantMutation}
                    focusVariantId={focusVariantId}
                    createVariantRequest={createVariantRequest}
                    formProductId={formProductId}
                    showAnnulledVariants={showAnnulled}
                  />
                )}
                {activeTab === 'specifications' && (
                  <SpecificationsTab
                    product={productForForm ?? product}
                    form={variantsForm}
                    variantsArray={variantsArray}
                  />
                )}
              </div>
              <ProductDetailFooter
                lastUpdate={{ label: formatLastUpdate(product.updatedAt) }}
                canSave={activeTabIsDirty}
                isSaving={isSaving}
                onCancel={requestClose}
                onSave={handleSave}
              />
            </>
          ) : (
            <div className="flex-1 p-6 text-sm text-gray-500 dark:text-slate-400">No se encontró el producto.</div>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={confirmDiscardOpen} onOpenChange={setConfirmDiscardOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>¿Descartar cambios?</DialogTitle>
            <DialogDescription>
              Hay cambios sin guardar en este producto. Si cierras ahora, se perderán.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmDiscardOpen(false)}
              className="border-gray-300 text-gray-700 dark:text-slate-300"
            >
              Seguir editando
            </Button>
            <Button onClick={handleDiscard} className="bg-red-600 text-white hover:bg-red-700">
              Descartar cambios
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmAnnulOpen} onOpenChange={setConfirmAnnulOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Anular producto</DialogTitle>
            <DialogDescription>
              «{product?.name ?? ''}» y todas sus variantes pasarán a la lista
              de anulados. Podrás reactivarlos después o eliminarlos
              permanentemente.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmAnnulOpen(false)}
              className="border-gray-300 text-gray-700 dark:text-slate-300"
            >
              Cancelar
            </Button>
            <Button
              disabled={deleteProduct.isPending}
              onClick={() => {
                if (!productId) {
                  return;
                }
                deleteProduct.mutate(productId, {
                  onSuccess: () => {
                    setConfirmAnnulOpen(false);
                    close();
                  },
                });
              }}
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
              onClick={() => {
                if (!productId) {
                  return;
                }
                permanentDeleteProduct.mutate(productId, {
                  onSuccess: () => {
                    setConfirmPermanentOpen(false);
                    close();
                  },
                });
              }}
              disabled={permanentDeleteProduct.isPending}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              Eliminar permanentemente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
