// frontend/src/features/warehouse/inventory/api/inventory-api.ts

import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api-types';
import type { InventoryProduct, InventoryVariant } from '../types/inventory.types';

interface AltosaVariantRaw {
  id: number;
  sku: string | null;
  nombre?: string | null;
  color?: string | null;
  precioUsd: number | null;
  porcentajeIva?: number | null;
  especificacionesAdicionales?: string | null;
  especificaciones?: { stock?: number | string } | null;
  estado?: { id: number } | null;
  isActive: boolean;
  imagenUrl?: string | null;
}

interface AltosaProductRaw {
  id: number;
  nombre: string;
  categoria?: { nombre: string } | null;
  subcategoria?: { nombre: string } | null;
  estado?: { id: number } | null;
  isActive: boolean;
  updatedAt?: string | null;
  variantes?: AltosaVariantRaw[];
}

interface NativeVariantRaw {
  id: string;
  sku: string | null;
  name?: string | null;
  color?: string | null;
  stock?: number | string | null;
  imageUrl?: string | null;
  isActive?: boolean;
  deletedAt?: string | null;
}

interface NativeProductRaw {
  id: string;
  sku?: string | null;
  name: string;
  line?: string | null;
  category?: string | null;
  subcategory?: string | null;
  thumbnailUrl?: string | null;
  isActive?: boolean;
  deletedAt?: string | null;
  updatedAt?: string | null;
  variants?: NativeVariantRaw[];
}

type CatalogProductRaw = AltosaProductRaw | NativeProductRaw;

function isNativeProduct(product: CatalogProductRaw): product is NativeProductRaw {
  return 'variants' in product;
}

function readNumber(value: unknown): number | null {
  const parsed =
    typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

function readStock(value: unknown): number {
  const numeric = readNumber(value);
  if (numeric === null) {
    return 0;
  }
  return Math.max(0, Math.trunc(numeric));
}

function parseAltosaStock(variant: AltosaVariantRaw): number {
  if (variant.especificaciones && typeof variant.especificaciones === 'object') {
    return readStock(variant.especificaciones.stock);
  }
  if (variant.especificacionesAdicionales) {
    try {
      const parsed = JSON.parse(variant.especificacionesAdicionales) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return readStock((parsed as Record<string, unknown>).stock);
      }
    } catch {
      return 0;
    }
  }
  return 0;
}

function mapNativeVariant(variant: NativeVariantRaw, productId: string): InventoryVariant | null {
  const sku = variant.sku?.trim();
  if (!sku || variant.deletedAt) {
    return null;
  }
  return {
    id: String(variant.id),
    productId,
    sku,
    name: variant.name?.trim() || variant.color?.trim() || sku,
    color: variant.color ?? null,
    physicalStock: readStock(variant.stock),
    imageUrl: variant.imageUrl ?? null,
    isActive: variant.isActive !== false,
  };
}

function mapAltosaVariant(variant: AltosaVariantRaw, productId: string): InventoryVariant | null {
  const sku = variant.sku?.trim();
  if (!sku) {
    return null;
  }
  const isActive = variant.isActive && (variant.estado?.id ?? 1) === 1;
  return {
    id: String(variant.id),
    productId,
    sku,
    name: variant.nombre?.trim() || variant.color?.trim() || sku,
    color: variant.color ?? null,
    physicalStock: parseAltosaStock(variant),
    imageUrl: variant.imagenUrl ?? null,
    isActive,
  };
}

function mapProduct(product: CatalogProductRaw): InventoryProduct | null {
  if (isNativeProduct(product)) {
    if (product.isActive === false || product.deletedAt) {
      return null;
    }
    const variants = (product.variants ?? [])
      .map((variant) => mapNativeVariant(variant, String(product.id)))
      .filter((variant): variant is InventoryVariant => variant !== null && variant.isActive);
    if (variants.length === 0) {
      return null;
    }
    return {
      id: String(product.id),
      sku: product.sku?.trim() || variants[0]?.sku || String(product.id),
      name: product.name,
      line: product.line ?? null,
      category: product.category ?? null,
      subcategory: product.subcategory ?? null,
      physicalStock: variants.reduce((sum, variant) => sum + variant.physicalStock, 0),
      variantCount: variants.length,
      imageUrl:
        product.thumbnailUrl ||
        variants.find((variant) => variant.imageUrl)?.imageUrl ||
        null,
      isActive: true,
      updatedAt: product.updatedAt ?? new Date().toISOString(),
      variants,
    };
  }

  const isActive = product.isActive && (product.estado?.id ?? 1) === 1;
  if (!isActive) {
    return null;
  }
  const variants = (product.variantes ?? [])
    .map((variant) => mapAltosaVariant(variant, String(product.id)))
    .filter((variant): variant is InventoryVariant => variant !== null && variant.isActive);
  if (variants.length === 0) {
    return null;
  }
  return {
    id: String(product.id),
    sku: variants[0]?.sku ?? `ALT-${product.id}`,
    name: product.nombre,
    line: product.subcategoria?.nombre ?? product.categoria?.nombre ?? null,
    category: product.categoria?.nombre ?? null,
    subcategory: product.subcategoria?.nombre ?? null,
    physicalStock: variants.reduce((sum, variant) => sum + variant.physicalStock, 0),
    variantCount: variants.length,
    imageUrl: variants.find((variant) => variant.imageUrl)?.imageUrl ?? null,
    isActive: true,
    updatedAt: product.updatedAt ?? new Date().toISOString(),
    variants,
  };
}

export async function fetchInventoryProducts(): Promise<InventoryProduct[]> {
  const all: InventoryProduct[] = [];
  let page = 1;
  const pageSize = 100;

  for (;;) {
    const response = await apiClient.get<ApiResponse<CatalogProductRaw[]>>(
      '/api/v1/integrations/altosa/products',
      {
        params: {
          page,
          pageSize,
          withVariants: 'true',
          active: 'all',
          includeInactiveVariants: 'true',
        },
      }
    );
    const products = (response.data.data ?? [])
      .map(mapProduct)
      .filter((product): product is InventoryProduct => product !== null);
    all.push(...products);

    const totalPages = response.data.meta?.totalPages ?? 1;
    if (page >= totalPages) {
      break;
    }
    page += 1;
  }

  return all;
}
