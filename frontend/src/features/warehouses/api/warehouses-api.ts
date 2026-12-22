import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api-types';
import type {
  CreateWarehouseInput,
  UpdateWarehouseInput,
  Warehouse,
  WarehouseListParams,
  WarehouseListPayload,
  WarehouseOptions,
  WarehouseStatus,
} from '../types/warehouse-types';

export const warehousesApi = {
  list: async (params?: WarehouseListParams) => {
    const response = await apiClient.get<ApiResponse<WarehouseListPayload>>(
      '/api/v1/warehouses',
      { params }
    );
    return response.data;
  },

  options: async () => {
    const response = await apiClient.get<ApiResponse<WarehouseOptions>>(
      '/api/v1/warehouses/options'
    );
    return response.data;
  },

  create: async (input: CreateWarehouseInput) => {
    const response = await apiClient.post<ApiResponse<Warehouse>>('/api/v1/warehouses', input);
    return response.data;
  },

  update: async (id: string, input: UpdateWarehouseInput) => {
    const response = await apiClient.patch<ApiResponse<Warehouse>>(
      `/api/v1/warehouses/${id}`,
      input
    );
    return response.data;
  },

  updateStatus: async (id: string, status: WarehouseStatus) => {
    const response = await apiClient.patch<ApiResponse<Warehouse>>(
      `/api/v1/warehouses/${id}/status`,
      { status }
    );
    return response.data;
  },

  remove: async (id: string) => {
    const response = await apiClient.delete<ApiResponse<{ id: string }>>(
      `/api/v1/warehouses/${id}`
    );
    return response.data;
  },

  syncFromContifico: async () => {
    const response = await apiClient.post<
      ApiResponse<{ fetched: number; created: number; updated: number; items: Warehouse[] }>
    >('/api/v1/warehouses/sync-contifico');
    return response.data;
  },
};
