'use client';

import { useQuery } from '@tanstack/react-query';
import { authApi } from '../api/auth-api';

export function useInvitationInfo(token: string | null) {
  return useQuery({
    queryKey: ['invitation-info', token],
    queryFn: () => authApi.invitationInfo(token as string),
    enabled: Boolean(token),
    retry: false,
    staleTime: 60_000,
  });
}
