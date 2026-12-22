import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api-types';
import { resolveColorHex } from '../lib/color-palette';
import type {
  CategoryDto,
  CreateProductPayload,
  CreateTaxonomyCategoryPayload,
  CreateTaxonomySubcategoryPayload,
  CreateVariantPayload,
  ContificoCatalogItem,
  ExternalHealthResult,
  ExternalImportResult,
  ExternalPendingItem,
  ExternalPendingResult,
  ExternalRepairInput,
  ExternalSource,
  KbSyncStatus,
  KbValidationStatus,
  KommoTemplateDto,
  MetaCatalogItem,
  ProductDetailDto,
  ProductDto,
  ProductListParams,
  TaxonomyCategoryDto,
  TaxonomySubcategoryDto,
  UpdateProductPayload,
  UpdateTaxonomyCategoryPayload,
  UpdateTaxonomySubcategoryPayload,
  UpdateVariantPayload,
  VariantDto,
  VariantSpecsPayload,
} from '../types/product.types';

/**
 * Capa de datos de la sección "Productos" de la Base de conocimiento.
 *
 * Lee y gestiona los productos y variantes directamente contra nuestra base de
 * datos PostgreSQL a través de `/api/v1/products`.
 * Las integraciones externas (Kommo, Meta, Contifico) conservan sus rutas BFF.
 */
const PRODUCTS_BASE = '/api/v1/products';
const BASE = '/api/v1/integrations/altosa';
const PAGE_SIZE = 100;

interface NativeBackendVariantDto {
  id: string;
  productId: string;
  sku: string;
  name: string;
  color: string | null;
  colorHex: string | null;
  price: number | null;
  taxRate?: number | null;
  stock: number;
  imageUrl: string | null;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
  especificaciones: Record<string, unknown> | null;
  attributes?: Record<string, unknown> | null;
  customFields?: Record<string, unknown> | null;
  warehouseStocks?: Array<{
    warehouseId: string;
    warehouseCode: string;
    warehouseName: string;
    quantity: number;
    reserved: number;
    unavailable: number;
  }>;
  contificoSync?: {
    synced: boolean;
    status: 'SYNCED' | 'SKIPPED' | 'ERROR';
    externalId?: string | null;
    externalCode?: string | null;
    message?: string;
  };
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

interface NativeBackendProductDto {
  id: string;
  sku: string;
  name: string;
  line: string | null;
  category: string | null;
  subcategory: string | null;
  description: string | null;
  commercialDescription: string | null;
  keywords: string[];
  thumbnailUrl: string | null;
  sourceUrl: string | null;
  validation: KbValidationStatus;
  syncStatus: KbSyncStatus;
  isActive: boolean;
  variantCount: number;
  price: number | null;
  priceFrom: boolean;
  primaryColor: string | null;
  stock: number;
  customFields?: Record<string, unknown> | null;
  variants?: NativeBackendVariantDto[];
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

function stableNumericId(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) || 1;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function readString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function readBoolean(value: unknown): boolean {
  return value === true;
}

function normalizeOptionalUrl(value: string | null | undefined): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function buildMeta(page: number, limit: number, total: number) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
}

function mapNativeVariantToDto(
  variant: NativeBackendVariantDto,
  productId: string,
  index: number
): VariantDto {
  const specs = asRecord(variant.especificaciones);
  const attrs = asRecord(variant.attributes);
  const medidasRaw = asRecord(attrs.medidas);
  const altosaMeta = asRecord(asRecord(variant.customFields).altosa);

  const ivaPercent = readNumber(variant.taxRate) ?? 15;
  const price = readNumber(variant.price);
  const ivaUsd =
    readNumber(altosaMeta.ivaUsd) ??
    (price === null ? null : Math.round(price * ivaPercent * 100) / 10000);
  const priceWithIva =
    readNumber(altosaMeta.precioConIva) ??
    (price === null || ivaUsd === null
      ? null
      : Math.round((price + ivaUsd) * 10000) / 10000);

  return {
    id: variant.id,
    productId: variant.productId || productId,
    sku: variant.sku,
    name: variant.name?.trim() || variant.color?.trim() || variant.sku || `Variante ${index + 1}`,
    color: variant.color,
    colorHex: variant.colorHex ?? resolveColorHex(variant.color),
    price,
    ivaPercent,
    ivaUsd,
    priceWithIva,
    stock: readNumber(variant.stock) ?? 0,
    imageUrl: variant.imageUrl,
    description: variant.description,
    descripcionContifico: readString(altosaMeta.descripcionContifico),
    material: readString(specs.material) ?? readString(attrs.material),
    tapizado: readString(specs.tapizado) ?? readString(attrs.tapizado),
    estructura: readString(specs.estructura) ?? readString(attrs.estructura),
    mecanismo: readString(specs.mecanismo),
    proteccionUv: readString(specs.proteccion_uv),
    resistenciaIntemperie: readString(specs.resistencia_intemperie),
    apilable: readString(specs.apilable),
    brazos: readString(specs.brazos),
    soporteLumbar: readString(specs.soporte_lumbar),
    cabecera: readString(specs.cabecera),
    usoRecomendado: readString(specs.uso_recomendado),
    medidas: {
      anchoTotalCm: readNumber(specs.ancho_total_cm) ?? readNumber(medidasRaw.anchoTotalCm),
      profundidadAsientoCm:
        readNumber(specs.profundidad_asiento_cm) ?? readNumber(medidasRaw.profundidadAsientoCm),
      alturaTotalCm:
        readString(specs.altura_total_cm) ??
        (specs.altura_total_cm !== undefined && specs.altura_total_cm !== null
          ? String(specs.altura_total_cm)
          : readString(medidasRaw.alturaTotalCm)),
      alturaAsientoCm:
        readString(specs.altura_asiento_cm) ??
        (specs.altura_asiento_cm !== undefined && specs.altura_asiento_cm !== null
          ? String(specs.altura_asiento_cm)
          : readString(medidasRaw.alturaAsientoCm)),
      anchoAsientoCm: readNumber(specs.ancho_asiento_cm) ?? readNumber(medidasRaw.anchoAsientoCm),
      pesoKg: readNumber(specs.peso_kg) ?? readNumber(medidasRaw.pesoKg),
    },
    isActive: variant.isActive,
    estadoId: variant.deletedAt ? 3 : variant.isActive ? 1 : 2,
    sortOrder: variant.sortOrder ?? index,
    kommoTemplateId: readString(altosaMeta.kommoTemplateId),
    kommoTemplate: null,
    metaRetailerId: readString(altosaMeta.metaRetailerId),
    metaMappingLocked: readBoolean(altosaMeta.metaMappingLocked),
    contificoId: readString(altosaMeta.contificoId),
    contificoSku: readString(altosaMeta.contificoSku),
    contificoMappingLocked: readBoolean(altosaMeta.contificoMappingLocked),
    garantiaId: readNumber(altosaMeta.garantiaId),
    catalogoId: readNumber(altosaMeta.catalogoId),
    warehouseStocks: variant.warehouseStocks ?? [],
    contificoSync: variant.contificoSync,
    createdAt: variant.createdAt,
    updatedAt: variant.updatedAt,
  };
}

function buildCategoryId(categoryName: string | null | undefined): number {
  const clean = (categoryName ?? '').trim().toLowerCase();
  return clean ? stableNumericId(clean) : 0;
}

function buildSubcategoryId(
  categoryName: string | null | undefined,
  subcategoryName: string | null | undefined
): number {
  const cat = (categoryName ?? '').trim().toLowerCase();
  const sub = (subcategoryName ?? '').trim().toLowerCase();
  return cat && sub ? stableNumericId(`${cat}:${sub}`) : 0;
}

function mapNativeProductToDto(product: NativeBackendProductDto): ProductDetailDto {
  const altosaMeta = asRecord(asRecord(product.customFields).altosa);
  const categoryName = product.category ?? product.line ?? null;
  const subcategoryName = product.subcategory ?? null;
  const variants = (product.variants ?? []).map((variant, index) =>
    mapNativeVariantToDto(variant, product.id, index)
  );
  const firstVariantImage =
    variants.find((variant) => Boolean(variant.imageUrl?.trim()))?.imageUrl ?? null;

  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    line: product.line ?? categoryName,
    category: categoryName,
    subcategory: subcategoryName,
    categoryId: buildCategoryId(categoryName),
    subcategoryId: buildSubcategoryId(categoryName, subcategoryName),
    description: product.description,
    commercialDescription: product.commercialDescription,
    keywords: product.keywords ?? [],
    thumbnailUrl: product.thumbnailUrl ?? firstVariantImage,
    sourceUrl: product.sourceUrl,
    validation: product.validation,
    syncStatus: product.syncStatus,
    isActive: product.isActive,
    estadoId: product.deletedAt ? 3 : product.isActive ? 1 : 2,
    variantCount: product.variantCount ?? variants.length,
    price: readNumber(product.price),
    priceFrom: product.priceFrom ?? variants.length > 1,
    primaryColor: product.primaryColor ?? variants[0]?.color ?? null,
    variants,
    kommoTemplateId: readString(altosaMeta.kommoTemplateId),
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

function buildVariantSpecsObject(
  payload: VariantSpecsPayload,
  extra?: { stock?: number }
): Record<string, unknown> | undefined {
  const entries: Record<string, unknown> = {};
  if (extra?.stock !== undefined) entries.stock = extra.stock;
  if (payload.material !== undefined) entries.material = payload.material || null;
  if (payload.tapizado !== undefined) entries.tapizado = payload.tapizado || null;
  if (payload.estructura !== undefined) entries.estructura = payload.estructura || null;
  if (payload.mecanismo !== undefined) entries.mecanismo = payload.mecanismo || null;
  if (payload.proteccionUv !== undefined) entries.proteccion_uv = payload.proteccionUv || null;
  if (payload.resistenciaIntemperie !== undefined) {
    entries.resistencia_intemperie = payload.resistenciaIntemperie || null;
  }
  if (payload.apilable !== undefined) entries.apilable = payload.apilable || null;
  if (payload.brazos !== undefined) entries.brazos = payload.brazos || null;
  if (payload.soporteLumbar !== undefined) entries.soporte_lumbar = payload.soporteLumbar || null;
  if (payload.cabecera !== undefined) entries.cabecera = payload.cabecera || null;
  if (payload.usoRecomendado !== undefined) {
    entries.uso_recomendado = payload.usoRecomendado || null;
  }
  if (payload.anchoTotalCm !== undefined) entries.ancho_total_cm = payload.anchoTotalCm;
  if (payload.profundidadAsientoCm !== undefined) {
    entries.profundidad_asiento_cm = payload.profundidadAsientoCm;
  }
  if (payload.alturaTotalCm !== undefined) entries.altura_total_cm = payload.alturaTotalCm || null;
  if (payload.alturaAsientoCm !== undefined) {
    entries.altura_asiento_cm = payload.alturaAsientoCm || null;
  }
  if (payload.anchoAsientoCm !== undefined) entries.ancho_asiento_cm = payload.anchoAsientoCm;
  if (payload.pesoKg !== undefined) entries.peso_kg = payload.pesoKg;

  return Object.keys(entries).length > 0 ? entries : undefined;
}

export async function fetchAllProducts(): Promise<ProductDetailDto[]> {
  const all: ProductDetailDto[] = [];
  let page = 1;

  for (;;) {
    const response = await apiClient.get<ApiResponse<NativeBackendProductDto[]>>(
      PRODUCTS_BASE,
      {
        params: {
          page,
          limit: PAGE_SIZE,
          includeDeleted: true,
        },
      }
    );

    const items = (response.data.data ?? []).map(mapNativeProductToDto);
    all.push(...items);

    const totalPages = response.data.meta?.totalPages ?? 1;
    if (page >= totalPages) {
      break;
    }
    page += 1;
  }

  return all;
}

function matchesFilters(product: ProductDto, params: ProductListParams): boolean {
  const activeFilter = params.active ?? 'active';
  const estadoId = product.estadoId ?? (product.isActive ? 1 : 2);
  if (activeFilter === 'active' && estadoId !== 1) {
    return false;
  }
  if (activeFilter === 'inactive' && estadoId !== 2) {
    return false;
  }
  if (activeFilter === 'annulled' && estadoId !== 3) {
    return false;
  }
  if (params.validation && product.validation !== params.validation) {
    return false;
  }
  if (params.syncStatus && product.syncStatus !== params.syncStatus) {
    return false;
  }
  if (params.line) {
    const line = params.line.toLowerCase();
    const candidates = [product.line, product.category, product.subcategory]
      .filter((value): value is string => Boolean(value))
      .map((value) => value.toLowerCase());
    if (!candidates.includes(line)) {
      return false;
    }
  }
  if (params.search) {
    const query = params.search.toLowerCase();
    const haystack = [
      product.name,
      product.sku,
      product.category,
      product.subcategory,
      ...product.keywords,
    ]
      .filter((value): value is string => Boolean(value))
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(query)) {
      return false;
    }
  }
  return true;
}

export function buildProductListResponse(
  products: ProductDetailDto[],
  params: ProductListParams
): ApiResponse<ProductDto[]> {
  const filtered = products.filter((product) => matchesFilters(product, params));

  const page = params.page ?? 1;
  const limit = params.limit ?? 20;
  const start = (page - 1) * limit;

  return {
    success: true,
    data: filtered.slice(start, start + limit),
    meta: buildMeta(page, limit, filtered.length),
  };
}

export async function listProducts(params: ProductListParams): Promise<ApiResponse<ProductDto[]>> {
  return buildProductListResponse(await fetchAllProducts(), params);
}

export async function listCategories(): Promise<ApiResponse<CategoryDto[]>> {
  const products = await fetchAllProducts();
  const byCategory = new Map<
    string,
    { id: number; nombre: string; subcategorias: Map<string, number> }
  >();

  for (const product of products) {
    const categoryName = (product.category ?? product.line ?? '').trim();
    if (!categoryName) {
      continue;
    }
    const categoryKey = categoryName.toLowerCase();
    let entry = byCategory.get(categoryKey);
    if (!entry) {
      entry = {
        id: buildCategoryId(categoryName),
        nombre: categoryName,
        subcategorias: new Map<string, number>(),
      };
      byCategory.set(categoryKey, entry);
    }

    const subcategoryName = (product.subcategory ?? '').trim();
    if (subcategoryName && !entry.subcategorias.has(subcategoryName)) {
      entry.subcategorias.set(
        subcategoryName,
        buildSubcategoryId(categoryName, subcategoryName)
      );
    }
  }

  const data: CategoryDto[] = Array.from(byCategory.values())
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    .map((entry) => ({
      id: entry.id,
      nombre: entry.nombre,
      subcategorias: Array.from(entry.subcategorias.entries())
        .sort(([a], [b]) => a.localeCompare(b, 'es'))
        .map(([nombre, id]) => ({ id, nombre })),
    }));

  return { success: true, data };
}

export async function listCategoriesAdmin(): Promise<
  ApiResponse<TaxonomyCategoryDto[]>
> {
  const response = await apiClient.get<ApiResponse<TaxonomyCategoryDto[]>>(
    `${BASE}/categories?scope=admin`
  );
  const categories = response.data.data;
  const hasAdminShape = categories.every(
    (category) =>
      typeof category.isActive === 'boolean' &&
      typeof category.isSystem === 'boolean' &&
      typeof category.sortOrder === 'number' &&
      typeof category.productCount === 'number' &&
      category.subcategorias.every(
        (subcategory) =>
          typeof subcategory.isActive === 'boolean' &&
          typeof subcategory.isSystem === 'boolean' &&
          typeof subcategory.productCount === 'number'
      )
  );
  if (!hasAdminShape) {
    throw new Error(
      'Altosa no está actualizado: la vista de administración de categorías no devolvió isActive/isSystem/productCount. Despliega altosa-api con update.sh --api-only.'
    );
  }
  return response.data;
}

export async function createCategory(
  payload: CreateTaxonomyCategoryPayload
): Promise<ApiResponse<TaxonomyCategoryDto>> {
  const response = await apiClient.post<ApiResponse<TaxonomyCategoryDto>>(
    `${BASE}/categories`,
    payload
  );
  return response.data;
}

export async function updateCategory(
  id: number,
  payload: UpdateTaxonomyCategoryPayload
): Promise<ApiResponse<TaxonomyCategoryDto>> {
  const response = await apiClient.patch<ApiResponse<TaxonomyCategoryDto>>(
    `${BASE}/categories/${id}`,
    payload
  );
  return response.data;
}

export async function deleteCategory(id: number): Promise<ApiResponse<{ id: number }>> {
  const response = await apiClient.delete<ApiResponse<{ id: number }>>(
    `${BASE}/categories/${id}`
  );
  return response.data;
}

export async function createSubcategory(
  payload: CreateTaxonomySubcategoryPayload
): Promise<ApiResponse<TaxonomySubcategoryDto>> {
  const response = await apiClient.post<ApiResponse<TaxonomySubcategoryDto>>(
    `${BASE}/subcategories`,
    payload
  );
  return response.data;
}

export async function updateSubcategory(
  id: number,
  payload: UpdateTaxonomySubcategoryPayload
): Promise<ApiResponse<TaxonomySubcategoryDto>> {
  const response = await apiClient.patch<ApiResponse<TaxonomySubcategoryDto>>(
    `${BASE}/subcategories/${id}`,
    payload
  );
  return response.data;
}

export async function deleteSubcategory(
  id: number
): Promise<ApiResponse<{ id: number }>> {
  const response = await apiClient.delete<ApiResponse<{ id: number }>>(
    `${BASE}/subcategories/${id}`
  );
  return response.data;
}

export async function getProductById(id: string): Promise<ApiResponse<ProductDetailDto>> {
  const response = await apiClient.get<ApiResponse<NativeBackendProductDto>>(
    `${PRODUCTS_BASE}/${encodeURIComponent(id)}`,
    { params: { includeDeleted: true } }
  );
  return { success: true, data: mapNativeProductToDto(response.data.data) };
}

function variantCreateBody(payload: CreateVariantPayload) {
  const especificaciones = buildVariantSpecsObject(payload);
  return {
    sku: payload.sku?.trim() || undefined,
    name: payload.name.trim() || payload.color?.trim() || 'Variante',
    color: payload.color?.trim() || undefined,
    colorHex: payload.colorHex?.trim() || resolveColorHex(payload.color) || undefined,
    price: payload.price ?? null,
    taxRate: payload.ivaPercent ?? 15,
    stock: payload.stock ?? 0,
    imageUrl: normalizeOptionalUrl(payload.imageUrl),
    description: payload.description?.trim() || undefined,
    isActive: payload.isActive,
    sortOrder: payload.sortOrder,
    ...(especificaciones ? { especificaciones } : {}),
  };
}

function variantUpdateBody(payload: UpdateVariantPayload) {
  const body: Record<string, unknown> = {};
  if (payload.sku !== undefined) {
    body.sku = payload.sku.trim() || undefined;
  }
  if (payload.name !== undefined) {
    body.name = payload.name.trim() || undefined;
  }
  if (payload.color !== undefined) {
    body.color = payload.color.trim();
  }
  if (payload.colorHex !== undefined) {
    body.colorHex = payload.colorHex.trim();
  }
  if (payload.description !== undefined) {
    body.description = payload.description;
  }
  if (payload.price !== undefined) {
    body.price = payload.price;
  }
  if (payload.ivaPercent !== undefined) {
    body.taxRate = payload.ivaPercent;
  }
  if (payload.stock !== undefined) {
    body.stock = payload.stock;
  }
  if (payload.warehouseStocks !== undefined) {
    body.warehouseStocks = payload.warehouseStocks;
  }
  if (payload.imageUrl !== undefined) {
    body.imageUrl = normalizeOptionalUrl(payload.imageUrl) ?? '';
  }
  if (payload.isActive !== undefined) {
    body.isActive = payload.isActive;
  }
  if (payload.sortOrder !== undefined) {
    body.sortOrder = payload.sortOrder;
  }

  const especificaciones = buildVariantSpecsObject(payload);
  if (especificaciones) {
    body.especificaciones = especificaciones;
  }

  return body;
}

export async function createProduct(
  payload: CreateProductPayload
): Promise<ApiResponse<ProductDetailDto>> {
  const generatedSku =
    payload.sku?.trim() ||
    `PRD-${Date.now().toString(36).toUpperCase()}`;

  const response = await apiClient.post<ApiResponse<NativeBackendProductDto>>(PRODUCTS_BASE, {
    sku: generatedSku,
    name: payload.name,
    line: payload.line || undefined,
    category: payload.category || undefined,
    subcategory: payload.subcategory || undefined,
    keywords: payload.keywords ?? undefined,
    commercialDescription: payload.commercialDescription || undefined,
    description: payload.description || undefined,
    isActive: payload.isActive,
    thumbnailUrl: normalizeOptionalUrl(payload.thumbnailUrl),
    sourceUrl: normalizeOptionalUrl(payload.sourceUrl),
    variants: (payload.variants ?? []).map(variantCreateBody),
  });

  return { success: true, data: mapNativeProductToDto(response.data.data) };
}

export async function updateProduct(
  id: string,
  payload: UpdateProductPayload
): Promise<ApiResponse<ProductDetailDto>> {
  const body: Record<string, unknown> = {};
  if (payload.sku !== undefined) {
    body.sku = payload.sku;
  }
  if (payload.name !== undefined) {
    body.name = payload.name;
  }
  if (payload.line !== undefined) {
    body.line = payload.line || '';
  }
  if (payload.category !== undefined) {
    body.category = payload.category || '';
  }
  if (payload.subcategory !== undefined) {
    body.subcategory = payload.subcategory || '';
  }
  if (payload.keywords !== undefined) {
    body.keywords = payload.keywords;
  }
  if (payload.commercialDescription !== undefined) {
    body.commercialDescription = payload.commercialDescription;
  }
  if (payload.description !== undefined) {
    body.description = payload.description;
  }
  if (payload.isActive !== undefined) {
    body.isActive = payload.isActive;
  }
  if (payload.thumbnailUrl !== undefined) {
    body.thumbnailUrl = normalizeOptionalUrl(payload.thumbnailUrl) ?? '';
  }
  if (payload.sourceUrl !== undefined) {
    body.sourceUrl = normalizeOptionalUrl(payload.sourceUrl) ?? '';
  }

  const response = await apiClient.patch<ApiResponse<NativeBackendProductDto>>(
    `${PRODUCTS_BASE}/${encodeURIComponent(id)}`,
    body
  );
  return { success: true, data: mapNativeProductToDto(response.data.data) };
}

export async function deleteProduct(id: string): Promise<ApiResponse<ProductDto>> {
  const response = await apiClient.delete<ApiResponse<NativeBackendProductDto>>(
    `${PRODUCTS_BASE}/${encodeURIComponent(id)}`
  );
  return { success: true, data: mapNativeProductToDto(response.data.data) };
}

export interface PermanentDeleteResult {
  id: number;
  skus?: string[];
  sku?: string | null;
  deleted: boolean;
}

export async function permanentlyDeleteProduct(
  id: string
): Promise<ApiResponse<PermanentDeleteResult>> {
  await apiClient.delete(`${PRODUCTS_BASE}/${encodeURIComponent(id)}`, {
    params: { permanent: true },
  });
  return { success: true, data: { id: 0, deleted: true } };
}

export async function listVariants(productId: string): Promise<ApiResponse<VariantDto[]>> {
  const response = await apiClient.get<ApiResponse<NativeBackendVariantDto[]>>(
    `${PRODUCTS_BASE}/${encodeURIComponent(productId)}/variants`
  );
  return {
    success: true,
    data: (response.data.data ?? []).map((variant, index) =>
      mapNativeVariantToDto(variant, productId, index)
    ),
  };
}

export async function addVariant(
  productId: string,
  payload: CreateVariantPayload
): Promise<ApiResponse<VariantDto>> {
  const response = await apiClient.post<ApiResponse<NativeBackendVariantDto>>(
    `${PRODUCTS_BASE}/${encodeURIComponent(productId)}/variants`,
    variantCreateBody(payload)
  );
  return { success: true, data: mapNativeVariantToDto(response.data.data, productId, 0) };
}

export async function updateVariant(
  productId: string,
  variantId: string,
  payload: UpdateVariantPayload
): Promise<ApiResponse<VariantDto>> {
  const response = await apiClient.patch<ApiResponse<NativeBackendVariantDto>>(
    `${PRODUCTS_BASE}/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variantId)}`,
    variantUpdateBody(payload)
  );
  return { success: true, data: mapNativeVariantToDto(response.data.data, productId, 0) };
}

export async function deleteVariant(
  productId: string,
  variantId: string
): Promise<ApiResponse<VariantDto>> {
  const response = await apiClient.delete<ApiResponse<NativeBackendVariantDto>>(
    `${PRODUCTS_BASE}/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variantId)}`
  );
  return { success: true, data: mapNativeVariantToDto(response.data.data, productId, 0) };
}

export async function permanentlyDeleteVariant(
  productId: string,
  variantId: string
): Promise<ApiResponse<PermanentDeleteResult>> {
  await apiClient.delete(
    `${PRODUCTS_BASE}/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variantId)}`,
    { params: { permanent: true } }
  );
  return { success: true, data: { id: 0, deleted: true } };
}

export async function uploadVariantImage(
  file: File
): Promise<ApiResponse<{ url: string; path: string }>> {
  const formData = new FormData();
  formData.append('file', file);
  const response = await apiClient.post<ApiResponse<{ url: string; path: string }>>(
    `${PRODUCTS_BASE}/uploads/image`,
    formData,
    { headers: { 'Content-Type': null } }
  );
  return response.data;
}

// ---------------------------------------------------------------------------
// Contifico: búsqueda e importación a demanda (selector del panel de producto)
// ---------------------------------------------------------------------------

export interface ContificoProductSuggestion {
  contificoId: string;
  sku: string;
  name: string;
  category: string | null;
  price: number | null;
  stock: number;
  imageUrl: string | null;
  barcode: string | null;
  alreadyAdded: boolean;
  localProductId: string | null;
}

export interface ContificoImportResult {
  localProductId: string;
  altosaProductId?: number;
  sku: string;
  name: string;
  created: boolean;
  updated: boolean;
}

export async function searchContificoProducts(
  _query: string,
  _limit = 8
): Promise<ApiResponse<ContificoProductSuggestion[]>> {
  return { success: true, data: [] };
}

export async function importContificoProduct(_payload: {
  contificoId?: string;
  sku?: string;
}): Promise<ApiResponse<ContificoImportResult>> {
  throw new Error('La integración con Contifico está desconectada en el frontend.');
}

export async function searchContificoCatalog(
  _search: string,
  _limit = 20
): Promise<ApiResponse<ContificoCatalogItem[]>> {
  return { success: true, data: [] };
}

// ---------------------------------------------------------------------------
// Ingesta inversa: desconectada para evitar llamadas a Contifico desde el front
// ---------------------------------------------------------------------------

export async function getExternalPending(_params: {
  limit?: number;
  search?: string;
  source?: ExternalSource | 'all';
} = {}): Promise<ApiResponse<ExternalPendingResult>> {
  return {
    success: true,
    data: {
      items: [],
      counts: { meta: 0, contifico: 0, total: 0 },
      warnings: [],
    },
  };
}

export async function importExternalItems(
  items: ExternalPendingItem[]
): Promise<ApiResponse<ExternalImportResult>> {
  if (items.some((item) => item.source === 'contifico' || item.sources.includes('contifico'))) {
    throw new Error('La integración con Contifico está desconectada en el frontend.');
  }
  const response = await apiClient.post<ApiResponse<ExternalImportResult>>(
    `${BASE}/external/import`,
    { items },
    { timeout: 120_000 }
  );
  return response.data;
}

export async function getExternalHealth(_params?: {
  refresh?: boolean;
}): Promise<ApiResponse<ExternalHealthResult>> {
  return {
    success: true,
    data: {
      checkedAt: new Date().toISOString(),
      counts: {
        contificoMissing: 0,
        contificoInactive: 0,
        contificoMismatch: 0,
        metaMissing: 0,
        totalIssues: 0,
        warnings: 0,
      },
      items: [],
      warnings: [],
    },
  };
}

export async function repairExternalMapping(
  input: ExternalRepairInput
): Promise<ApiResponse<Record<string, unknown>>> {
  if (input.source === 'contifico') {
    throw new Error('La integración con Contifico está desconectada en el frontend.');
  }
  const response = await apiClient.post<ApiResponse<Record<string, unknown>>>(
    `${BASE}/external/repair`,
    input,
    { timeout: 60_000 }
  );
  return response.data;
}

// ---------------------------------------------------------------------------
// Kommo: plantillas de chat
// ---------------------------------------------------------------------------

export interface KommoSyncResult {
  fetched: number;
  created: number;
  updated: number;
  unchanged: number;
  deactivated: number;
}

export async function searchKommoTemplates(
  search?: string,
  limit = 50
): Promise<ApiResponse<KommoTemplateDto[]>> {
  const response = await apiClient.get<ApiResponse<KommoTemplateDto[]>>(
    '/api/v1/integrations/kommo/templates',
    {
      params: {
        ...(search ? { search } : {}),
        limit,
      },
      timeout: 30_000,
    }
  );
  return response.data;
}

export async function syncKommoTemplates(): Promise<ApiResponse<KommoSyncResult>> {
  const response = await apiClient.post<ApiResponse<KommoSyncResult>>(
    '/api/v1/integrations/kommo/sync-templates',
    {},
    { timeout: 120_000 }
  );
  return response.data;
}

// ---------------------------------------------------------------------------
// Meta: catálogo de WhatsApp para el mapeo de variantes
// ---------------------------------------------------------------------------

export async function searchMetaCatalog(
  query: string,
  limit = 20
): Promise<ApiResponse<{ items: MetaCatalogItem[] }>> {
  const response = await apiClient.get<ApiResponse<{ items: MetaCatalogItem[] }>>(
    `${BASE}/meta/catalog/search`,
    {
      params: { q: query, limit },
      timeout: 30_000,
    }
  );
  return response.data;
}

export async function getMetaCatalogItem(
  retailerId: string
): Promise<ApiResponse<MetaCatalogItem>> {
  const response = await apiClient.get<ApiResponse<MetaCatalogItem>>(
    `${BASE}/meta/catalog/item`,
    {
      params: { retailerId },
      timeout: 30_000,
    }
  );
  return response.data;
}
