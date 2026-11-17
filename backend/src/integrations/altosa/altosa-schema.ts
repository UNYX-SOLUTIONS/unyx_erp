import { z } from 'zod';

export const altosaIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const altosaSkuParamSchema = z.object({
  sku: z.string().trim().min(1).max(120),
});

export const altosaProductsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  subcategoryId: z.coerce.number().int().positive().optional(),
  active: z.enum(['all', 'true', 'false']).default('all'),
  withVariants: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  includeInactiveVariants: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

export const altosaDocumentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
  search: z.string().trim().max(120).optional(),
  source: z.string().trim().max(80).optional(),
  includeContent: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

export const altosaActiveQuerySchema = z.object({
  active: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
});

export const altosaAllActiveQuerySchema = z.object({
  active: z.enum(['all', 'true', 'false']).default('all'),
});
export type AltosaAllActiveQuery = z.infer<typeof altosaAllActiveQuerySchema>;

export const altosaWarrantiesQuerySchema = z.object({
  active: z
    .enum(['all', 'true', 'false'])
    .default('all')
    .transform((value) => (value === 'all' ? undefined : value === 'true')),
});

const taxonomyName = z.string().trim().min(1).max(120);
const taxonomySortOrder = z.number().int().min(0).max(1_000_000);

export const altosaCategoriesQuerySchema = z.object({
  scope: z.enum(['visible', 'admin']).default('visible'),
});

export const altosaCategoryCreateBodySchema = z.object({
  nombre: taxonomyName,
  subcategorias: z.array(taxonomyName).min(1).max(50),
});

export const altosaCategoryUpdateBodySchema = z.object({
  nombre: taxonomyName.optional(),
  isActive: z.boolean().optional(),
  sortOrder: taxonomySortOrder.optional(),
});

export const altosaSubcategoryCreateBodySchema = z.object({
  idCategoria: z.number().int().positive(),
  nombre: taxonomyName,
  sortOrder: taxonomySortOrder.optional(),
});

export const altosaSubcategoryUpdateBodySchema = z.object({
  nombre: taxonomyName.optional(),
  isActive: z.boolean().optional(),
  sortOrder: taxonomySortOrder.optional(),
});

const optionalUrl = z.string().trim().url().max(500).optional().or(z.literal(''));
const optionalExternalUrl = z.string().trim().max(1000).nullable().optional();

export const altosaCatalogUpdateBodySchema = z.object({
  keyword: z.string().trim().max(200).nullable().optional(),
  driveUrl: z.string().trim().max(1000).nullable().optional(),
  archivo: z.string().trim().max(500).nullable().optional(),
  paginas: z.coerce.number().int().positive().nullable().optional(),
  observaciones: z.string().trim().max(2000).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const altosaCatalogCreateBodySchema =
  altosaCatalogUpdateBodySchema.extend({
    keyword: z.string().trim().min(1).max(200),
  });

export const altosaWarrantyCreateBodySchema = z.object({
  meses: z.number().int().min(0).max(1200).nullable().optional(),
  especial: z.string().trim().max(2000).nullable().optional(),
  observaciones: z.string().trim().max(4000).nullable().optional(),
  fuenteUrl: optionalUrl.nullable().optional(),
  isActive: z.boolean().optional(),
});

export const altosaWarrantyUpdateBodySchema =
  altosaWarrantyCreateBodySchema.partial();

export const altosaVariantBodySchema = z.object({
  sku: z.string().trim().max(80).optional(),
  nombre: z.string().trim().min(1).max(300).optional(),
  isActive: z.boolean().optional(),
  color: z.string().trim().max(80).optional(),
  descripcion: z.string().trim().max(2000).optional(),
  descripcionContifico: z.string().trim().max(2000).optional(),
  precioUsd: z.coerce.number().min(0).max(1_000_000).optional(),
  porcentajeIva: z.coerce.number().int().min(0).max(100).optional(),
  material: z.string().trim().max(200).optional(),
  tapizado: z.string().trim().max(200).optional(),
  estructura: z.string().trim().max(200).optional(),
  mecanismo: z.string().trim().max(200).optional(),
  proteccionUv: z.string().trim().max(200).optional(),
  resistenciaIntemperie: z.string().trim().max(200).optional(),
  apilable: z.string().trim().max(100).optional(),
  brazos: z.string().trim().max(200).optional(),
  soporteLumbar: z.string().trim().max(200).optional(),
  cabecera: z.string().trim().max(200).optional(),
  usoRecomendado: z.string().trim().max(500).optional(),
  especificacionesAdicionales: z.string().trim().max(2000).optional(),
  imagenUrl: optionalUrl,
  urlProducto: optionalUrl,
  anchoTotalCm: z.coerce.number().min(0).max(100000).optional(),
  profundidadAsientoCm: z.coerce.number().min(0).max(100000).optional(),
  alturaTotalCm: z.string().trim().max(50).optional(),
  alturaAsientoCm: z.string().trim().max(50).optional(),
  anchoAsientoCm: z.coerce.number().min(0).max(100000).optional(),
  pesoKg: z.coerce.number().min(0).max(100000).optional(),
  garantiaId: z.coerce.number().int().positive().nullable().optional(),
  catalogoId: z.coerce.number().int().positive().nullable().optional(),
  estadoId: z.coerce.number().int().positive().max(32767).optional(),
  kommoTemplateId: z.string().trim().min(1).max(80).nullable().optional(),
  metaRetailerId: z.string().trim().max(100).nullable().optional(),
  metaMappingLocked: z.boolean().optional(),
  contificoId: z.string().trim().max(100).nullable().optional(),
  contificoSku: z.string().trim().max(120).nullable().optional(),
  contificoMappingLocked: z.boolean().optional(),
  writeThroughMeta: z.boolean().optional(),
  writeThroughContifico: z.boolean().optional(),
});

export const altosaUpdateVariantBodySchema = altosaVariantBodySchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const altosaMetaCatalogSearchQuerySchema = z.object({
  q: z.string().trim().min(2).max(80),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const altosaMetaCatalogItemQuerySchema = z.object({
  retailerId: z.string().trim().min(1).max(100),
});

export const altosaMetaFeedQuerySchema = z.object({
  scope: z.enum(['published', 'meta', 'active', 'all']).default('published'),
});

export const altosaCreateProductBodySchema = z.object({
  sku: z.string().trim().min(1).max(80).optional(),
  nombre: z.string().trim().min(1).max(200),
  line: z.string().trim().max(120).optional(),
  category: z.string().trim().max(120).optional(),
  subcategory: z.string().trim().max(160).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  keywords: z.array(z.string().trim().min(1).max(120)).max(100).optional(),
  descripcion: z.string().trim().max(2000).optional(),
  usoRecomendado: z.string().trim().max(500).optional(),
  subcategoryId: z.coerce.number().int().positive().optional(),
  estadoId: z.coerce.number().int().positive().max(32767).optional(),
  kommoTemplateId: z.string().trim().min(1).max(80).nullable().optional(),
  variantes: z.array(altosaVariantBodySchema).max(100).optional(),
});

export const altosaUpdateProductBodySchema = z.object({
  sku: z.string().trim().min(1).max(80).optional(),
  nombre: z.string().trim().min(1).max(200).optional(),
  line: z.string().trim().max(120).optional(),
  category: z.string().trim().max(120).optional(),
  subcategory: z.string().trim().max(160).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  keywords: z.array(z.string().trim().min(1).max(120)).max(100).optional(),
  descripcion: z.string().trim().max(2000).nullable().optional(),
  usoRecomendado: z.string().trim().max(500).nullable().optional(),
  subcategoryId: z.coerce.number().int().positive().optional(),
  estadoId: z.coerce.number().int().positive().max(32767).optional(),
  isActive: z.boolean().optional(),
  kommoTemplateId: z.string().trim().min(1).max(80).nullable().optional(),
});

export const altosaPermanentDeleteQuerySchema = z.object({
  permanent: z.enum(['true', 'false']).optional(),
});

export const altosaVariantProductQuerySchema = z.object({
  productId: z.coerce.number().int().positive().optional(),
  permanent: z.enum(['true', 'false']).optional(),
});

export const altosaSyncVariantSchema = z.object({
  sku: z.string().trim().min(1).max(80),
  nombre: z.string().trim().min(1).max(300).nullable().optional(),
  color: z.string().trim().max(80).nullable().optional(),
  descripcion: z.string().trim().max(2000).nullable().optional(),
  precioUsd: z.number().min(0).max(1_000_000).nullable().optional(),
  imagenUrl: optionalUrl.nullable().optional(),
  especificaciones: z.record(z.unknown()).nullable().optional(),
  isActive: z.boolean().optional(),
  contificoId: z.string().trim().max(100).nullable().optional(),
  contificoSku: z.string().trim().max(120).nullable().optional(),
});

export const altosaSyncProductSchema = z.object({
  codigo: z.string().trim().min(1).max(80),
  nombre: z.string().trim().min(1).max(300),
  descripcion: z.string().trim().max(2000).nullable().optional(),
  usoRecomendado: z.string().trim().max(500).nullable().optional(),
  categoria: z.string().trim().min(1).max(300),
  subcategoria: z.string().trim().max(300).nullable().optional(),
  estado: z.enum(['A', 'I']).default('A'),
  updateTaxonomy: z.boolean().optional().default(false),
  variantes: z.array(altosaSyncVariantSchema).max(100).default([]),
});

export const altosaSyncProductsBodySchema = z.object({
  items: z.array(altosaSyncProductSchema).min(1).max(100),
  syncExternals: z.boolean().optional().default(false),
  writeThroughMeta: z.boolean().optional().default(false),
  writeThroughContifico: z.boolean().optional().default(false),
});

export const altosaExternalPendingQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(1000).default(200),
  search: z.string().trim().max(120).optional(),
  source: z.enum(['all', 'meta', 'contifico']).default('all'),
});

export const altosaExternalImportItemSchema = z.object({
  source: z.enum(['meta', 'contifico']),
  externalId: z.string().trim().min(1).max(150),
  sku: z.string().trim().max(120).nullable().optional(),
  name: z.string().trim().min(1).max(300),
  baseName: z.string().trim().max(300).nullable().optional(),
  color: z.string().trim().max(120).nullable().optional(),
  price: z.number().min(0).max(1_000_000).nullable().optional(),
  imageUrl: optionalExternalUrl,
  url: optionalExternalUrl,
  category: z.string().trim().max(200).nullable().optional(),
  subcategory: z.string().trim().max(200).nullable().optional(),
  stock: z.number().int().min(0).max(10_000_000).nullable().optional(),
  barcode: z.string().trim().max(120).nullable().optional(),
  metaRetailerId: z.string().trim().max(100).nullable().optional(),
  contificoId: z.string().trim().max(100).nullable().optional(),
  contificoSku: z.string().trim().max(120).nullable().optional(),
});

export const altosaExternalImportBodySchema = z.object({
  items: z.array(altosaExternalImportItemSchema).min(1).max(100),
});

export const altosaExternalHealthQuerySchema = z.object({
  refresh: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

export const altosaExternalRepairBodySchema = z.object({
  variantId: z.coerce.number().int().positive(),
  source: z.enum(['meta', 'contifico']),
  action: z.enum(['republish', 'recreate', 'reactivate', 'unmap']),
});

export type AltosaCategoryCreateBody = z.infer<
  typeof altosaCategoryCreateBodySchema
>;
export type AltosaCategoryUpdateBody = z.infer<
  typeof altosaCategoryUpdateBodySchema
>;
export type AltosaSubcategoryCreateBody = z.infer<
  typeof altosaSubcategoryCreateBodySchema
>;
export type AltosaSubcategoryUpdateBody = z.infer<
  typeof altosaSubcategoryUpdateBodySchema
>;

export type AltosaSyncVariant = z.infer<typeof altosaSyncVariantSchema>;
export type AltosaSyncProduct = z.infer<typeof altosaSyncProductSchema>;
export type AltosaExternalPendingQuery = z.infer<typeof altosaExternalPendingQuerySchema>;
export type AltosaExternalImportItem = z.infer<typeof altosaExternalImportItemSchema>;
export type AltosaExternalHealthQuery = z.infer<typeof altosaExternalHealthQuerySchema>;
export type AltosaExternalRepairBody = z.infer<typeof altosaExternalRepairBodySchema>;

export type AltosaVariantBody = z.infer<typeof altosaVariantBodySchema>;
export type AltosaCatalogUpdateBody = z.infer<
  typeof altosaCatalogUpdateBodySchema
>;
export type AltosaCatalogCreateBody = z.infer<
  typeof altosaCatalogCreateBodySchema
>;
export type AltosaUpdateVariantBody = z.infer<typeof altosaUpdateVariantBodySchema>;
export type AltosaCreateProductBody = z.infer<typeof altosaCreateProductBodySchema>;
export type AltosaUpdateProductBody = z.infer<typeof altosaUpdateProductBodySchema>;

export type AltosaProductsQuery = z.infer<typeof altosaProductsQuerySchema>;
export type AltosaDocumentsQuery = z.infer<typeof altosaDocumentsQuerySchema>;
export type AltosaActiveQuery = z.infer<typeof altosaActiveQuerySchema>;
export type AltosaWarrantiesQuery = z.infer<typeof altosaWarrantiesQuerySchema>;
export type AltosaWarrantyCreateBody = z.infer<typeof altosaWarrantyCreateBodySchema>;
export type AltosaWarrantyUpdateBody = z.infer<typeof altosaWarrantyUpdateBodySchema>;
export type AltosaMetaCatalogSearchQuery = z.infer<typeof altosaMetaCatalogSearchQuerySchema>;
export type AltosaMetaCatalogItemQuery = z.infer<typeof altosaMetaCatalogItemQuerySchema>;
export type AltosaMetaFeedQuery = z.infer<typeof altosaMetaFeedQuerySchema>;
