import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api-types';
import type {
  AvailableModulesResponse,
  CompanyRolesResponse,
  CreateCustomRolePayload,
  CustomRoleItem,
  SetRolePermissionsPayload,
  UpdateCustomRolePayload,
} from '../types/roles-types';

export const rolesApi = {
  getModules: async () => {
    const response =
      await apiClient.get<ApiResponse<AvailableModulesResponse>>('/api/v1/roles/modules');
    return response.data;
  },

  listRoles: async () => {
    const response = await apiClient.get<ApiResponse<CompanyRolesResponse>>('/api/v1/roles');
    return response.data;
  },

  createRole: async (input: CreateCustomRolePayload) => {
    const response = await apiClient.post<ApiResponse<CustomRoleItem>>('/api/v1/roles', input);
    return response.data;
  },

  updateRole: async (key: string, input: UpdateCustomRolePayload) => {
    const response = await apiClient.patch<ApiResponse<CustomRoleItem>>(
      `/api/v1/roles/${encodeURIComponent(key)}`,
      input
    );
    return response.data;
  },

  setPermissions: async (key: string, input: SetRolePermissionsPayload) => {
    const response = await apiClient.put<ApiResponse<CustomRoleItem>>(
      `/api/v1/roles/${encodeURIComponent(key)}/permissions`,
      input
    );
    return response.data;
  },

  deleteRole: async (key: string) => {
    const response = await apiClient.delete<ApiResponse<{ companyId: string; key: string }>>(
      `/api/v1/roles/${encodeURIComponent(key)}`
    );
    return response.data;
  },

  assignToUser: async (userId: string, customRoleKey: string | null) => {
    const response = await apiClient.patch<
      ApiResponse<{ userId: string; companyId: string; customRoleKey: string | null }>
    >(`/api/v1/roles/assign/${encodeURIComponent(userId)}`, { customRoleKey });
    return response.data;
  },
};
