'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/utils';
import { billingApi } from '../api/billing-api';
import type { InvoiceListParams } from '../types/billing-types';

export function useTenantInvoices(params: InvoiceListParams = {}, enabled = true) {
  return useQuery({
    queryKey: ['billing', 'invoices', params],
    queryFn: () => billingApi.listInvoices(params),
    enabled,
  });
}

export function useTenantSubscription(enabled = true) {
  return useQuery({
    queryKey: ['billing', 'subscription'],
    queryFn: () => billingApi.getSubscription(),
    enabled,
  });
}

export function useUpdateTenantSubscription() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { cancelAtPeriodEnd: boolean }) =>
      billingApi.updateSubscription(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['billing', 'subscription'] });
      toast.success('Suscripción actualizada');
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo actualizar la suscripción'));
    },
  });
}
