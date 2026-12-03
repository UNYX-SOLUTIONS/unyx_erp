import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api-types';
import type { AuthResponse } from '@/features/auth/types/auth-types';
import type {
  CompanySubscription,
  CreateInvoicePayload,
  InvoiceListParams,
  SubscriptionInvoice,
  SubscriptionStatus,
  UpdateInvoicePayload,
} from '@/features/billing/types/billing-types';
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

  listCompanyInvoices: async (companyId: string, params: InvoiceListParams = {}) => {
    const response = await apiClient.get<ApiResponse<SubscriptionInvoice[]>>(
      `/api/v1/platform/companies/${companyId}/invoices`,
      { params }
    );
    return response.data;
  },

  createCompanyInvoice: async (companyId: string, input: CreateInvoicePayload) => {
    const response = await apiClient.post<ApiResponse<SubscriptionInvoice>>(
      `/api/v1/platform/companies/${companyId}/invoices`,
      input
    );
    return response.data;
  },

  updateInvoice: async (invoiceId: string, input: UpdateInvoicePayload) => {
    const response = await apiClient.patch<ApiResponse<SubscriptionInvoice>>(
      `/api/v1/platform/invoices/${invoiceId}`,
      input
    );
    return response.data;
  },

  getCompanySubscription: async (companyId: string) => {
    const response = await apiClient.get<ApiResponse<CompanySubscription | null>>(
      `/api/v1/platform/companies/${companyId}/subscription`
    );
    return response.data;
  },

  updateCompanySubscription: async (
    companyId: string,
    input: {
      status?: SubscriptionStatus;
      currentPeriodStart?: string;
      currentPeriodEnd?: string;
      cancelAtPeriodEnd?: boolean;
      provider?: string;
      externalCustomerId?: string | null;
      externalSubscriptionId?: string | null;
    }
  ) => {
    const response = await apiClient.patch<ApiResponse<CompanySubscription>>(
      `/api/v1/platform/companies/${companyId}/subscription`,
      input
    );
    return response.data;
  },

  runBilling: async () => {
    const response = await apiClient.post<
      ApiResponse<{
        recurring: {
          processed: number;
          invoicesCreated: number;
          subscriptionsCanceled: number;
          errors: Array<{ companyId: string; message: string }>;
        };
        dunning: {
          processed: number;
          remindersSent: number;
          companiesSuspended: number;
          errors: Array<{ invoiceId: string; message: string }>;
        };
      }>
    >('/api/v1/platform/billing/run');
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
