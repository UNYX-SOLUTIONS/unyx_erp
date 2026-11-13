'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { metaFeedApi } from './api';

const STATUS_KEY = ['meta-feed-status'];

export function useMetaFeedStatus(enabled = true) {
  return useQuery({
    queryKey: STATUS_KEY,
    queryFn: async () => (await metaFeedApi.status()).data,
    staleTime: 10_000,
    enabled,
  });
}

export function useRegenerateMetaFeed() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: metaFeedApi.regenerate,
    onSuccess: (response) => {
      queryClient.setQueryData(STATUS_KEY, response.data);
      toast.success('CSV de Meta actualizado');
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: STATUS_KEY });
      toast.error('No se pudo actualizar el CSV de Meta');
    },
  });
}

export function useRotateMetaFeedCredentials() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: metaFeedApi.rotateCredentials,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: STATUS_KEY });
      toast.success('Contraseña del feed regenerada');
    },
    onError: () => {
      toast.error('No se pudo regenerar la contraseña');
    },
  });
}

export function useDownloadMetaFeed() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: metaFeedApi.download,
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'altosa_meta_catalog.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      void queryClient.invalidateQueries({ queryKey: STATUS_KEY });
      toast.success('CSV de Meta descargado');
    },
    onError: () => {
      toast.error('No se pudo descargar el CSV de Meta');
    },
  });
}
