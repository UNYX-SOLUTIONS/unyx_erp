import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api-types';
import type {
  CompanySubscription,
  InvoiceListParams,
  SubscriptionInvoice,
} from '../types/billing-types';

export const billingApi = {
  listInvoices: async (params: InvoiceListParams = {}) => {
    const response = await apiClient.get<ApiResponse<SubscriptionInvoice[]>>(
      '/api/v1/billing/invoices',
      { params }
    );
    return response.data;
  },

  getSubscription: async () => {
    const response = await apiClient.get<ApiResponse<CompanySubscription | null>>(
      '/api/v1/billing/subscription'
    );
    return response.data;
  },

  updateSubscription: async (input: { cancelAtPeriodEnd: boolean }) => {
    const response = await apiClient.patch<ApiResponse<CompanySubscription>>(
      '/api/v1/billing/subscription',
      input
    );
    return response.data;
  },
};
