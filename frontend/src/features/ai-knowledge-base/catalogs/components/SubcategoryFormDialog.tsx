'use client';

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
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
import {
  taxonomyErrorMessage,
  useCreateSubcategory,
  useUpdateSubcategory,
} from '../../products/hooks/useTaxonomyAdmin';
import type { TaxonomySubcategoryDto } from '../../products/types/product.types';

interface SubcategoryFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: { id: number; nombre: string } | null;
  subcategory?: TaxonomySubcategoryDto | null;
  onCreated?: (subcategory: TaxonomySubcategoryDto) => void;
}

export function SubcategoryFormDialog({
  open,
  onOpenChange,
  category,
  subcategory,
  onCreated,
}: SubcategoryFormDialogProps) {
  const [nombre, setNombre] = useState('');
  const [error, setError] = useState<string | null>(null);
  const createSubcategory = useCreateSubcategory();
  const updateSubcategory = useUpdateSubcategory();
  const isEditing = Boolean(subcategory);
  const isSubmitting =
    createSubcategory.isPending || updateSubcategory.isPending;

  useEffect(() => {
    if (!open) {
      return;
    }
    setNombre(subcategory?.nombre ?? '');
    setError(null);
  }, [open, subcategory]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedName = nombre.trim();
    if (!trimmedName) {
      setError('Escribe el nombre de la subcategoría.');
      return;
    }
    if (!category) {
      setError('Selecciona primero una categoría.');
      return;
    }

    if (isEditing && subcategory) {
      try {
        await updateSubcategory.mutateAsync({
          id: subcategory.id,
          payload: { nombre: trimmedName },
        });
        onOpenChange(false);
      } catch (mutationError) {
        setError(taxonomyErrorMessage(mutationError));
      }
      return;
    }

    try {
      const response = await createSubcategory.mutateAsync({
        idCategoria: category.id,
        nombre: trimmedName,
      });
      onCreated?.(response.data);
      onOpenChange(false);
    } catch (mutationError) {
      setError(taxonomyErrorMessage(mutationError));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? 'Editar subcategoría' : 'Nueva subcategoría'}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Cambia el nombre. Los productos asignados se conservan.'
              : 'Se creará dentro de la categoría seleccionada.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="taxonomy-subcategory-parent">Categoría</Label>
            <Input
              id="taxonomy-subcategory-parent"
              value={category?.nombre ?? ''}
              disabled
              readOnly
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="taxonomy-subcategory-name">Nombre</Label>
            <Input
              id="taxonomy-subcategory-name"
              value={nombre}
              onChange={(event) => setNombre(event.target.value)}
              placeholder="Ej: Sillas de Oficina"
              maxLength={120}
              autoFocus
            />
          </div>

          {error && (
            <p className="rounded-md bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting || !category}>
              {isSubmitting
                ? 'Guardando…'
                : isEditing
                  ? 'Guardar cambios'
                  : 'Crear subcategoría'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
