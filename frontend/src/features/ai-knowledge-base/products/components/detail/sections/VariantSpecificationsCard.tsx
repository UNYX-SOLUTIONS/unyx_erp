'use client';

import { useState, type ReactNode } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { VariantsFormValues } from '../../../schemas/product-schema';
import type { VariantDto } from '../../../types/product.types';
import { detailInputClassName } from '../FormField';

function SpecField({
  label,
  htmlFor,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('space-y-1', className)}>
      <label
        htmlFor={htmlFor}
        className="block text-[10px] font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400"
      >
        {label}
      </label>
      {children}
    </div>
  );
}

interface VariantSpecificationsCardProps {
  form: UseFormReturn<VariantsFormValues>;
  index: number;
  variant?: VariantDto;
  defaultOpen?: boolean;
}

export function VariantSpecificationsCard({
  form,
  index,
  variant,
  defaultOpen = false,
}: VariantSpecificationsCardProps) {
  const errors = form.formState.errors.variants?.[index];
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <details
      open={isOpen}
      onToggle={(event) => setIsOpen(event.currentTarget.open)}
      className="group rounded-lg border border-gray-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      <summary className="flex cursor-pointer select-none items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-gray-900 dark:text-slate-100">
            {variant?.name ?? `Variante ${index + 1}`}
          </p>
          <p className="truncate text-xs text-gray-500 dark:text-slate-400">
            {variant?.sku ? `SKU: ${variant.sku}` : 'Variante nueva'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-500 dark:bg-slate-800 dark:text-slate-400">
            Opcional
          </span>
          <ChevronDown className="h-4 w-4 text-gray-400 transition-transform group-open:rotate-180" />
        </div>
      </summary>

      <div className="border-t border-gray-200 px-4 py-4 dark:border-slate-800">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SpecField label="Material" htmlFor={`variant-${index}-material`}>
            <input
              id={`variant-${index}-material`}
              className={detailInputClassName}
              placeholder="Ej: Madera maciza"
              {...form.register(`variants.${index}.material`)}
            />
          </SpecField>
          <SpecField label="Tapizado" htmlFor={`variant-${index}-tapizado`}>
            <input
              id={`variant-${index}-tapizado`}
              className={detailInputClassName}
              placeholder="Ej: Tela bouclé"
              {...form.register(`variants.${index}.tapizado`)}
            />
          </SpecField>
          <SpecField label="Estructura" htmlFor={`variant-${index}-estructura`}>
            <input
              id={`variant-${index}-estructura`}
              className={detailInputClassName}
              placeholder="Ej: Aluminio reforzado"
              {...form.register(`variants.${index}.estructura`)}
            />
          </SpecField>
          <SpecField label="Mecanismo" htmlFor={`variant-${index}-mecanismo`}>
            <input
              id={`variant-${index}-mecanismo`}
              className={detailInputClassName}
              placeholder="Ej: Reclinable manual"
              {...form.register(`variants.${index}.mecanismo`)}
            />
          </SpecField>
          <SpecField label="Protección UV" htmlFor={`variant-${index}-uv`}>
            <input
              id={`variant-${index}-uv`}
              className={detailInputClassName}
              placeholder="Ej: Sí, tratamiento UV50"
              {...form.register(`variants.${index}.proteccionUv`)}
            />
          </SpecField>
          <SpecField
            label="Resistencia intemperie"
            htmlFor={`variant-${index}-intemperie`}
          >
            <input
              id={`variant-${index}-intemperie`}
              className={detailInputClassName}
              placeholder="Ej: Uso exterior"
              {...form.register(`variants.${index}.resistenciaIntemperie`)}
            />
          </SpecField>
          <SpecField label="Apilable" htmlFor={`variant-${index}-apilable`}>
            <input
              id={`variant-${index}-apilable`}
              className={detailInputClassName}
              placeholder="Ej: Hasta 4 unidades"
              {...form.register(`variants.${index}.apilable`)}
            />
          </SpecField>
          <SpecField label="Brazos" htmlFor={`variant-${index}-brazos`}>
            <input
              id={`variant-${index}-brazos`}
              className={detailInputClassName}
              placeholder="Ej: Con brazos de madera"
              {...form.register(`variants.${index}.brazos`)}
            />
          </SpecField>
          <SpecField label="Soporte lumbar" htmlFor={`variant-${index}-lumbar`}>
            <input
              id={`variant-${index}-lumbar`}
              className={detailInputClassName}
              placeholder="Ej: Ajustable"
              {...form.register(`variants.${index}.soporteLumbar`)}
            />
          </SpecField>
          <SpecField label="Cabecera" htmlFor={`variant-${index}-cabecera`}>
            <input
              id={`variant-${index}-cabecera`}
              className={detailInputClassName}
              placeholder="Ej: Cabecera alta"
              {...form.register(`variants.${index}.cabecera`)}
            />
          </SpecField>
          <SpecField
            label="Uso recomendado"
            htmlFor={`variant-${index}-uso`}
            className="sm:col-span-2"
          >
            <input
              id={`variant-${index}-uso`}
              className={detailInputClassName}
              placeholder="Ej: Sala, terraza, oficina"
              {...form.register(`variants.${index}.usoRecomendado`)}
            />
          </SpecField>
        </div>

        <p className="mb-2 mt-5 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
          Medidas
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <SpecField label="Ancho total (cm)" htmlFor={`variant-${index}-ancho-total`}>
            <input
              id={`variant-${index}-ancho-total`}
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              className={detailInputClassName}
              placeholder="0"
              {...form.register(`variants.${index}.medidas.anchoTotalCm`)}
            />
          </SpecField>
          <SpecField
            label="Profundidad asiento (cm)"
            htmlFor={`variant-${index}-profundidad`}
          >
            <input
              id={`variant-${index}-profundidad`}
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              className={detailInputClassName}
              placeholder="0"
              {...form.register(`variants.${index}.medidas.profundidadAsientoCm`)}
            />
          </SpecField>
          <SpecField label="Altura total (cm)" htmlFor={`variant-${index}-altura-total`}>
            <input
              id={`variant-${index}-altura-total`}
              className={detailInputClassName}
              placeholder="0"
              {...form.register(`variants.${index}.medidas.alturaTotalCm`)}
            />
          </SpecField>
          <SpecField
            label="Altura asiento (cm)"
            htmlFor={`variant-${index}-altura-asiento`}
          >
            <input
              id={`variant-${index}-altura-asiento`}
              className={detailInputClassName}
              placeholder="0"
              {...form.register(`variants.${index}.medidas.alturaAsientoCm`)}
            />
          </SpecField>
          <SpecField label="Ancho asiento (cm)" htmlFor={`variant-${index}-ancho-asiento`}>
            <input
              id={`variant-${index}-ancho-asiento`}
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              className={detailInputClassName}
              placeholder="0"
              {...form.register(`variants.${index}.medidas.anchoAsientoCm`)}
            />
          </SpecField>
          <SpecField label="Peso (kg)" htmlFor={`variant-${index}-peso`}>
            <input
              id={`variant-${index}-peso`}
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              className={detailInputClassName}
              placeholder="0"
              {...form.register(`variants.${index}.medidas.pesoKg`)}
            />
          </SpecField>
        </div>

        {errors?.usoRecomendado?.message && (
          <p className="mt-2 text-[11px] font-medium text-rose-600">
            {errors.usoRecomendado.message}
          </p>
        )}
        <p className="mt-3 text-[11px] text-gray-400 dark:text-slate-500">
          Estos campos se guardan con la variante; aún no se usan en la tabla de
          productos.
        </p>
      </div>
    </details>
  );
}
