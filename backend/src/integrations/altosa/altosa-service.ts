import {
  altosaGet,
  altosaGetTextResponse,
  altosaRequest,
  altosaUpload,
  type AltosaUploadFile,
} from './altosa-client';
import type {
  AltosaKommoContactResult,
  AltosaKommoLead,
  AltosaKommoLeadNotification,
  AltosaKommoLeadSearchResult,
  AltosaKommoLeadStatusInput,
  AltosaOrderValidationItemInput,
  AltosaOrderValidationResult,
} from './altosa-order-types';
import type {
  AltosaActiveQuery,
  AltosaAllActiveQuery,
  AltosaCatalogCreateBody,
  AltosaCatalogUpdateBody,
  AltosaCategoryCreateBody,
  AltosaCategoryUpdateBody,
  AltosaCreateProductBody,
  AltosaDocumentsQuery,
  AltosaMetaCatalogItemQuery,
  AltosaMetaCatalogSearchQuery,
  AltosaMetaFeedQuery,
  AltosaProductsQuery,
  AltosaSubcategoryCreateBody,
  AltosaSubcategoryUpdateBody,
  AltosaUpdateProductBody,
  AltosaUpdateVariantBody,
  AltosaVariantBody,
  AltosaWarrantiesQuery,
  AltosaWarrantyCreateBody,
  AltosaWarrantyUpdateBody,
} from './altosa-schema';

export async function listProducts(query: AltosaProductsQuery) {
  return altosaGet<unknown[]>('/api/v1/products', {
    page: query.page,
    pageSize: query.pageSize,
    search: query.search,
    categoryId: query.categoryId,
    subcategoryId: query.subcategoryId,
    active: query.active,
    withVariants: query.withVariants,
    includeInactiveVariants: query.includeInactiveVariants ? 'true' : 'false',
  });
}

export async function getProductById(id: number) {
  return altosaGet<unknown>(`/api/v1/products/${id}`);
}

export async function getProductByVariantSku(sku: string) {
  return altosaGet<unknown>(`/api/v1/products/sku/${encodeURIComponent(sku)}`);
}

export async function validateOrderItems(items: AltosaOrderValidationItemInput[]) {
  return altosaRequest<AltosaOrderValidationResult>('POST', '/api/v1/products/validate-order', {
    body: { items },
    timeoutMs: 20_000,
  });
}

export async function getKommoLead(id: string) {
  return altosaGet<AltosaKommoLead>(`/api/v1/kommo/leads/${encodeURIComponent(id)}`);
}

export async function searchKommoLeads(query: string, limit?: number) {
  return altosaGet<AltosaKommoLeadSearchResult>('/api/v1/kommo/leads/search', {
    query,
    ...(limit !== undefined ? { limit } : {}),
  });
}

export async function getKommoLeadContacts(id: string) {
  return altosaGet<AltosaKommoContactResult>(
    `/api/v1/kommo/leads/${encodeURIComponent(id)}/contacts`
  );
}

export async function notifyKommoLeadStatus(
  id: string,
  input: AltosaKommoLeadStatusInput
) {
  return altosaRequest<AltosaKommoLeadNotification>(
    'POST',
    `/api/v1/kommo/leads/${encodeURIComponent(id)}/status`,
    {
      body: input,
      timeoutMs: 15_000,
    }
  );
}

export async function listCategories(scope: 'visible' | 'admin' = 'visible') {
  return altosaGet<unknown>(
    scope === 'admin' ? '/api/v1/categories?scope=admin' : '/api/v1/categories'
  );
}

export async function createCategory(input: AltosaCategoryCreateBody) {
  return altosaRequest<unknown>('POST', '/api/v1/categories', {
    body: input,
  });
}

export async function updateCategory(
  id: number,
  input: AltosaCategoryUpdateBody
) {
  return altosaRequest<unknown>('PATCH', `/api/v1/categories/${id}`, {
    body: input,
  });
}

export async function deleteCategory(id: number) {
  return altosaRequest<unknown>('DELETE', `/api/v1/categories/${id}`);
}

export async function createSubcategory(input: AltosaSubcategoryCreateBody) {
  return altosaRequest<unknown>('POST', '/api/v1/subcategories', {
    body: input,
  });
}

export async function updateSubcategory(
  id: number,
  input: AltosaSubcategoryUpdateBody
) {
  return altosaRequest<unknown>('PATCH', `/api/v1/subcategories/${id}`, {
    body: input,
  });
}

export async function deleteSubcategory(id: number) {
  return altosaRequest<unknown>('DELETE', `/api/v1/subcategories/${id}`);
}

export async function listCatalogs(query: AltosaAllActiveQuery) {
  return altosaGet<unknown>('/api/v1/catalogs', { active: query.active });
}

export async function createCatalog(input: AltosaCatalogCreateBody) {
  return altosaRequest<unknown>('POST', '/api/v1/catalogs', { body: input });
}

export async function updateCatalog(
  id: number,
  input: AltosaCatalogUpdateBody
) {
  return altosaRequest<unknown>('PATCH', `/api/v1/catalogs/${id}`, {
    body: input,
  });
}

export async function listLocations(query: AltosaActiveQuery) {
  return altosaGet<unknown>('/api/v1/locations', { active: query.active });
}

export async function listWarranties(query: AltosaWarrantiesQuery) {
  return altosaGet<unknown>('/api/v1/warranties', {
    active: query.active === undefined ? 'all' : query.active ? 'true' : 'false',
  });
}

export async function createWarranty(input: AltosaWarrantyCreateBody) {
  return altosaRequest<unknown>('POST', '/api/v1/warranties', {
    body: input,
  });
}

export async function updateWarranty(
  id: number,
  input: AltosaWarrantyUpdateBody
) {
  return altosaRequest<unknown>('PATCH', `/api/v1/warranties/${id}`, {
    body: input,
  });
}

export async function deleteWarranty(id: number) {
  return altosaRequest<unknown>('DELETE', `/api/v1/warranties/${id}`);
}

export async function listDocuments(query: AltosaDocumentsQuery) {
  return altosaGet<unknown[]>('/api/v1/documents', {
    page: query.page,
    pageSize: query.pageSize,
    search: query.search,
    source: query.source,
    active: true,
    includeContent: query.includeContent,
  });
}

// ---------------------------------------------------------------------------
// Escritura (CRUD a través del API de Altosa)
// ---------------------------------------------------------------------------

export async function createProduct(input: AltosaCreateProductBody) {
  return altosaRequest<unknown>('POST', '/api/v1/products', { body: input });
}

export async function updateProduct(id: number, input: AltosaUpdateProductBody) {
  return altosaRequest<unknown>('PATCH', `/api/v1/products/${id}`, { body: input });
}

export async function deleteProduct(id: number, permanent = false) {
  return altosaRequest<unknown>('DELETE', `/api/v1/products/${id}`, {
    query: permanent ? { permanent: 'true' } : undefined,
  });
}

export async function createVariant(productId: number, input: AltosaVariantBody) {
  return altosaRequest<unknown>('POST', `/api/v1/products/${productId}/variants`, {
    body: input,
  });
}

export async function updateVariant(variantId: number, input: AltosaUpdateVariantBody) {
  return altosaRequest<unknown>('PATCH', `/api/v1/variants/${variantId}`, { body: input });
}

export async function deleteVariant(variantId: number, permanent = false) {
  return altosaRequest<unknown>('DELETE', `/api/v1/variants/${variantId}`, {
    query: permanent ? { permanent: 'true' } : undefined,
  });
}

export async function uploadVariantImage(file: AltosaUploadFile) {
  return altosaUpload<unknown>('/api/v1/uploads/variants', file);
}


export async function searchKommoTemplates(search?: string, limit?: number) {
  return altosaRequest<unknown>('GET', '/api/v1/kommo/templates', {
    query: {
      ...(search ? { search } : {}),
      ...(limit ? { limit } : {}),
    },
  });
}

export async function syncKommoTemplates() {
  return altosaRequest<unknown>('POST', '/api/v1/kommo/sync-templates', {
    timeoutMs: 120_000,
  });
}

export async function searchMetaCatalog(query: AltosaMetaCatalogSearchQuery) {
  return altosaGet<unknown>(
    '/api/v1/meta/catalog/search',
    {
      q: query.q,
      limit: query.limit,
    },
    { timeoutMs: 30_000 }
  );
}

export async function getMetaCatalogItem(query: AltosaMetaCatalogItemQuery) {
  return altosaGet<unknown>(
    '/api/v1/meta/catalog/item',
    {
      retailerId: query.retailerId,
    },
    { timeoutMs: 30_000 }
  );
}

export interface MetaFeedResponse {
  csv: string;
  rows: number | null;
  skipped: number | null;
  generatedAt: string | null;
}

function parseIntegerHeader(headers: Headers, name: string): number | null {
  const raw = headers.get(name);
  if (raw === null || raw.trim() === '') {
    return null;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function getMetaFeedResponse(
  query: AltosaMetaFeedQuery
): Promise<MetaFeedResponse> {
  const { text, headers } = await altosaGetTextResponse(
    '/feeds/meta-catalog.csv',
    { scope: query.scope },
    { timeoutMs: 60_000 }
  );
  return {
    csv: text,
    rows: parseIntegerHeader(headers, 'x-feed-rows'),
    skipped: parseIntegerHeader(headers, 'x-feed-skipped'),
    generatedAt: headers.get('x-feed-generated-at'),
  };
}

export async function getMetaFeed(query: AltosaMetaFeedQuery): Promise<string> {
  const response = await getMetaFeedResponse(query);
  return response.csv;
}
