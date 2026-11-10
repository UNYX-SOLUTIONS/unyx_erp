'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/utils';
import { permanentlyDeleteProduct } from '../api/products.api';

export function usePermanentDeleteProduct() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => permanentlyDeleteProduct(id),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: ['product', id] });
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void queryClient.invalidateQueries({ queryKey: ['external-health'] });
      toast.success('Producto eliminado permanentemente');
    },
    onError: (error) => {
      toast.error(
        getApiErrorMessage(error, 'No se pudo eliminar permanentemente el producto')
      );
    },
  });
}
