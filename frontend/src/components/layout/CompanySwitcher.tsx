'use client';

import { useState } from 'react';
import { Building2, Check, ChevronsUpDown, Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { useCurrentUser } from '@/features/auth/hooks/useCurrentUser';
import { useSwitchCompany } from '@/features/auth/hooks/useSwitchCompany';
import { CreateWorkspaceDialog } from '@/features/auth/components/CreateWorkspaceDialog';
import { getApiErrorMessage } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export function CompanySwitcher() {
  const { company, memberships, activeMembershipId, impersonation } = useCurrentUser();
  const switchCompany = useSwitchCompany();
  const [createWorkspaceOpen, setCreateWorkspaceOpen] = useState(false);

  const handleSwitch = (companyId: string) => {
    switchCompany.mutate(companyId, {
      onError: (error) => {
        toast.error(getApiErrorMessage(error, 'No se pudo cambiar de espacio de trabajo.'));
      },
    });
  };

  return (
    <div className="border-b border-white/10 p-3">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 transition-colors hover:bg-white/10"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-blue-500/15 text-blue-300">
                <Building2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="flex min-w-0 flex-col items-start">
                <span className="w-full truncate text-sm font-semibold uppercase text-slate-100">
                  {company?.name ?? 'Mi empresa'}
                </span>
                <span className="w-full truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {company?.slug ? `${company.slug}.unyx` : 'Espacio de trabajo'}
                </span>
              </span>
            </span>
            {switchCompany.isPending ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-slate-400" />
            ) : (
              <ChevronsUpDown
                className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400"
                aria-hidden="true"
              />
            )}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel>Espacios de trabajo</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {memberships.length === 0 && (
            <DropdownMenuItem disabled>
              <Building2 className="mr-2 h-4 w-4" />
              {company?.name ?? 'Mi empresa'}
            </DropdownMenuItem>
          )}
          {memberships.map((membership) => {
            const isActive = membership.membershipId === activeMembershipId;
            return (
              <DropdownMenuItem
                key={membership.membershipId}
                disabled={isActive || switchCompany.isPending}
                onSelect={(event) => {
                  event.preventDefault();
                  if (!isActive) {
                    handleSwitch(membership.id);
                  }
                }}
                className="flex items-center gap-2"
              >
                <Building2 className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{membership.name}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {membership.isOwner ? 'Owner' : membership.roleName}
                  </span>
                </span>
                {isActive && <Check className="h-4 w-4 shrink-0 text-blue-600" />}
              </DropdownMenuItem>
            );
          })}
          {!impersonation && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={(event) => {
                  event.preventDefault();
                  setCreateWorkspaceOpen(true);
                }}
                className="flex items-center gap-2"
              >
                <Plus className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="text-sm">Crear espacio de trabajo</span>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {!impersonation && (
        <CreateWorkspaceDialog
          open={createWorkspaceOpen}
          onOpenChange={setCreateWorkspaceOpen}
        />
      )}
    </div>
  );
}
