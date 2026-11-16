'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/utils';
import { syncAllContifico, syncContificoVariant } from '../api/contifico.api';

export function useSyncAllContifico() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: syncAllContifico,
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void queryClient.invalidateQueries({ queryKey: ['product'] });
      void queryClient.invalidateQueries({ queryKey: ['external-health'] });
      const updated = response.data.variants.updated;
      if (updated > 0) {
        toast.success(
          `Contífico actualizó ${updated} variante${updated === 1 ? '' : 's'}`
        );
      } else {
        toast.warning('Contífico no actualizó ninguna variante.');
      }
    },
    onError: (error) => {
      toast.error(
        getApiErrorMessage(error, 'No se pudo sincronizar con Contífico')
      );
    },
  });
}

export function useSyncContificoVariant(productId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (sku: string) => syncContificoVariant(sku),
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: ['product', productId] });
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void queryClient.invalidateQueries({ queryKey: ['external-health'] });
      const updated = response.data.variants.updated;
      if (updated > 0) {
        toast.success('Precio y stock actualizados desde Contífico');
      } else {
        toast.warning(
          'Contífico no actualizó esta variante. Revisa el mapeo o el SKU.'
        );
      }
    },
    onError: (error) => {
      toast.error(
        getApiErrorMessage(error, 'No se pudo sincronizar con Contífico')
      );
    },
  });
}
