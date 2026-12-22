'use client';

import { useEffect, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { resolveColorHex } from '../lib/color-palette';
import type { ProductDetailDto, VariantDto } from '../types/product.types';
import {
  generalSchema,
  variantsSchema,
  type GeneralFormValues,
  type VariantsFormValues,
} from '../schemas/product-schema';

const EMPTY_GENERAL: GeneralFormValues = {
  name: '',
  sku: '',
  categoryId: 0,
  subcategoryId: 0,
  line: '',
  category: '',
  subcategory: '',
  isActive: true,
  commercialDescription: '',
  keywords: [],
};

function createGeneralDefaults(): GeneralFormValues {
  return { ...EMPTY_GENERAL, keywords: [] };
}

function buildGeneralDefaults(product: ProductDetailDto): GeneralFormValues {
  return {
    ...EMPTY_GENERAL,
    name: product.name,
    sku: product.sku,
    categoryId: product.categoryId,
    subcategoryId: product.subcategoryId,
    line: product.line ?? '',
    category: product.category ?? '',
    subcategory: product.subcategory ?? '',
    isActive: product.isActive,
    commercialDescription: product.commercialDescription ?? '',
    keywords: product.keywords,
  };
}

function measurementToText(value: number | string | null | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

function buildVariantDefaults(variant: VariantDto) {
  return {
    id: variant.id,
    name: variant.name,
    sku: variant.sku,
    color: variant.colorHex ?? resolveColorHex(variant.color) ?? '#9CA3AF',
    colorLabel: variant.color ?? '',
    price: variant.price ?? 0,
    ivaPercent: variant.ivaPercent ?? 15,
    stock: variant.stock ?? 0,
    warehouseStocks: (variant.warehouseStocks ?? []).map((ws) => ({
      warehouseId: ws.warehouseId,
      quantity: ws.quantity,
    })),
    description: variant.description ?? '',
    descripcionContifico: variant.descripcionContifico ?? '',
    imageUrl: variant.imageUrl ?? '',
    isActive: variant.isActive,
    estadoId: variant.estadoId,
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
    medidas: {
      anchoTotalCm: measurementToText(variant.medidas?.anchoTotalCm),
      profundidadAsientoCm: measurementToText(variant.medidas?.profundidadAsientoCm),
      alturaTotalCm: measurementToText(variant.medidas?.alturaTotalCm),
      alturaAsientoCm: measurementToText(variant.medidas?.alturaAsientoCm),
      anchoAsientoCm: measurementToText(variant.medidas?.anchoAsientoCm),
      pesoKg: measurementToText(variant.medidas?.pesoKg),
    },
  };
}

function buildVariantsDefaults(product: ProductDetailDto): VariantsFormValues {
  return {
    variants: product.variants.map(buildVariantDefaults),
  };
}

export function useProductDetail(
  product: ProductDetailDto | null,
  isCreate = false,
  isOpen = true
) {
  const generalForm = useForm<GeneralFormValues>({
    resolver: zodResolver(generalSchema),
    defaultValues: EMPTY_GENERAL,
  });

  const variantsForm = useForm<VariantsFormValues>({
    resolver: zodResolver(variantsSchema),
    defaultValues: { variants: [] },
  });

  const variantsArray = useFieldArray({
    control: variantsForm.control,
    name: 'variants',
  });
  const [formProductId, setFormProductId] = useState<string | null>(null);

  // Los refetch en segundo plano (p. ej. al quitar un mapeo) no deben borrar
  // ediciones locales. Si el formulario está limpio, sí se sincroniza con la
  // última versión del producto.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    if (isCreate) {
      generalForm.reset(createGeneralDefaults());
      variantsForm.reset({ variants: [] });
      setFormProductId(null);
      return;
    }
    if (!product) {
      return;
    }
    if (generalForm.formState.isDirty || variantsForm.formState.isDirty) {
      // No sobrescribir ediciones locales; formProductId conserva el producto
      // al que pertenece el formulario actual.
      return;
    }
    generalForm.reset(buildGeneralDefaults(product));
    variantsForm.reset(buildVariantsDefaults(product));
    setFormProductId(product.id);
  }, [isCreate, isOpen, product, generalForm, variantsForm]);

  const resetAll = () => {
    if (isCreate || !product) {
      generalForm.reset(createGeneralDefaults());
      variantsForm.reset({ variants: [] });
      return;
    }
    generalForm.reset(buildGeneralDefaults(product));
    variantsForm.reset(buildVariantsDefaults(product));
  };

  const isDirty = generalForm.formState.isDirty || variantsForm.formState.isDirty;

  return {
    generalForm,
    variantsForm,
    variantsArray,
    formProductId,
    isDirty,
    resetAll,
  };
}
