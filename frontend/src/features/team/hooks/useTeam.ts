'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/utils';
import { teamApi } from '../api/team-api';
import type {
  AddWorkspaceMemberPayload,
  CreateTeamUserPayload,
  UpdateTeamUserPayload,
} from '../types/team-types';

const USERS_KEY = ['team-users'];
const ROLES_KEY = ['company-roles'];

export function useTeamUsers() {
  return useQuery({
    queryKey: USERS_KEY,
    queryFn: async () => (await teamApi.listUsers()).data,
  });
}

export function useCreateTeamUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTeamUserPayload) => teamApi.createUser(input),
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: USERS_KEY });
      void queryClient.invalidateQueries({ queryKey: ROLES_KEY });
      toast.success(
        `Usuario ${response.data.firstName} ${response.data.lastName} creado correctamente`
      );
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo crear el usuario'));
    },
  });
}

export function useUpdateTeamUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, input }: { userId: string; input: UpdateTeamUserPayload }) =>
      teamApi.updateUser(userId, input),
    onSuccess: (_response, variables) => {
      void queryClient.invalidateQueries({ queryKey: USERS_KEY });
      void queryClient.invalidateQueries({ queryKey: ROLES_KEY });
      if (variables.input.password) {
        toast.success('Contraseña actualizada correctamente');
      } else if (variables.input.isActive !== undefined) {
        toast.success(variables.input.isActive ? 'Usuario activado' : 'Usuario desactivado');
      } else {
        toast.success('Usuario actualizado correctamente');
      }
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo actualizar el usuario'));
    },
  });
}

export function useAddWorkspaceMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AddWorkspaceMemberPayload) => teamApi.addWorkspaceMember(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: USERS_KEY });
      toast.success('Usuario agregado al espacio de trabajo');
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo agregar al usuario'));
    },
  });
}

export function useRemoveWorkspaceMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ companyId, userId }: { companyId: string; userId: string }) =>
      teamApi.removeWorkspaceMember(companyId, userId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: USERS_KEY });
      toast.success('Usuario removido del espacio de trabajo');
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, 'No se pudo remover al usuario'));
    },
  });
}
