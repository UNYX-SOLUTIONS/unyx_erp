'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { warehousesApi } from '../api/warehouses-api';
import type {
  CreateWarehouseInput,
  UpdateWarehouseInput,
  WarehouseListParams,
  WarehouseStatus,
} from '../types/warehouse-types';

const WAREHOUSES_KEY = 'warehouses';

export function useWarehouses(params: WarehouseListParams) {
  return useQuery({
    queryKey: [WAREHOUSES_KEY, params],
    queryFn: () => warehousesApi.list(params),
  });
}

export function useWarehouseOptions(enabled = true) {
  return useQuery({
    queryKey: [WAREHOUSES_KEY, 'options'],
    queryFn: () => warehousesApi.options(),
    enabled,
    staleTime: 60_000,
  });
}

export function useCreateWarehouse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateWarehouseInput) => warehousesApi.create(input),
    onSuccess: (response) => {
      const sync = response.data?.contificoSync;
      if (sync && sync.status === 'SKIPPED') {
        toast.success('Bodega guardada en el ERP', {
          description: sync.message,
        });
      } else if (sync && !sync.synced && sync.status === 'ERROR') {
        toast.warning('Bodega registrada en el ERP (sin sincronizar en Contífico)', {
          description: sync.message,
        });
      } else if (sync?.synced) {
        toast.success('Bodega registrada en el ERP y en Contífico');
      } else {
        toast.success('Bodega registrada correctamente');
      }
      queryClient.invalidateQueries({ queryKey: [WAREHOUSES_KEY] });
      queryClient.invalidateQueries({ queryKey: ['branches'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'No se pudo registrar la bodega';
      toast.error(msg);
    },
  });
}

export function useUpdateWarehouse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateWarehouseInput }) =>
      warehousesApi.update(id, input),
    onSuccess: (response) => {
      const sync = response.data?.contificoSync;
      if (sync && sync.status === 'SKIPPED') {
        toast.success('Bodega actualizada en el ERP', {
          description: sync.message,
        });
      } else if (sync && !sync.synced && sync.status === 'ERROR') {
        toast.warning('Bodega actualizada en el ERP (sin sincronizar en Contífico)', {
          description: sync.message,
        });
      } else if (sync?.synced) {
        toast.success('Bodega actualizada en el ERP y en Contífico');
      } else {
        toast.success('Bodega actualizada');
      }
      queryClient.invalidateQueries({ queryKey: [WAREHOUSES_KEY] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'No se pudo actualizar la bodega';
      toast.error(msg);
    },
  });
}

export function useUpdateWarehouseStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: WarehouseStatus }) =>
      warehousesApi.updateStatus(id, status),
    onSuccess: () => {
      toast.success('Estado de bodega actualizado');
      queryClient.invalidateQueries({ queryKey: [WAREHOUSES_KEY] });
    },
    onError: () => {
      toast.error('No se pudo cambiar el estado');
    },
  });
}

export function useDeleteWarehouse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => warehousesApi.remove(id),
    onSuccess: () => {
      toast.success('Bodega eliminada');
      queryClient.invalidateQueries({ queryKey: [WAREHOUSES_KEY] });
      queryClient.invalidateQueries({ queryKey: ['branches'] });
    },
    onError: () => {
      toast.error('No se pudo eliminar la bodega');
    },
  });
}

export function useSyncContificoWarehouses() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => warehousesApi.syncFromContifico(),
    onSuccess: (response) => {
      const { fetched, created, updated } = response.data;
      toast.success('Bodegas sincronizadas desde Contífico', {
        description: `${fetched} encontradas · ${created} creadas · ${updated} actualizadas`,
      });
      queryClient.invalidateQueries({ queryKey: [WAREHOUSES_KEY] });
      queryClient.invalidateQueries({ queryKey: ['inventory', 'products'] });
      queryClient.invalidateQueries({ queryKey: ['branches'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'No se pudieron sincronizar las bodegas desde Contífico';
      toast.error(msg);
    },
  });
}
