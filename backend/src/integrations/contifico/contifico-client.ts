import { env } from '../../config/env';
import { prisma } from '../../config/database';
import { logger } from '../../config/logger';

export interface ContificoSyncMeta {
  synced: boolean;
  status: 'SYNCED' | 'SKIPPED' | 'ERROR';
  externalId?: string | null;
  externalCode?: string | null;
  message?: string;
}

export interface ContificoWarehouse {
  id: string;
  codigo: string;
  nombre: string;
  venta?: boolean;
  compra?: boolean;
  produccion?: boolean;
}

export interface ContificoCategory {
  id: string;
  nombre: string;
}

export interface ContificoProduct {
  id: string;
  codigo?: string | null;
  nombre?: string | null;
  pvp1?: string | number | null;
  cantidad_stock?: string | number | null;
  estado?: string | null;
  descripcion?: string | null;
}

export interface ContificoProductStock {
  bodega_id: string;
  bodega_nombre: string;
  cantidad: string | number;
}

export interface ContificoMovementDetail {
  producto_id: string;
  cantidad: number;
  precio?: number;
}

export interface ContificoMovementPayload {
  tipo: 'ING' | 'EGR' | 'TRA' | 'AJU';
  bodega_id: string;
  bodega_destino_id?: string | null;
  fecha: string; // dd/mm/aaaa
  descripcion: string;
  generar_asiento?: boolean;
  pos?: string;
  detalles: ContificoMovementDetail[];
}

export interface ContificoMovementResponse {
  id?: string;
  codigo?: string;
  estado?: string;
  [key: string]: unknown;
}

const DEFAULT_TIMEOUT_MS = 20_000;
const WAREHOUSE_CACHE_TTL_MS = 60_000;
const PRODUCT_CACHE_TTL_MS = 5 * 60_000;
const CATEGORY_CACHE_TTL_MS = 5 * 60_000;
const POS_CACHE_TTL_MS = 10 * 60_000;

let warehousesCache: { data: ContificoWarehouse[]; expiresAt: number } | null = null;
let categoriesCache: { data: ContificoCategory[]; expiresAt: number } | null = null;
let posTokenCache: { token: string | null; expiresAt: number } | null = null;
const productByCodeCache = new Map<
  string,
  { data: ContificoProduct | null; expiresAt: number }
>();

export function isContificoConfigured(): boolean {
  return Boolean(env.CONTIFICO_API_KEY?.trim());
}

export function getContificoBaseUrl(): string {
  const raw = (env.CONTIFICO_API_URL || 'https://api.contifico.com/sistema/api').trim();
  return raw.replace(/\/+$/, '').replace(/\/(v1|v2)$/i, '');
}

export function formatContificoDate(value?: Date | string | null): string {
  let date: Date;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'string' && value.trim()) {
    const trimmed = value.trim();
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) {
      return trimmed;
    }
    const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T12:00:00` : trimmed;
    date = new Date(isoDate);
  } else {
    date = new Date();
  }

  if (Number.isNaN(date.getTime())) {
    date = new Date();
  }

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

function extractArray<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) {
    return payload as T[];
  }
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    if (Array.isArray(record.results)) {
      return record.results as T[];
    }
    if (Array.isArray(record.data)) {
      return record.data as T[];
    }
  }
  return [];
}

function parseErrorMessage(status: number, text: string): string {
  const trimmed = text.trim();
  if (!trimmed) {
    return `Contífico respondió HTTP ${status}`;
  }
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    const candidate =
      parsed.mensaje ?? parsed.message ?? parsed.detail ?? parsed.error ?? parsed.errors;
    if (typeof candidate === 'string' && candidate.trim()) {
      return `Contífico HTTP ${status}: ${candidate.trim()}`;
    }
    if (candidate !== undefined) {
      return `Contífico HTTP ${status}: ${JSON.stringify(candidate).slice(0, 280)}`;
    }
  } catch {
    // plain text body
  }
  return `Contífico HTTP ${status}: ${trimmed.slice(0, 280)}`;
}

export class ContificoApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ContificoApiError';
    this.status = status;
  }
}

export async function contificoRequest<T>(
  version: 'v1' | 'v2',
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    timeoutMs?: number;
  } = {}
): Promise<T> {
  const apiKey = env.CONTIFICO_API_KEY?.trim();
  if (!apiKey) {
    throw new ContificoApiError(400, 'CONTIFICO_API_KEY no está configurada en el backend.');
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${getContificoBaseUrl()}/${version}${normalizedPath}`;
  const method = options.method ?? 'GET';
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  );

  try {
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: apiKey,
        Accept: 'application/json',
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const text = await response.text();
    if (!response.ok) {
      throw new ContificoApiError(response.status, parseErrorMessage(response.status, text));
    }

    if (!text.trim()) {
      return {} as T;
    }

    try {
      return JSON.parse(text) as T;
    } catch {
      return {} as T;
    }
  } catch (error) {
    if (error instanceof ContificoApiError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    throw new ContificoApiError(502, `Error conectando con Contífico: ${message}`);
  } finally {
    clearTimeout(timeout);
  }
}

export function invalidateContificoWarehousesCache(): void {
  warehousesCache = null;
}

export async function listContificoWarehouses(
  forceRefresh = false
): Promise<ContificoWarehouse[]> {
  if (!forceRefresh && warehousesCache && warehousesCache.expiresAt > Date.now()) {
    return warehousesCache.data;
  }

  const payload = await contificoRequest<unknown>('v1', '/bodega/');
  const list = extractArray<ContificoWarehouse>(payload).filter(
    (item) => item && item.id !== undefined && item.id !== null && String(item.id).trim() !== ''
  );

  warehousesCache = {
    data: list.map((item) => ({
      ...item,
      id: String(item.id).trim(),
      codigo: String(item.codigo ?? '').trim(),
      nombre: String(item.nombre ?? '').trim(),
    })),
    expiresAt: Date.now() + WAREHOUSE_CACHE_TTL_MS,
  };
  return warehousesCache.data;
}

export async function resolveContificoWarehouseId(warehouse: {
  id: string;
  code: string;
}): Promise<string | null> {
  if (!isContificoConfigured()) {
    return null;
  }
  try {
    const list = await listContificoWarehouses(false);
    const byId = list.find((item) => item.id === warehouse.id);
    if (byId) {
      return byId.id;
    }
    const normalizedCode = warehouse.code.trim().toUpperCase();
    const byCode = list.find(
      (item) => item.codigo.trim().toUpperCase() === normalizedCode
    );
    return byCode?.id ?? null;
  } catch (error) {
    logger.warn(
      { err: error, warehouse },
      'No se pudo resolver bodega_id en Contífico'
    );
    return null;
  }
}

export async function createContificoWarehouse(input: {
  codigo: string;
  nombre: string;
  venta?: boolean;
  compra?: boolean;
  produccion?: boolean;
}): Promise<ContificoWarehouse> {
  const created = await contificoRequest<ContificoWarehouse>('v2', '/bodega/', {
    method: 'POST',
    body: {
      codigo: input.codigo,
      nombre: input.nombre,
      venta: input.venta ?? true,
      compra: input.compra ?? true,
      produccion: input.produccion ?? false,
    },
  });
  invalidateContificoWarehousesCache();
  return created;
}

export async function updateContificoWarehouse(
  id: string,
  input: {
    codigo?: string;
    nombre?: string;
    venta?: boolean;
    compra?: boolean;
    produccion?: boolean;
  }
): Promise<ContificoWarehouse> {
  const updated = await contificoRequest<ContificoWarehouse>(
    'v2',
    `/bodega/${encodeURIComponent(id)}/`,
    {
      method: 'PATCH',
      body: input,
    }
  );
  invalidateContificoWarehousesCache();
  return updated;
}

export async function deleteContificoWarehouse(id: string): Promise<void> {
  await contificoRequest<unknown>('v2', `/bodega/${encodeURIComponent(id)}/`, {
    method: 'DELETE',
  });
  invalidateContificoWarehousesCache();
}

export async function findContificoProductByCode(
  sku: string
): Promise<ContificoProduct | null> {
  const cleanSku = sku.trim();
  if (!cleanSku || !isContificoConfigured()) {
    return null;
  }
  const cacheKey = cleanSku.toUpperCase();
  const cached = productByCodeCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const payload = await contificoRequest<unknown>(
    'v1',
    `/producto/?codigo=${encodeURIComponent(cleanSku)}`
  );
  const items = extractArray<ContificoProduct>(payload);
  const exact =
    items.find((item) => String(item.codigo ?? '').trim().toUpperCase() === cacheKey) ??
    items[0] ??
    null;

  productByCodeCache.set(cacheKey, {
    data: exact,
    expiresAt: Date.now() + PRODUCT_CACHE_TTL_MS,
  });
  return exact;
}

export async function getContificoProductStock(
  contificoProductId: string
): Promise<ContificoProductStock[]> {
  const payload = await contificoRequest<unknown>(
    'v1',
    `/producto/${encodeURIComponent(contificoProductId)}/stock/`
  );
  return extractArray<ContificoProductStock>(payload);
}

export async function listContificoCategories(
  forceRefresh = false
): Promise<ContificoCategory[]> {
  if (!forceRefresh && categoriesCache && categoriesCache.expiresAt > Date.now()) {
    return categoriesCache.data;
  }
  const payload = await contificoRequest<unknown>('v1', '/categoria/');
  const list = extractArray<ContificoCategory>(payload)
    .filter((item) => item && item.id !== undefined && item.id !== null)
    .map((item) => ({
      id: String(item.id).trim(),
      nombre: String(item.nombre ?? '').trim(),
    }));
  categoriesCache = {
    data: list,
    expiresAt: Date.now() + CATEGORY_CACHE_TTL_MS,
  };
  return list;
}

export async function resolveContificoCategoryId(
  categoryName?: string | null
): Promise<string | null> {
  if (!isContificoConfigured()) {
    return null;
  }
  try {
    const categories = await listContificoCategories(false);
    if (categories.length === 0) {
      return null;
    }
    const clean = (categoryName ?? '').trim().toLowerCase();
    if (clean) {
      const exact = categories.find((c) => c.nombre.toLowerCase() === clean);
      if (exact) return exact.id;
      const partial = categories.find((c) => c.nombre.toLowerCase().includes(clean));
      if (partial) return partial.id;
    }
    return categories[0]?.id ?? null;
  } catch (error) {
    logger.warn({ err: error, categoryName }, 'No se pudo resolver categoria_id en Contífico');
    return null;
  }
}

export async function createContificoProduct(input: {
  codigo: string;
  nombre: string;
  categoria_id?: string | null;
  porcentaje_iva?: number;
  pvp1?: number;
  minimo?: number;
  tipo?: 'PRO' | 'SER';
  descripcion?: string | null;
  estado?: 'A' | 'I';
}): Promise<ContificoProduct> {
  const categoriaId =
    input.categoria_id !== undefined
      ? input.categoria_id
      : await resolveContificoCategoryId(null);

  const body: Record<string, unknown> = {
    codigo: input.codigo.trim(),
    nombre: input.nombre.trim(),
    tipo: input.tipo ?? 'PRO',
    porcentaje_iva: Math.trunc(Number(input.porcentaje_iva ?? 15)),
    pvp1: Number(input.pvp1 ?? 0) || 0,
    minimo: Number(input.minimo ?? 0) || 0,
    estado: input.estado ?? 'A',
    ...(categoriaId ? { categoria_id: categoriaId } : {}),
    ...(input.descripcion ? { descripcion: input.descripcion } : {}),
  };

  let created: ContificoProduct;
  try {
    created = await contificoRequest<ContificoProduct>('v1', '/producto/', {
      method: 'POST',
      body,
    });
  } catch (error) {
    if (error instanceof ContificoApiError && (error.status === 404 || error.status === 405)) {
      created = await contificoRequest<ContificoProduct>('v2', '/producto/', {
        method: 'POST',
        body,
      });
    } else {
      throw error;
    }
  }

  productByCodeCache.delete(input.codigo.trim().toUpperCase());
  return created;
}

export async function updateContificoProduct(
  contificoProductId: string,
  patch: Record<string, unknown>
): Promise<ContificoProduct> {
  let updated: ContificoProduct;
  try {
    updated = await contificoRequest<ContificoProduct>(
      'v1',
      `/producto/${encodeURIComponent(contificoProductId)}/`,
      {
        method: 'PATCH',
        body: patch,
      }
    );
  } catch (error) {
    if (error instanceof ContificoApiError && (error.status === 404 || error.status === 405)) {
      updated = await contificoRequest<ContificoProduct>(
        'v2',
        `/producto/${encodeURIComponent(contificoProductId)}/`,
        {
          method: 'PATCH',
          body: patch,
        }
      );
    } else {
      throw error;
    }
  }
  productByCodeCache.clear();
  return updated;
}

export async function resolveContificoPosToken(): Promise<string | null> {
  if (env.CONTIFICO_POS_TOKEN?.trim()) {
    return env.CONTIFICO_POS_TOKEN.trim();
  }
  if (!isContificoConfigured()) {
    return null;
  }
  if (posTokenCache && posTokenCache.expiresAt > Date.now()) {
    return posTokenCache.token;
  }
  try {
    const payload = await contificoRequest<{
      results?: Array<{ pos?: string | null }>;
    }>('v2', '/movimiento-inventario/?result_size=1&result_page=1');
    const token = payload.results?.[0]?.pos?.trim() || null;
    posTokenCache = {
      token,
      expiresAt: Date.now() + POS_CACHE_TTL_MS,
    };
    return token;
  } catch (error) {
    logger.warn({ err: error }, 'No se pudo resolver POS token de Contífico');
    return null;
  }
}

export async function createContificoInventoryMovement(
  payload: ContificoMovementPayload
): Promise<ContificoMovementResponse> {
  try {
    return await contificoRequest<ContificoMovementResponse>(
      'v1',
      '/movimiento-inventario/',
      {
        method: 'POST',
        body: payload,
      }
    );
  } catch (error) {
    if (error instanceof ContificoApiError && (error.status === 404 || error.status === 405)) {
      return contificoRequest<ContificoMovementResponse>(
        'v2',
        '/movimiento-inventario/',
        {
          method: 'POST',
          body: payload,
        }
      );
    }
    throw error;
  }
}

export async function updateContificoInventoryMovement(
  movementId: string,
  payload: Partial<ContificoMovementPayload>
): Promise<ContificoMovementResponse> {
  return contificoRequest<ContificoMovementResponse>(
    'v2',
    `/movimiento-inventario/${encodeURIComponent(movementId)}/`,
    {
      method: 'PATCH',
      body: payload,
    }
  );
}

export async function deleteContificoInventoryMovement(
  movementId: string
): Promise<void> {
  await contificoRequest<unknown>(
    'v2',
    `/movimiento-inventario/${encodeURIComponent(movementId)}/`,
    { method: 'DELETE' }
  );
}

function readStoredContificoProductId(customFields: unknown): string | null {
  if (!customFields || typeof customFields !== 'object' || Array.isArray(customFields)) {
    return null;
  }
  const cf = customFields as Record<string, unknown>;
  const direct = cf.contificoProductId ?? cf.contificoId;
  if (typeof direct === 'string' && direct.trim()) {
    return direct.trim();
  }
  const altosa = cf.altosa;
  if (altosa && typeof altosa === 'object' && !Array.isArray(altosa)) {
    const nested = (altosa as Record<string, unknown>).contificoId;
    if (typeof nested === 'string' && nested.trim()) {
      return nested.trim();
    }
  }
  return null;
}

export async function resolveVariantContificoProduct(variant: {
  id: string;
  sku: string;
  customFields?: unknown;
}): Promise<{ contificoProductId: string | null; product: ContificoProduct | null }> {
  const storedId = readStoredContificoProductId(variant.customFields);
  if (storedId) {
    return { contificoProductId: storedId, product: null };
  }

  const found = await findContificoProductByCode(variant.sku);
  if (!found?.id) {
    return { contificoProductId: null, product: null };
  }

  const contificoProductId = String(found.id).trim();
  // Best-effort persist ID on variant customFields so future syncs avoid extra lookups
  try {
    const baseFields =
      variant.customFields &&
      typeof variant.customFields === 'object' &&
      !Array.isArray(variant.customFields)
        ? (variant.customFields as Record<string, unknown>)
        : {};
    await prisma.productVariant.update({
      where: { id: variant.id },
      data: {
        customFields: {
          ...baseFields,
          contificoProductId,
        },
      },
    });
  } catch (error) {
    logger.warn(
      { err: error, variantId: variant.id },
      'No se pudo cachear contificoProductId en la variante'
    );
  }

  return { contificoProductId, product: found };
}

export async function ensureVariantContificoProduct(variant: {
  id: string;
  sku: string;
  name: string;
  price?: number | null;
  taxRate?: number | null;
  description?: string | null;
  categoryName?: string | null;
  isActive?: boolean;
  customFields?: unknown;
}): Promise<{ contificoProductId: string | null; created: boolean }> {
  const existing = await resolveVariantContificoProduct({
    id: variant.id,
    sku: variant.sku,
    customFields: variant.customFields,
  });
  if (existing.contificoProductId) {
    return { contificoProductId: existing.contificoProductId, created: false };
  }

  const categoriaId = await resolveContificoCategoryId(variant.categoryName);
  const createdProduct = await createContificoProduct({
    codigo: variant.sku,
    nombre: variant.name,
    pvp1: Number(variant.price ?? 0) || 0,
    porcentaje_iva: Math.trunc(Number(variant.taxRate ?? 15)),
    minimo: 0,
    tipo: 'PRO',
    descripcion: variant.description ?? '',
    estado: variant.isActive === false ? 'I' : 'A',
    categoria_id: categoriaId,
  });

  const contificoProductId = createdProduct?.id ? String(createdProduct.id).trim() : null;
  if (contificoProductId) {
    try {
      const baseFields =
        variant.customFields &&
        typeof variant.customFields === 'object' &&
        !Array.isArray(variant.customFields)
          ? (variant.customFields as Record<string, unknown>)
          : {};
      await prisma.productVariant.update({
        where: { id: variant.id },
        data: {
          customFields: {
            ...baseFields,
            contificoProductId,
          },
        },
      });
    } catch (error) {
      logger.warn(
        { err: error, variantId: variant.id },
        'No se pudo guardar contificoProductId tras crear producto en Contífico'
      );
    }
  }

  return { contificoProductId, created: Boolean(contificoProductId) };
}
