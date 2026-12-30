// frontend/src/features/orders/api/orders-api.ts

import { apiClient } from '@/lib/api-client';
import type { ApiResponse, PaginationMeta } from '@/types/api-types';
import type { OrderPayment } from '../types/order-payments.types';
import type {
  ArchiveOrderPayload,
  CreateOrderPayload,
  KommoLeadContact,
  KommoLeadSearchItem,
  OrderCatalogProduct,
  OrderCatalogVariant,
  OrderContactsResponse,
  OrderDetailDto,
  OrderListParams,
  OrderStatusSearchResponse,
  OrderSummaryDto,
  UpdateOrderItemsPayload,
  UpdateOrderStatusPayload,
} from '../types/order-api.types';

const ORDERS_BASE = '/api/v1/orders';
const KOMMO_BASE = '/api/v1/integrations/kommo';
const CATALOG_BASE = '/api/v1/products';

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
  variantes?: AltosaVariantRaw[];
}

interface NativeWarehouseStockRaw {
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  quantity: number;
  reserved: number;
  unavailable: number;
}

interface NativeVariantRaw {
  id: string;
  sku: string | null;
  name?: string | null;
  color?: string | null;
  price?: string | number | null;
  stock?: number | string | null;
  imageUrl?: string | null;
  isActive?: boolean;
  deletedAt?: string | null;
  taxRate?: number | null;
  warehouseStocks?: NativeWarehouseStockRaw[];
}

interface NativeProductRaw {
  id: string;
  sku?: string | null;
  name: string;
  line?: string | null;
  category?: string | null;
  subcategory?: string | null;
  isActive?: boolean;
  deletedAt?: string | null;
  thumbnailUrl?: string | null;
  variants?: NativeVariantRaw[];
}

type CatalogProductRaw = AltosaProductRaw | NativeProductRaw;

function isNativeProduct(product: CatalogProductRaw): product is NativeProductRaw {
  return 'variants' in product;
}

function isNativeVariant(
  variant: AltosaVariantRaw | NativeVariantRaw
): variant is NativeVariantRaw {
  return 'price' in variant || 'stock' in variant;
}

function readNumber(value: unknown): number | null {
  const numeric =
    typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(numeric) ? numeric : null;
}

function readStockValue(value: unknown): number | null {
  const numeric = readNumber(value);
  if (numeric === null) {
    return null;
  }
  return Math.max(0, Math.trunc(numeric));
}

function parseVariantStock(variant: AltosaVariantRaw): number | null {
  if (variant.especificaciones && typeof variant.especificaciones === 'object') {
    const stock = readStockValue(variant.especificaciones.stock);
    if (stock !== null) {
      return stock;
    }
  }

  if (variant.especificacionesAdicionales) {
    try {
      const parsed = JSON.parse(variant.especificacionesAdicionales) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const stock = readStockValue((parsed as Record<string, unknown>).stock);
        if (stock !== null) {
          return stock;
        }
      }
    } catch {
      return null;
    }
  }

  return null;
}

function mapCatalogVariant(
  variant: AltosaVariantRaw | NativeVariantRaw
): OrderCatalogVariant | null {
  const sku = variant.sku?.trim();
  if (!sku) {
    return null;
  }

  if (isNativeVariant(variant)) {
    if (variant.isActive === false || variant.deletedAt) {
      return null;
    }

    const price = readNumber(variant.price);
    if (price === null) {
      return null;
    }

    const warehouseStocks = (variant.warehouseStocks ?? []).map((ws) => {
      const quantity = Math.max(0, Math.trunc(Number(ws.quantity) || 0));
      const reserved = Math.max(0, Math.trunc(Number(ws.reserved) || 0));
      const unavailable = Math.max(0, Math.trunc(Number(ws.unavailable) || 0));
      const available = Math.max(0, quantity - reserved - unavailable);
      return {
        warehouseId: ws.warehouseId,
        warehouseCode: ws.warehouseCode,
        warehouseName: ws.warehouseName,
        quantity,
        reserved,
        unavailable,
        available,
      };
    });

    const sumQuantity = warehouseStocks.reduce((sum, ws) => sum + ws.quantity, 0);
    const sumReserved = warehouseStocks.reduce((sum, ws) => sum + ws.reserved, 0);
    const sumUnavailable = warehouseStocks.reduce((sum, ws) => sum + ws.unavailable, 0);
    const totalPhysical = Math.max(readStockValue(variant.stock) ?? 0, sumQuantity);
    const totalStock = Math.max(0, totalPhysical - sumReserved - sumUnavailable);

    return {
      id: String(variant.id),
      sku,
      name: variant.name?.trim() || variant.color?.trim() || sku,
      price,
      taxRate: variant.taxRate ?? 15,
      stock: totalStock,
      imageUrl: variant.imageUrl ?? null,
      warehouseStocks,
    };
  }

  const isActive = variant.isActive && (variant.estado?.id ?? 1) === 1;
  if (!isActive) {
    return null;
  }

  const price = variant.precioUsd;
  if (price === null) {
    return null;
  }

  return {
    id: String(variant.id),
    sku,
    name: variant.nombre?.trim() || variant.color?.trim() || sku,
    price,
    taxRate: variant.porcentajeIva ?? 15,
    stock: parseVariantStock(variant) ?? 0,
    imageUrl: variant.imagenUrl ?? null,
  };
}

export function mapCatalogProduct(product: CatalogProductRaw): OrderCatalogProduct | null {
  if (isNativeProduct(product)) {
    if (product.isActive === false || product.deletedAt) {
      return null;
    }

    const variants = (product.variants ?? [])
      .map((variant) => mapCatalogVariant(variant))
      .filter((variant): variant is OrderCatalogVariant => variant !== null);

    if (variants.length === 0) {
      return null;
    }

    return {
      id: String(product.id),
      sku: product.sku ?? null,
      name: product.name,
      productLine: product.line ?? product.subcategory ?? product.category ?? null,
      variants,
    };
  }

  const isActive = product.isActive && (product.estado?.id ?? 1) === 1;
  if (!isActive) {
    return null;
  }

  const variants = (product.variantes ?? [])
    .map((variant) => mapCatalogVariant(variant))
    .filter((variant): variant is OrderCatalogVariant => variant !== null);

  if (variants.length === 0) {
    return null;
  }

  return {
    id: String(product.id),
    sku: null,
    name: product.nombre,
    productLine: product.subcategoria?.nombre ?? product.categoria?.nombre ?? null,
    variants,
  };
}

export async function listOrders(
  params: OrderListParams
): Promise<{ items: OrderSummaryDto[]; meta?: PaginationMeta }> {
  const { data } = await apiClient.get<ApiResponse<OrderSummaryDto[]>>(ORDERS_BASE, { params });
  return { items: data.data, meta: data.meta };
}

export async function getOrder(idOrNumber: string): Promise<OrderDetailDto> {
  const { data } = await apiClient.get<ApiResponse<OrderDetailDto>>(
    `${ORDERS_BASE}/${encodeURIComponent(idOrNumber)}`
  );
  return data.data;
}

export async function createOrder(payload: CreateOrderPayload): Promise<OrderDetailDto> {
  const { data } = await apiClient.post<ApiResponse<OrderDetailDto>>(ORDERS_BASE, payload);
  return data.data;
}

export async function updateOrderStatus(
  idOrNumber: string,
  payload: UpdateOrderStatusPayload
): Promise<OrderDetailDto> {
  const { data } = await apiClient.patch<ApiResponse<OrderDetailDto>>(
    `${ORDERS_BASE}/${encodeURIComponent(idOrNumber)}/status`,
    payload
  );
  return data.data;
}

export async function updateOrderPayments(
  idOrNumber: string,
  payments: OrderPayment[]
): Promise<OrderDetailDto> {
  const sanitized = payments.map(({ previewDataUrl: _ignored, ...rest }) => rest);
  const { data } = await apiClient.patch<ApiResponse<OrderDetailDto>>(
    `${ORDERS_BASE}/${encodeURIComponent(idOrNumber)}/payments`,
    { payments: sanitized }
  );
  return data.data;
}

export async function updateOrderItems(
  idOrNumber: string,
  payload: UpdateOrderItemsPayload
): Promise<OrderDetailDto> {
  const { data } = await apiClient.patch<ApiResponse<OrderDetailDto>>(
    `${ORDERS_BASE}/${encodeURIComponent(idOrNumber)}/items`,
    payload
  );
  return data.data;
}

export async function setOrderArchived(
  idOrNumber: string,
  archived: boolean
): Promise<OrderDetailDto> {
  const payload: ArchiveOrderPayload = { archived };
  const { data } = await apiClient.patch<ApiResponse<OrderDetailDto>>(
    `${ORDERS_BASE}/${encodeURIComponent(idOrNumber)}/archive`,
    payload
  );
  return data.data;
}

export async function searchLeads(
  query: string,
  limit = 20
): Promise<KommoLeadSearchItem[]> {
  const { data } = await apiClient.get<ApiResponse<OrderStatusSearchResponse>>(
    `${KOMMO_BASE}/leads/search`,
    { params: { query, limit } }
  );
  return data.data.items;
}

export async function getLeadContacts(leadId: number): Promise<KommoLeadContact[]> {
  const { data } = await apiClient.get<ApiResponse<OrderContactsResponse>>(
    `${KOMMO_BASE}/leads/${leadId}/contacts`
  );
  return data.data.items;
}

export async function searchCatalogProducts(params: {
  search?: string;
  page?: number;
  pageSize?: number;
}): Promise<{ items: OrderCatalogProduct[]; meta?: PaginationMeta }> {
  const { data } = await apiClient.get<ApiResponse<CatalogProductRaw[]>>(
    CATALOG_BASE,
    {
      params: {
        page: params.page ?? 1,
        limit: params.pageSize ?? 24,
        ...(params.search ? { search: params.search } : {}),
      },
    }
  );

  return {
    items: data.data
      .map(mapCatalogProduct)
      .filter((product): product is OrderCatalogProduct => product !== null),
    meta: data.meta,
  };
}
