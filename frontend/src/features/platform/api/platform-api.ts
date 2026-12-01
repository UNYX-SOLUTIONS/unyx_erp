import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api-types';
import type { AuthResponse } from '@/features/auth/types/auth-types';
import type {
  CreatePlanPayload,
  PlatformAuditLog,
  PlatformAuditParams,
  PlatformCompaniesParams,
  PlatformCompanyDetail,
  PlatformCompanyListItem,
  PlatformPlanSummary,
  UpdateCompanyPayload,
  UpdatePlanPayload,
} from '../types/platform-types';

export const platformApi = {
  listCompanies: async (params: PlatformCompaniesParams = {}) => {
    const response = await apiClient.get<ApiResponse<PlatformCompanyListItem[]>>(
      '/api/v1/platform/companies',
      { params }
    );
    return response.data;
  },

  getCompany: async (companyId: string) => {
    const response = await apiClient.get<ApiResponse<PlatformCompanyDetail>>(
      `/api/v1/platform/companies/${companyId}`
    );
    return response.data;
  },

  updateCompany: async (companyId: string, input: UpdateCompanyPayload) => {
    const response = await apiClient.patch<ApiResponse<PlatformCompanyListItem>>(
      `/api/v1/platform/companies/${companyId}`,
      input
    );
    return response.data;
  },

  listPlans: async (includeInactive = false) => {
    const response = await apiClient.get<ApiResponse<PlatformPlanSummary[]>>(
      '/api/v1/platform/plans',
      { params: { includeInactive } }
    );
    return response.data;
  },

  createPlan: async (input: CreatePlanPayload) => {
    const response = await apiClient.post<ApiResponse<PlatformPlanSummary>>(
      '/api/v1/platform/plans',
      input
    );
    return response.data;
  },

  updatePlan: async (planId: string, input: UpdatePlanPayload) => {
    const response = await apiClient.patch<ApiResponse<PlatformPlanSummary>>(
      `/api/v1/platform/plans/${planId}`,
      input
    );
    return response.data;
  },

  listAuditLogs: async (params: PlatformAuditParams = {}) => {
    const response = await apiClient.get<ApiResponse<PlatformAuditLog[]>>(
      '/api/v1/platform/audit',
      { params }
    );
    return response.data;
  },

  impersonate: async (companyId: string, userId?: string) => {
    const response = await apiClient.post<ApiResponse<AuthResponse>>(
      `/api/v1/platform/companies/${companyId}/impersonate`,
      { userId }
    );
    return response.data;
  },

  endImpersonation: async () => {
    const response = await apiClient.post<ApiResponse<{ ended: true }>>(
      '/api/v1/platform/impersonation/end'
    );
    return response.data;
  },
};
