'use client';

import { useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { usePermission } from '@/hooks/usePermission';
import { useSyncAllContifico } from '../hooks/useSyncContificoVariant';

export function ContificoSyncButton() {
  const { can } = usePermission();
  const canUpdate = can('products.update');
  const [open, setOpen] = useState(false);
  const sync = useSyncAllContifico();

  if (!canUpdate) {
    return null;
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        disabled={sync.isPending}
        title="Actualiza precio, stock y especificaciones de todos los productos mapeados desde Contífico"
        className="gap-1.5 border-sky-200 bg-white text-sky-700 hover:bg-sky-50 dark:border-slate-700 dark:bg-slate-900 dark:text-sky-300"
      >
        {sync.isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <RefreshCw className="h-4 w-4" />
        )}
        Actualizar Contífico
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Actualizar catálogo desde Contífico</DialogTitle>
            <DialogDescription>
              Se actualizarán precio, stock y especificaciones de todos los
              productos mapeados desde Contífico. Puede tardar varios minutos.
              ¿Deseas continuar?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={sync.isPending}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() =>
                sync.mutate(undefined, {
                  onSuccess: () => setOpen(false),
                })
              }
              disabled={sync.isPending}
            >
              {sync.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="mr-2 h-4 w-4" />
              )}
              Actualizar todo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
