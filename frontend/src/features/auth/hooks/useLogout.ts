'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { authApi } from '../api/auth-api';
import { useAuthStore } from '../stores/auth-store';
import { resetTenantClientState } from '../utils/reset-tenant-client-state';

interface LogoutOptions {
  redirectTo?: string;
}

export function useLogout() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const clearSession = useAuthStore((state) => state.clearSession);

  return useMutation({
    mutationFn: async (_options?: LogoutOptions) => {
      await authApi.logout().catch(() => undefined);
    },
    onSuccess: (_data, options) => {
      resetTenantClientState(null);
      clearSession();
      queryClient.clear();
      toast.success('Sesión cerrada');
      router.push(options?.redirectTo ?? '/login');
    },
  });
}
