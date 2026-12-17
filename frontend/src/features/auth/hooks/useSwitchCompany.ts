'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { authApi } from '../api/auth-api';
import { useAuthStore } from '../stores/auth-store';
import {
  resetTenantClientState,
  resolvePostSwitchRoute,
} from '../utils/reset-tenant-client-state';

export function useSwitchCompany() {
  const setSession = useAuthStore((state) => state.setSession);
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();

  return useMutation({
    mutationFn: (companyId: string) => authApi.switchCompany(companyId),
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

      const redirectPath = resolvePostSwitchRoute(pathname);
      if (redirectPath) {
        router.replace(redirectPath);
      } else {
        router.refresh();
      }
    },
  });
}
