'use client';

import { Eye, Loader2, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCurrentUser } from '@/features/auth/hooks/useCurrentUser';
import { useEndImpersonation } from '../hooks/usePlatform';

export function ImpersonationBanner() {
  const { impersonation, user, company } = useCurrentUser();
  const endImpersonation = useEndImpersonation();

  if (!impersonation) {
    return null;
  }

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
      <Eye className="h-4 w-4 shrink-0" />
      <span>
        Estás viendo como <strong>{user?.firstName} {user?.lastName}</strong> ({user?.email}) en{' '}
        <strong>{company?.name}</strong>.{' '}
        {impersonation.readOnly ? 'Sesión de solo lectura.' : 'Sesión de impersonación.'}
      </span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="ml-auto border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
        disabled={endImpersonation.isPending}
        onClick={() => endImpersonation.mutate()}
      >
        {endImpersonation.isPending ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <LogOut className="mr-2 h-4 w-4" />
        )}
        Finalizar impersonación
      </Button>
    </div>
  );
}
