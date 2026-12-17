'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authApi } from '../api/auth-api';
import { useAuthStore } from '../stores/auth-store';
import type { LoginInput } from '../schemas/auth-schema';
import { resetTenantClientState } from '../utils/reset-tenant-client-state';

export function useLogin() {
  const setSession = useAuthStore((state) => state.setSession);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: LoginInput) =>
      authApi.login({ identifier: input.email, password: input.password }),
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
      resetTenantClientState(company.id);
      queryClient.clear();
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
