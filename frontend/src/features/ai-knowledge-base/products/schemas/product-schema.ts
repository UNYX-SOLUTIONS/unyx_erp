import { z } from 'zod';

export const generalSchema = z.object({
  name: z.string().trim().min(2, 'El nombre del producto es requerido'),
  sku: z.string().trim().min(2, 'El SKU es requerido'),
  categoryId: z.number().int().min(0).optional().default(0),
  subcategoryId: z.number().int().min(0).optional().default(0),
  line: z.string().optional().or(z.literal('')),
  category: z.string().optional().or(z.literal('')),
  subcategory: z.string().optional().or(z.literal('')),
  isActive: z.boolean(),
  commercialDescription: z.string().trim().max(1200).optional().or(z.literal('')),
  keywords: z.array(z.string()),
});

const optionalText = (max: number) =>
  z.string().trim().max(max).optional().or(z.literal(''));

export const variantSchema = z.object({
  id: z.string(),
  name: z.string().trim().min(1, 'El nombre de la variante es requerido'),
  sku: z.string().trim().min(1, 'El SKU de la variante es requerido'),
  color: z.string().optional().or(z.literal('')),
  colorLabel: z.string().trim().optional().or(z.literal('')),
  price: z.coerce.number().min(0, 'El precio debe ser mayor o igual a 0'),
  ivaPercent: z.coerce
    .number()
    .int('El IVA debe ser un número entero')
    .min(0)
    .max(100, 'El IVA debe estar entre 0 y 100'),
  stock: z.coerce
    .number()
    .int('El stock debe ser un número entero')
    .min(0, 'El stock no puede ser negativo')
    .default(0),
  warehouseStocks: z
    .array(
      z.object({
        warehouseId: z.string().min(1),
        quantity: z.coerce.number().int().min(0),
      })
    )
    .optional(),
  description: z.string().trim().optional().or(z.literal('')),
  descripcionContifico: z.string().trim().max(2000).optional().or(z.literal('')),
  imageUrl: z.string().trim().optional().or(z.literal('')),
  isActive: z.boolean(),
  estadoId: z.number().int().optional(),
  kommoTemplateId: z.string().nullable().optional(),
  garantiaId: z.number().int().positive().nullable().optional(),
  catalogoId: z.number().int().positive().nullable().optional(),
  material: optionalText(200),
  tapizado: optionalText(200),
  estructura: optionalText(200),
  mecanismo: optionalText(200),
  proteccionUv: optionalText(200),
  resistenciaIntemperie: optionalText(200),
  apilable: optionalText(100),
  brazos: optionalText(200),
  soporteLumbar: optionalText(200),
  cabecera: optionalText(200),
  usoRecomendado: optionalText(500),
  medidas: z.object({
    anchoTotalCm: optionalText(20),
    profundidadAsientoCm: optionalText(20),
    alturaTotalCm: optionalText(50),
    alturaAsientoCm: optionalText(50),
    anchoAsientoCm: optionalText(20),
    pesoKg: optionalText(20),
  }),
});

export const variantsSchema = z.object({
  variants: z.array(variantSchema),
});

export const productDetailSchema = z.object({
  general: generalSchema,
  variants: variantsSchema,
});

export type GeneralFormValues = z.infer<typeof generalSchema>;
export type VariantFormValues = z.infer<typeof variantSchema>;
export type VariantsFormValues = z.infer<typeof variantsSchema>;
export type ProductDetailFormValues = z.infer<typeof productDetailSchema>;
