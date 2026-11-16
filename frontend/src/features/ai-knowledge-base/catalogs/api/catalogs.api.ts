import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api-types';
import type {
  CatalogCreatePayload,
  CatalogDto,
  CatalogUpdatePayload,
} from '../types/catalog.types';

const BASE = '/api/v1/integrations/altosa';

export async function listCatalogs(params?: {
  active?: 'all' | boolean;
}): Promise<ApiResponse<CatalogDto[]>> {
  const active = params?.active ?? 'all';
  const response = await apiClient.get<ApiResponse<CatalogDto[]>>(
    `${BASE}/catalogs`,
    {
      params: {
        active: active === 'all' ? 'all' : active ? 'true' : 'false',
      },
    }
  );
  return response.data;
}

export async function createCatalog(
  payload: CatalogCreatePayload
): Promise<ApiResponse<CatalogDto>> {
  const response = await apiClient.post<ApiResponse<CatalogDto>>(
    `${BASE}/catalogs`,
    payload
  );
  return response.data;
}

export async function updateCatalog(
  id: number,
  payload: CatalogUpdatePayload
): Promise<ApiResponse<CatalogDto>> {
  const response = await apiClient.patch<ApiResponse<CatalogDto>>(
    `${BASE}/catalogs/${id}`,
    payload
  );
  return response.data;
}
