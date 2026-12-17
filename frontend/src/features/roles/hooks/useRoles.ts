'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/utils';
import { rolesApi } from '../api/roles-api';
import type {
  CreateCustomRolePayload,
  SetRolePermissionsPayload,
  UpdateCustomRolePayload,
} from '../types/roles-types';

const ROLES_KEY = ['company-roles'];
const MODULES_KEY = ['role-modules'];
const USERS_KEY = ['team-users'];

export function useRoleModules(enabled = true) {
  return useQuery({
    queryKey: MODULES_KEY,
    queryFn: async () => (await rolesApi.getModules()).data,
    enabled,
  });
}

export function useCompanyRoles(enabled = true) {
  return useQuery({
    queryKey: ROLES_KEY,
    queryFn: async () => (await rolesApi.listRoles()).data,
    enabled,
  });
}

export function useCreateCustomRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCustomRolePayload) => rolesApi.createRole(input),
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: ROLES_KEY });
      toast.success(`Rol "${response.data.name}" creado correctamente`);
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo crear el rol'));
    },
  });
}

export function useUpdateCustomRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ key, input }: { key: string; input: UpdateCustomRolePayload }) =>
      rolesApi.updateRole(key, input),
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: ROLES_KEY });
      toast.success(`Rol "${response.data.name}" actualizado`);
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo actualizar el rol'));
    },
  });
}

export function useSetRolePermissions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ key, input }: { key: string; input: SetRolePermissionsPayload }) =>
      rolesApi.setPermissions(key, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ROLES_KEY });
      toast.success('Permisos actualizados');
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudieron actualizar los permisos'));
    },
  });
}

export function useDeleteCustomRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (key: string) => rolesApi.deleteRole(key),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ROLES_KEY });
      void queryClient.invalidateQueries({ queryKey: USERS_KEY });
      toast.success('Rol eliminado');
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo eliminar el rol'));
    },
  });
}

export function useAssignCustomRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, customRoleKey }: { userId: string; customRoleKey: string | null }) =>
      rolesApi.assignToUser(userId, customRoleKey),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: USERS_KEY });
      void queryClient.invalidateQueries({ queryKey: ROLES_KEY });
      toast.success('Rol personalizado actualizado');
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo asignar el rol personalizado'));
    },
  });
}
