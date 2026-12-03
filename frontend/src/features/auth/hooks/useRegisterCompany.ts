'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authApi, type RegisterPayload } from '../api/auth-api';
import { useAuthStore } from '../stores/auth-store';

export function useRegisterCompany() {
  const setSession = useAuthStore((state) => state.setSession);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: RegisterPayload) => authApi.register(input),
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
      void queryClient.invalidateQueries({ queryKey: ['current-user'] });
    },
  });
}
