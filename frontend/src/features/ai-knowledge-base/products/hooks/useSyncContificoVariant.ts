'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/utils';
import { syncContificoVariant } from '../api/contifico.api';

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
