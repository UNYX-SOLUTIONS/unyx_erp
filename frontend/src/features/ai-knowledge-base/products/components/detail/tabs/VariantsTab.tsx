'use client';

import { useEffect, useRef, useState } from 'react';
import type { UseFieldArrayReturn, UseFormReturn } from 'react-hook-form';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAddVariant } from '../../../hooks/useAddVariant';
import { useDeleteVariant } from '../../../hooks/useDeleteVariant';
import { usePermanentDeleteVariant } from '../../../hooks/usePermanentDeleteVariant';
import { useUpdateVariant } from '../../../hooks/useUpdateVariant';
import { VariantCard } from '../sections/VariantCard';
import type { ProductDetailDto } from '../../../types/product.types';
import type { VariantsFormValues } from '../../../schemas/product-schema';

interface VariantsTabProps {
  product: ProductDetailDto;
  form: UseFormReturn<VariantsFormValues>;
  variantsArray: UseFieldArrayReturn<VariantsFormValues, 'variants'>;
  addVariant: ReturnType<typeof useAddVariant>;
  updateVariant: ReturnType<typeof useUpdateVariant>;
  deleteVariant: ReturnType<typeof useDeleteVariant>;
  permanentDeleteVariant: ReturnType<typeof usePermanentDeleteVariant>;
  focusVariantId?: string | null;
  createVariantRequest?: number;
  formProductId?: string | null;
  showAnnulledVariants?: boolean;
}

export function VariantsTab({
  product,
  form,
  variantsArray,
  addVariant,
  updateVariant,
  deleteVariant,
  permanentDeleteVariant,
  focusVariantId,
  createVariantRequest = 0,
  formProductId = null,
  showAnnulledVariants = false,
}: VariantsTabProps) {
  const { fields } = variantsArray;
  const watchedVariants = form.watch('variants');
  const activeCount = watchedVariants.filter((variant) => variant.isActive).length;
  const [autoOpenIndex, setAutoOpenIndex] = useState<number | null>(null);
  const handledCreateRequest = useRef(0);
  const isBusy =
    addVariant.isPending ||
    updateVariant.isPending ||
    deleteVariant.isPending ||
    permanentDeleteVariant.isPending;

  const appendBlankVariant = () => {
    const nextIndex = variantsArray.fields.length;
    variantsArray.append({
      id: '',
      name: product.name,
      sku: '',
      color: '#9CA3AF',
      colorLabel: '',
      price: 0,
      ivaPercent: 15,
      description: '',
      descripcionContifico: '',
      imageUrl: '',
      isActive: true,
      kommoTemplateId: null,
      garantiaId: null,
      catalogoId: null,
      material: '',
      tapizado: '',
      estructura: '',
      mecanismo: '',
      proteccionUv: '',
      resistenciaIntemperie: '',
      apilable: '',
      brazos: '',
      soporteLumbar: '',
      cabecera: '',
      usoRecomendado: '',
      medidas: {
        anchoTotalCm: '',
        profundidadAsientoCm: '',
        alturaTotalCm: '',
        alturaAsientoCm: '',
        anchoAsientoCm: '',
        pesoKg: '',
      },
    });
    setAutoOpenIndex(nextIndex);
  };

  useEffect(() => {
    if (!createVariantRequest || handledCreateRequest.current === createVariantRequest) {
      return;
    }
    // Espera a que useProductDetail haya hidratado el formulario con este
    // producto para no marcarlo dirty antes de tiempo.
    if (formProductId !== product.id) {
      return;
    }
    handledCreateRequest.current = createVariantRequest;
    appendBlankVariant();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createVariantRequest, formProductId, product.id]);

  const handleAdd = () => {
    appendBlankVariant();
  };

  const handleDuplicate = (index: number) => {
    const current = form.getValues(`variants.${index}`);
    const nextIndex = fields.length;
    variantsArray.append({
      ...current,
      id: '',
      name: `${current.name} (copia)`,
      sku: '',
    });
    setAutoOpenIndex(nextIndex);
  };

  const handleRemove = (index: number) => {
    const current = form.getValues(`variants.${index}`);
    if (!current.id) {
      variantsArray.remove(index);
      return;
    }
    deleteVariant.mutate(current.id, {
      onSuccess: (response) => {
        if (!showAnnulledVariants) {
          variantsArray.remove(index);
          return;
        }
        form.setValue(`variants.${index}.isActive`, response.data.isActive, {
          shouldDirty: false,
        });
        form.setValue(
          `variants.${index}.estadoId`,
          response.data.estadoId ?? 3,
          { shouldDirty: false }
        );
      },
    });
  };

  const handlePermanentDelete = (index: number) => {
    const current = form.getValues(`variants.${index}`);
    if (!current.id) {
      variantsArray.remove(index);
      return;
    }
    permanentDeleteVariant.mutate(current.id, {
      onSuccess: () => variantsArray.remove(index),
    });
  };

  const handleToggleActive = (index: number) => {
    const current = form.getValues(`variants.${index}`);
    if (!current.id) {
      form.setValue(`variants.${index}.isActive`, !current.isActive, {
        shouldDirty: true,
      });
      return;
    }
    const nextActive = !current.isActive;
    form.setValue(`variants.${index}.isActive`, nextActive, {
      shouldDirty: true,
    });
    form.setValue(
      `variants.${index}.estadoId`,
      nextActive ? 1 : current.estadoId === 3 ? 3 : 2,
      { shouldDirty: true }
    );
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
              Variantes del producto
            </h3>
            <span className="rounded-full bg-blue-50 dark:bg-blue-900/30 px-2.5 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-300">
              {activeCount} {activeCount === 1 ? 'activa' : 'activas'}
            </span>
          </div>
          <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
            Administra atributos, precios y garantías específicas para cada variante.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={handleAdd}
          disabled={isBusy}
          className="gap-1.5 border-blue-200 bg-blue-50/50 text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-900/20 dark:text-blue-300 dark:hover:bg-blue-900/40"
        >
          <Plus className="h-4 w-4" />
          Agregar variante
        </Button>
      </div>

      {fields.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-gray-300 px-6 py-12 text-center">
          <p className="text-sm font-medium text-gray-900 dark:text-slate-100">Sin variantes todavía</p>
          <p className="text-xs text-gray-500 dark:text-slate-400">
            Agrega la primera variante para este producto (color, SKU y precio).
          </p>
          <Button
            variant="outline"
            onClick={handleAdd}
            disabled={isBusy}
            className="mt-1 gap-1.5 border-gray-300 text-gray-700 dark:text-slate-300"
          >
            <Plus className="h-4 w-4" />
            Agregar variante
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {fields.map((field, index) => (
            <VariantCard
              key={field.id}
              productId={product.id}
              form={form}
              index={index}
              isBusy={isBusy}
              initialTemplate={product.variants[index]?.kommoTemplate ?? null}
              initialMetaRetailerId={product.variants[index]?.metaRetailerId ?? null}
              initialMetaMappingLocked={product.variants[index]?.metaMappingLocked ?? false}
              initialContificoId={product.variants[index]?.contificoId ?? null}
              initialContificoSku={product.variants[index]?.contificoSku ?? null}
              initialContificoMappingLocked={
                product.variants[index]?.contificoMappingLocked ?? false
              }
              isFocused={
                (focusVariantId != null &&
                  product.variants[index]?.id === focusVariantId) ||
                autoOpenIndex === index
              }
              defaultOpen={autoOpenIndex === index ? true : undefined}
              onDuplicate={handleDuplicate}
              onRemove={handleRemove}
              onToggleActive={handleToggleActive}
              onPermanentDelete={handlePermanentDelete}
              isPermanentDeleting={permanentDeleteVariant.isPending}
            />
          ))}
        </div>
      )}
    </div>
  );
}