'use client';

import type { UseFieldArrayReturn, UseFormReturn } from 'react-hook-form';
import type { ProductDetailDto } from '../../../types/product.types';
import type { VariantsFormValues } from '../../../schemas/product-schema';
import { VariantSpecificationsCard } from '../sections/VariantSpecificationsCard';

interface SpecificationsTabProps {
  product: ProductDetailDto;
  form: UseFormReturn<VariantsFormValues>;
  variantsArray: UseFieldArrayReturn<VariantsFormValues, 'variants'>;
}

export function SpecificationsTab({
  product,
  form,
  variantsArray,
}: SpecificationsTabProps) {
  const { fields } = variantsArray;

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
          Especificaciones de las variantes
        </h3>
        <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
          Medidas y características técnicas por variante. Los cambios se
          guardan junto con la variante.
        </p>
      </div>

      {fields.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-300 px-6 py-12 text-center">
          <p className="text-sm font-medium text-gray-900 dark:text-slate-100">
            Sin variantes todavía
          </p>
          <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
            Agrega una variante en “Variantes y precios” para completar sus
            especificaciones.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {fields.map((field, index) => (
            <VariantSpecificationsCard
              key={field.id}
              form={form}
              index={index}
              variant={product.variants[index]}
              defaultOpen={index === 0}
            />
          ))}
        </div>
      )}
    </div>
  );
}
