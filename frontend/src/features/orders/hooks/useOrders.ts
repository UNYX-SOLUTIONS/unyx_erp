// frontend/src/features/orders/hooks/useOrders.ts

'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDebounce } from '@/hooks/useDebounce';
import * as ordersApi from '../api/orders-api';
import type { OrderListParams } from '../types/order-api.types';

export const ORDER_QUERY_KEYS = {
  all: ['orders'] as const,
  list: (params: OrderListParams) => ['orders', 'list', params] as const,
  detail: (idOrNumber: string) => ['orders', 'detail', idOrNumber] as const,
  leads: (query: string) => ['kommo', 'leads', query] as const,
  leadContacts: (leadId: number) => ['kommo', 'leads', leadId, 'contacts'] as const,
  catalog: (search: string) => ['order-catalog', search] as const,
};

export function useOrders(params: OrderListParams) {
  return useQuery({
    queryKey: ORDER_QUERY_KEYS.list(params),
    queryFn: () => ordersApi.listOrders(params),
    placeholderData: keepPreviousData,
  });
}

export function useOrder(idOrNumber?: string) {
  return useQuery({
    queryKey: ORDER_QUERY_KEYS.detail(idOrNumber ?? ''),
    queryFn: () => ordersApi.getOrder(idOrNumber as string),
    enabled: Boolean(idOrNumber),
  });
}

export function useLeadSearch(query: string) {
  const debounced = useDebounce(query.trim(), 350);

  return useQuery({
    queryKey: ORDER_QUERY_KEYS.leads(debounced),
    queryFn: () => ordersApi.searchLeads(debounced),
    enabled: debounced.length >= 2,
  });
}

export function useLeadContacts(leadId?: number) {
  return useQuery({
    queryKey: ORDER_QUERY_KEYS.leadContacts(leadId ?? 0),
    queryFn: () => ordersApi.getLeadContacts(leadId as number),
    enabled: Boolean(leadId && leadId > 0),
  });
}

export function useOrderCatalog(search: string) {
  const debounced = useDebounce(search.trim(), 350);

  return useQuery({
    queryKey: ORDER_QUERY_KEYS.catalog(debounced),
    queryFn: () => ordersApi.searchCatalogProducts({ search: debounced || undefined, pageSize: 24 }),
    placeholderData: keepPreviousData,
  });
}

export function useCreateOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: Parameters<typeof ordersApi.createOrder>[0]) =>
      ordersApi.createOrder(payload),
    onSuccess: (order) => {
      queryClient.setQueryData(ORDER_QUERY_KEYS.detail(order.number), order);
      void queryClient.invalidateQueries({ queryKey: ORDER_QUERY_KEYS.all });
    },
  });
}

export function useArchiveOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      idOrNumber,
      archived,
    }: {
      idOrNumber: string;
      archived: boolean;
    }) => ordersApi.setOrderArchived(idOrNumber, archived),
    onSuccess: (order) => {
      queryClient.setQueryData(ORDER_QUERY_KEYS.detail(order.number), order);
      queryClient.setQueryData(ORDER_QUERY_KEYS.detail(order.id), order);
      void queryClient.invalidateQueries({ queryKey: ['orders', 'list'] });
    },
  });
}

export function useUpdateOrderStatus(idOrNumber: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: Parameters<typeof ordersApi.updateOrderStatus>[1]) =>
      ordersApi.updateOrderStatus(idOrNumber, payload),
    onSuccess: (order) => {
      queryClient.setQueryData(ORDER_QUERY_KEYS.detail(idOrNumber), order);
      queryClient.setQueryData(ORDER_QUERY_KEYS.detail(order.number), order);
      queryClient.setQueryData(ORDER_QUERY_KEYS.detail(order.id), order);
      void queryClient.invalidateQueries({ queryKey: ['orders', 'list'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory'] });
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void queryClient.invalidateQueries({ queryKey: ['order-catalog'] });
    },
  });
}

export function useUpdateOrderItems(idOrNumber: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: Parameters<typeof ordersApi.updateOrderItems>[1]) =>
      ordersApi.updateOrderItems(idOrNumber, payload),
    onSuccess: (order) => {
      queryClient.setQueryData(ORDER_QUERY_KEYS.detail(idOrNumber), order);
      queryClient.setQueryData(ORDER_QUERY_KEYS.detail(order.number), order);
      queryClient.setQueryData(ORDER_QUERY_KEYS.detail(order.id), order);
      void queryClient.invalidateQueries({ queryKey: ['orders', 'list'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory'] });
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void queryClient.invalidateQueries({ queryKey: ['order-catalog'] });
    },
  });
}
