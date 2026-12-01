import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api-types';
import type {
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
};
