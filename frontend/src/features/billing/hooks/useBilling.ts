'use client';

import { useQuery } from '@tanstack/react-query';
import { billingApi } from '../api/billing-api';
import type { InvoiceListParams } from '../types/billing-types';

export function useTenantInvoices(params: InvoiceListParams = {}, enabled = true) {
  return useQuery({
    queryKey: ['billing', 'invoices', params],
    queryFn: () => billingApi.listInvoices(params),
    enabled,
  });
}
