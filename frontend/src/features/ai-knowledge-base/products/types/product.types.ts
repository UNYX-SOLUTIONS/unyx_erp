export type KbValidationStatus = 'APROBADO' | 'PENDIENTE' | 'REQUIERE_CORRECCION' | 'SIN_PRECIO';

export type KbSyncStatus = 'SINCRONIZADO' | 'SIN_SINCRONIZAR';

export type ProductStatus = 'approved' | 'pending' | 'needsCorrection' | 'noPrice';

export type ProductSyncStatus = 'synced' | 'notSynced';

export type ProductLine = string;

export interface CategoryDto {
  id: number;
  nombre: string;
  subcategorias: Array<{ id: number; nombre: string }>;
}

export interface TaxonomySubcategoryDto {
  id: number;
  idCategoria: number;
  nombre: string;
  isActive: boolean;
  isSystem: boolean;
  sortOrder: number;
  productCount: number;
}

export interface TaxonomyCategoryDto {
  id: number;
  nombre: string;
  isActive: boolean;
  isSystem: boolean;
  sortOrder: number;
  productCount: number;
  subcategorias: TaxonomySubcategoryDto[];
}

export interface CreateTaxonomyCategoryPayload {
  nombre: string;
  subcategorias: string[];
}

export interface UpdateTaxonomyCategoryPayload {
  nombre?: string;
  isActive?: boolean;
  sortOrder?: number;
}

export interface CreateTaxonomySubcategoryPayload {
  idCategoria: number;
  nombre: string;
  sortOrder?: number;
}

export interface UpdateTaxonomySubcategoryPayload {
  nombre?: string;
  isActive?: boolean;
  sortOrder?: number;
}

export type ProductDetailTab = 'general' | 'variants' | 'specifications';

export interface ProductVariantInfo {
  count: number;
  label?: string;
}

export interface ProductLastUpdate {
  label: string;
  author?: string;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  line: string;
  categoryId?: number;
  subcategoryId?: number;
  thumbnailUrl?: string | null;
  isActive?: boolean;
  estadoId?: number;
  variants: ProductVariantInfo;
  variantDetails: VariantDto[];
  price: number | null;
  priceFrom: boolean;
  status: ProductStatus;
  syncStatus: ProductSyncStatus;
  lastUpdate: ProductLastUpdate;
}

export interface VariantMeasurements {
  anchoTotalCm: number | null;
  profundidadAsientoCm: number | null;
  alturaTotalCm: string | null;
  alturaAsientoCm: string | null;
  anchoAsientoCm: number | null;
  pesoKg: number | null;
}

export interface WarehouseStockSummaryDto {
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  quantity: number;
  reserved: number;
  unavailable: number;
}

export interface VariantDto {
  id: string;
  productId: string;
  sku: string;
  name: string;
  color: string | null;
  colorHex: string | null;
  price: number | null;
  ivaPercent: number;
  ivaUsd: number | null;
  priceWithIva: number | null;
  stock: number;
  imageUrl: string | null;
  description: string | null;
  descripcionContifico: string | null;
  material: string | null;
  tapizado: string | null;
  estructura: string | null;
  mecanismo: string | null;
  proteccionUv: string | null;
  resistenciaIntemperie: string | null;
  apilable: string | null;
  brazos: string | null;
  soporteLumbar: string | null;
  cabecera: string | null;
  usoRecomendado: string | null;
  medidas: VariantMeasurements;
  isActive: boolean;
  estadoId?: number;
  sortOrder: number;
  kommoTemplateId?: string | null;
  kommoTemplate?: KommoTemplateDto | null;
  metaRetailerId?: string | null;
  metaMappingLocked?: boolean;
  contificoId?: string | null;
  contificoSku?: string | null;
  contificoMappingLocked?: boolean;
  garantiaId?: number | null;
  catalogoId: number | null;
  warehouseStocks?: WarehouseStockSummaryDto[];
  contificoSync?: {
    synced: boolean;
    status: 'SYNCED' | 'SKIPPED' | 'ERROR';
    externalId?: string | null;
    externalCode?: string | null;
    message?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface MetaCatalogItem {
  retailerId: string;
  name: string;
  imageUrl: string | null;
  price: string | null;
  availability: string | null;
  visibility: string | null;
  url: string | null;
}

export interface KommoTemplateDto {
  id: string;
  kommoId: number;
  name: string;
  type: string;
  content: string | null;
  isActive?: boolean;
  updatedAt?: string;
}

export interface ProductDto {
  id: string;
  sku: string;
  name: string;
  line: string | null;
  category: string | null;
  subcategory: string | null;
  categoryId: number;
  subcategoryId: number;
  description: string | null;
  commercialDescription: string | null;
  keywords: string[];
  thumbnailUrl: string | null;
  sourceUrl: string | null;
  validation: KbValidationStatus;
  syncStatus: KbSyncStatus;
  isActive: boolean;
  estadoId: number;
  variantCount: number;
  price: number | null;
  priceFrom: boolean;
  primaryColor: string | null;
  variants?: VariantDto[];
  kommoTemplateId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProductDetailDto extends ProductDto {
  variants: VariantDto[];
  kommoTemplate?: KommoTemplateDto | null;
}

export interface ProductListParams {
  page?: number;
  limit?: number;
  search?: string;
  validation?: KbValidationStatus;
  syncStatus?: KbSyncStatus;
  line?: string;
  active?: 'active' | 'inactive' | 'annulled' | 'all';
}

export interface VariantSpecsPayload {
  material?: string;
  tapizado?: string;
  estructura?: string;
  mecanismo?: string;
  proteccionUv?: string;
  resistenciaIntemperie?: string;
  apilable?: string;
  brazos?: string;
  soporteLumbar?: string;
  cabecera?: string;
  usoRecomendado?: string;
  anchoTotalCm?: number | null;
  profundidadAsientoCm?: number | null;
  alturaTotalCm?: string;
  alturaAsientoCm?: string;
  anchoAsientoCm?: number | null;
  pesoKg?: number | null;
}

export interface CreateVariantPayload extends VariantSpecsPayload {
  sku?: string;
  name: string;
  color?: string;
  colorHex?: string;
  price?: number | null;
  ivaPercent?: number;
  catalogoId?: number | null;
  stock?: number;
  warehouseStocks?: Array<{ warehouseId: string; quantity: number }>;
  imageUrl?: string;
  description?: string;
  descripcionContifico?: string;
  isActive?: boolean;
  sortOrder?: number;
  kommoTemplateId?: string | null;
  garantiaId?: number | null;
}

export type UpdateVariantPayload = Partial<CreateVariantPayload> &
  VariantSpecsPayload & {
    metaRetailerId?: string | null;
    metaMappingLocked?: boolean;
    contificoId?: string | null;
    contificoSku?: string | null;
    contificoMappingLocked?: boolean;
  };

export type ExternalSource = 'meta' | 'contifico';

export interface ExternalPendingItem {
  source: ExternalSource;
  sources: ExternalSource[];
  externalId: string;
  sku: string | null;
  metaRetailerId: string | null;
  contificoId: string | null;
  contificoSku: string | null;
  name: string;
  price: number | null;
  imageUrl: string | null;
  url: string | null;
  stock: number | null;
  category: string | null;
  barcode: string | null;
  availability: string | null;
}

export interface ExternalPendingResult {
  items: ExternalPendingItem[];
  counts: { meta: number; contifico: number; total: number };
  warnings: string[];
}

export interface ExternalImportResult {
  productsCreated: number;
  productsReused: number;
  variantsCreated: number;
  variantsSkipped: number;
  created: Array<{
    productId: number;
    productName: string;
    variantId: number;
    sku: string;
  }>;
  errors: string[];
}

export interface ContificoCatalogItem {
  externalId: string;
  sku: string;
  name: string;
  category: string | null;
  price: number | null;
  stock: number;
  barcode: string | null;
  isActive: boolean;
}

export type ExternalHealthStatus =
  | 'ok'
  | 'inactive'
  | 'missing'
  | 'mismatch'
  | 'unmapped'
  | 'unknown';

export interface ExternalHealthItem {
  variantId: number;
  productId: number;
  productName: string;
  variantName: string | null;
  sku: string | null;
  contifico: ExternalHealthStatus;
  meta: ExternalHealthStatus;
  contificoId: string | null;
  metaRetailerId: string | null;
}

export interface ExternalHealthResult {
  checkedAt: string;
  counts: {
    contificoMissing: number;
    contificoInactive: number;
    contificoMismatch: number;
    metaMissing: number;
    totalIssues: number;
    warnings: number;
  };
  items: ExternalHealthItem[];
  warnings: string[];
}

export type ExternalRepairSource = 'meta' | 'contifico';
export type ExternalRepairAction =
  | 'republish'
  | 'recreate'
  | 'reactivate'
  | 'unmap';

export interface ExternalRepairInput {
  variantId: number;
  source: ExternalRepairSource;
  action: ExternalRepairAction;
}

export interface CreateProductPayload {
  sku: string;
  name: string;
  line?: string;
  category?: string;
  subcategory?: string;
  categoryId?: number;
  subcategoryId?: number;
  description?: string;
  commercialDescription?: string;
  keywords?: string[];
  validation?: KbValidationStatus;
  syncStatus?: KbSyncStatus;
  isActive?: boolean;
  thumbnailUrl?: string;
  sourceUrl?: string;
  variants?: CreateVariantPayload[];
}

export type UpdateProductPayload = Omit<Partial<CreateProductPayload>, 'variants'>;
