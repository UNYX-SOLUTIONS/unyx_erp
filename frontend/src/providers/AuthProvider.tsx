'use client';

import { useEffect, useRef } from 'react';
import { authApi } from '@/features/auth/api/auth-api';
import { useAuthStore } from '@/features/auth/stores/auth-store';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const setSession = useAuthStore((state) => state.setSession);
  const clearSession = useAuthStore((state) => state.clearSession);
  const setHydrated = useAuthStore((state) => state.setHydrated);
  const started = useRef(false);

  useEffect(() => {
    if (isHydrated || started.current) {
      return;
    }
    started.current = true;
    authApi
      .refresh()
      .then((response) => {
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
      })
      .catch(() => {
        clearSession();
      })
      .finally(() => {
        setHydrated(true);
      });
  }, [isHydrated, setSession, clearSession, setHydrated]);

  return <>{children}</>;
}
