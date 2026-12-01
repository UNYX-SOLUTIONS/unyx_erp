'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { authApi, type CreateWorkspacePayload } from '../api/auth-api';
import { useAuthStore } from '../stores/auth-store';

export function useCreateWorkspace() {
  const setSession = useAuthStore((state) => state.setSession);
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: (input: CreateWorkspacePayload) => authApi.createWorkspace(input),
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
      toast.success('Espacio de trabajo creado');
      router.push('/operations/dashboard');
    },
  });
}
