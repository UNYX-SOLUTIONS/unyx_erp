'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authApi } from '../api/auth-api';
import { useAuthStore } from '../stores/auth-store';

interface AcceptInvitationMutationInput {
  token: string;
  firstName?: string;
  lastName?: string;
  password?: string;
}

export function useAcceptInvitation() {
  const setSession = useAuthStore((state) => state.setSession);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: AcceptInvitationMutationInput) => authApi.acceptInvitation(input),
    onSuccess: (response) => {
      const {
        user,
        company,
        permissions,
        tokens,
        memberships,
        activeMembershipId,
        platformAdmin,
        impersonation,
      } = response.data;
      setSession(
        user,
        company,
        permissions,
        tokens,
        memberships,
        activeMembershipId,
        platformAdmin,
        impersonation
      );
      queryClient.clear();
    },
  });
}
