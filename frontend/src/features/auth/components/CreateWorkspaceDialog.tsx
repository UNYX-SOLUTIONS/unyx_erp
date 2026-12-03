'use client';

import { useState } from 'react';
import { Building2, Loader2 } from 'lucide-react';
import { getApiErrorMessage } from '@/lib/utils';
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
import { Label } from '@/components/ui/label';
import { useCreateWorkspace } from '../hooks/useCreateWorkspace';

interface CreateWorkspaceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateWorkspaceDialog({ open, onOpenChange }: CreateWorkspaceDialogProps) {
  const [name, setName] = useState('');
  const createWorkspace = useCreateWorkspace();

  const handleOpenChange = (nextOpen: boolean) => {
    if (createWorkspace.isPending) {
      return;
    }
    onOpenChange(nextOpen);
    if (!nextOpen) {
      setName('');
      createWorkspace.reset();
    }
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const companyName = name.trim();
    if (companyName.length < 2) {
      return;
    }
    createWorkspace.mutate(
      { companyName },
      {
        onSuccess: () => {
          setName('');
          onOpenChange(false);
        },
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nuevo espacio de trabajo</DialogTitle>
          <DialogDescription>
            Crea una empresa independiente dentro de tu cuenta. Serás el propietario y el
            espacio quedará en periodo de prueba.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="workspace-name">Nombre de la empresa</Label>
            <Input
              id="workspace-name"
              autoFocus
              placeholder="Mi nueva empresa S.A."
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={createWorkspace.isPending}
            />
          </div>

          {createWorkspace.isError && (
            <p className="text-xs font-medium text-rose-600">
              {getApiErrorMessage(
                createWorkspace.error,
                'No se pudo crear el espacio de trabajo.'
              )}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={createWorkspace.isPending}
              onClick={() => handleOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={createWorkspace.isPending || name.trim().length < 2}
            >
              {createWorkspace.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Building2 className="mr-2 h-4 w-4" />
              )}
              Crear espacio
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
