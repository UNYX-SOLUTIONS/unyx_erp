'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { teamApi } from '../api/team-api';
import type { CreateInvitationPayload } from '../types/team-types';

const USERS_KEY = ['team-users'];
const INVITATIONS_KEY = ['team-invitations'];

export function useTeamUsers() {
  return useQuery({
    queryKey: USERS_KEY,
    queryFn: async () => (await teamApi.listUsers()).data,
  });
}

export function usePendingInvitations() {
  return useQuery({
    queryKey: INVITATIONS_KEY,
    queryFn: async () => (await teamApi.listInvitations()).data,
  });
}

export function useInviteMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateInvitationPayload) => teamApi.createInvitation(input),
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: INVITATIONS_KEY });
      if (response.data.existingAccount) {
        toast.success(
          response.data.emailDelivered
            ? 'Invitación enviada. El usuario ya tiene cuenta y podrá aceptarla al iniciar sesión.'
            : 'Invitación creada. El usuario ya tiene cuenta y podrá aceptarla al iniciar sesión.'
        );
        return;
      }
      toast.success(
        response.data.emailDelivered
          ? 'Invitación enviada por correo'
          : 'Invitación creada. Comparte el enlace manualmente'
      );
    },
  });
}

export function useRevokeInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => teamApi.revokeInvitation(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: INVITATIONS_KEY });
      toast.success('Invitación revocada');
    },
  });
}
