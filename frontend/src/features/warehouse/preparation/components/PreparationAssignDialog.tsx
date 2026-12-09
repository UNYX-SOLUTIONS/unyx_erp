// frontend/src/features/warehouse/preparation/components/PreparationAssignDialog.tsx

'use client';

import { useEffect, useMemo, useState } from 'react';
import { Search, UserRound, UsersRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { TeamUser } from '@/features/team/types/team-types';
import type { PreparationOrder } from '../types/preparation.types';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: PreparationOrder | null;
  users: TeamUser[];
  isLoading: boolean;
  onSave: (user: { id: string; name: string } | null) => void;
}

export function PreparationAssignDialog({
  open,
  onOpenChange,
  order,
  users,
  isLoading,
  onSave,
}: Props) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedId(order?.responsibleId ?? null);
      setSearch('');
    }
  }, [open, order?.id, order?.responsibleId]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return users;
    }
    return users.filter((user) =>
      `${user.firstName} ${user.lastName} ${user.email}`
        .toLowerCase()
        .includes(query)
    );
  }, [search, users]);

  if (!order) {
    return null;
  }

  const handleSave = () => {
    if (!selectedId) {
      onSave(null);
      onOpenChange(false);
      return;
    }
    const user = users.find((item) => item.id === selectedId);
    if (!user) {
      return;
    }
    onSave({
      id: user.id,
      name: `${user.firstName} ${user.lastName}`.trim() || user.email,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Asignar responsable</DialogTitle>
          <DialogDescription>
            Selecciona el responsable de {order.code} · {order.customerName}.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar usuario..."
            className="pl-9"
          />
        </div>

        <div className="max-h-72 space-y-1 overflow-y-auto pr-1">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className={cn(
              'flex w-full items-center gap-3 rounded-md border px-3 py-2 text-left transition-colors',
              selectedId === null
                ? 'border-blue-500 bg-blue-50/50 dark:border-blue-500 dark:bg-blue-500/10'
                : 'border-gray-200 hover:bg-gray-50 dark:border-slate-700 dark:hover:bg-slate-800/60'
            )}
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-gray-400 dark:bg-slate-800 dark:text-slate-500">
              <UserRound className="h-4 w-4" />
            </span>
            <span>
              <span className="block text-xs font-medium text-gray-800 dark:text-slate-200">
                Sin asignar
              </span>
              <span className="block text-[10px] text-gray-400 dark:text-slate-500">
                La orden queda pendiente de responsable
              </span>
            </span>
          </button>

          {isLoading && (
            <p className="px-3 py-6 text-center text-xs text-gray-500 dark:text-slate-400">
              Cargando usuarios...
            </p>
          )}

          {!isLoading &&
            filtered.map((user) => {
              const name = `${user.firstName} ${user.lastName}`.trim() || user.email;
              const initials = `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase();
              return (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => setSelectedId(user.id)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-md border px-3 py-2 text-left transition-colors',
                    selectedId === user.id
                      ? 'border-blue-500 bg-blue-50/50 dark:border-blue-500 dark:bg-blue-500/10'
                      : 'border-gray-200 hover:bg-gray-50 dark:border-slate-700 dark:hover:bg-slate-800/60'
                  )}
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-[10px] font-semibold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                    {initials || <UsersRound className="h-4 w-4" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-medium text-gray-800 dark:text-slate-200">
                      {name}
                    </span>
                    <span className="block truncate text-[10px] text-gray-400 dark:text-slate-500">
                      {user.email} · {user.role}
                    </span>
                  </span>
                </button>
              );
            })}

          {!isLoading && filtered.length === 0 && (
            <p className="px-3 py-6 text-center text-xs text-gray-500 dark:text-slate-400">
              No se encontraron usuarios.
            </p>
          )}
        </div>

        <DialogFooter className="gap-2 sm:space-x-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={handleSave}
            className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            Asignar responsable
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
