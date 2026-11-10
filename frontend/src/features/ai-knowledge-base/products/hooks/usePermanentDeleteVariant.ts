'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/utils';
import { permanentlyDeleteVariant } from '../api/products.api';
import {
  markProductsListStale,
  removeVariantFromProductCache,
} from './product-cache';

export function usePermanentDeleteVariant(productId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variantId: string) =>
      permanentlyDeleteVariant(productId, variantId),
    onSuccess: (_response, variantId) => {
      removeVariantFromProductCache(queryClient, productId, variantId);
      markProductsListStale(queryClient);
      void queryClient.invalidateQueries({
        queryKey: ['external-health'],
        refetchType: 'none',
      });
      toast.success('Variante eliminada permanentemente');
    },
    onError: (error) => {
      toast.error(
        getApiErrorMessage(error, 'No se pudo eliminar permanentemente la variante')
      );
    },
  });
}
