import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api-types';
import type {
  BranchItem,
  CreateBranchPayload,
  CreateEmployeePayload,
  CreateLicensePayload,
  EmployeeItem,
  LicenseItem,
  UpdateEmployeePayload,
  UpdateLicensePayload,
} from '../types/organization-types';

export const organizationApi = {
  listBranches: async (params?: { search?: string; isActive?: boolean }) => {
    const response = await apiClient.get<ApiResponse<BranchItem[]>>('/api/v1/branches', {
      params,
    });
    return response.data;
  },

  createBranch: async (input: CreateBranchPayload) => {
    const response = await apiClient.post<ApiResponse<BranchItem>>('/api/v1/branches', input);
    return response.data;
  },

  deleteBranch: async (id: string) => {
    const response = await apiClient.delete<ApiResponse<{ id: string }>>(`/api/v1/branches/${id}`);
    return response.data;
  },

  listEmployees: async (params?: { branchId?: string; search?: string; isActive?: boolean }) => {
    const response = await apiClient.get<ApiResponse<EmployeeItem[]>>('/api/v1/employees', {
      params,
    });
    return response.data;
  },

  createEmployee: async (input: CreateEmployeePayload) => {
    const response = await apiClient.post<ApiResponse<EmployeeItem>>('/api/v1/employees', input);
    return response.data;
  },

  updateEmployee: async (id: string, input: UpdateEmployeePayload) => {
    const response = await apiClient.patch<ApiResponse<EmployeeItem>>(
      `/api/v1/employees/${id}`,
      input
    );
    return response.data;
  },

  deleteEmployee: async (id: string) => {
    const response = await apiClient.delete<ApiResponse<{ id: string }>>(
      `/api/v1/employees/${id}`
    );
    return response.data;
  },

  getCurrentLicense: async () => {
    const response = await apiClient.get<ApiResponse<LicenseItem | null>>('/api/v1/licenses/current');
    return response.data;
  },

  createLicense: async (input: CreateLicensePayload) => {
    const response = await apiClient.post<ApiResponse<LicenseItem>>('/api/v1/licenses', input);
    return response.data;
  },

  updateLicense: async (id: string, input: UpdateLicensePayload) => {
    const response = await apiClient.patch<ApiResponse<LicenseItem>>(
      `/api/v1/licenses/${id}`,
      input
    );
    return response.data;
  },
};
