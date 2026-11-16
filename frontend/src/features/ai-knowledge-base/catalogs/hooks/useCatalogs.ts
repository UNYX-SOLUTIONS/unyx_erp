'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/utils';
import { createCatalog, listCatalogs, updateCatalog } from '../api/catalogs.api';
import type {
  CatalogCreatePayload,
  CatalogUpdatePayload,
} from '../types/catalog.types';

export function useCatalogs(active: 'all' | boolean = 'all') {
  return useQuery({
    queryKey: ['catalogs', active],
    queryFn: () => listCatalogs({ active }),
    staleTime: 60_000,
  });
}

export function useCreateCatalog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CatalogCreatePayload) => createCatalog(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['catalogs'] });
      toast.success('Catálogo creado');
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo crear el catálogo'));
    },
  });
}

export function useUpdateCatalog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number;
      payload: CatalogUpdatePayload;
    }) => updateCatalog(id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['catalogs'] });
      toast.success('Catálogo actualizado');
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo actualizar el catálogo'));
    },
  });
}
