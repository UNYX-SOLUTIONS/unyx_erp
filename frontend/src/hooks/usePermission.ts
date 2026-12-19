'use client';

import { useCallback } from 'react';
import { useAuthStore } from '@/features/auth/stores/auth-store';

function expandActionAliases(action: string | undefined): string[] {
  if (!action) {
    return ['view', 'read'];
  }
  if (action === 'view' || action === 'read') {
    return ['view', 'read'];
  }
  if (action === 'edit' || action === 'update') {
    return ['edit', 'update'];
  }
  return [action];
}

export function usePermission() {
  const permissions = useAuthStore((state) => state.permissions);
  const user = useAuthStore((state) => state.user);

  const can = useCallback(
    (code: string): boolean => {
      if (user?.isSuperAdmin || user?.role === 'SYSTEM' || user?.role === 'OWNER') {
        return true;
      }
      if (permissions.includes('*')) {
        return true;
      }
      const [module, action] = code.split('.');
      if (permissions.includes(`${module}.*`)) {
        return true;
      }
      const aliases = expandActionAliases(action);
      return aliases.some((alias) => permissions.includes(`${module}.${alias}`));
    },
    [permissions, user]
  );

  return { can, permissions };
}
