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
  useCreateCategory,
  useUpdateCategory,
} from '../../products/hooks/useTaxonomyAdmin';
import type { TaxonomyCategoryDto } from '../../products/types/product.types';

interface CategoryFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category?: TaxonomyCategoryDto | null;
  onCreated?: (category: TaxonomyCategoryDto) => void;
}

export function CategoryFormDialog({
  open,
  onOpenChange,
  category,
  onCreated,
}: CategoryFormDialogProps) {
  const [nombre, setNombre] = useState('');
  const [subcategoria, setSubcategoria] = useState('');
  const [error, setError] = useState<string | null>(null);
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const isEditing = Boolean(category);
  const isSubmitting = createCategory.isPending || updateCategory.isPending;

  useEffect(() => {
    if (!open) {
      return;
    }
    setNombre(category?.nombre ?? '');
    setSubcategoria('');
    setError(null);
  }, [open, category]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const trimmedName = nombre.trim();
    if (!trimmedName) {
      setError('Escribe el nombre de la categoría.');
      return;
    }

    if (isEditing && category) {
      try {
        await updateCategory.mutateAsync({
          id: category.id,
          payload: { nombre: trimmedName },
        });
        onOpenChange(false);
      } catch (mutationError) {
        setError(taxonomyErrorMessage(mutationError));
      }
      return;
    }

    const trimmedSubcategory = subcategoria.trim();
    if (!trimmedSubcategory) {
      setError('La categoría necesita al menos una subcategoría inicial.');
      return;
    }

    try {
      const response = await createCategory.mutateAsync({
        nombre: trimmedName,
        subcategorias: [trimmedSubcategory],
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
            {isEditing ? 'Editar categoría' : 'Nueva categoría'}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Cambia el nombre de la categoría. Las subcategorías y productos se conservan.'
              : 'Crea la categoría y su primera subcategoría. Después podrás agregar más.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="taxonomy-category-name">Nombre</Label>
            <Input
              id="taxonomy-category-name"
              value={nombre}
              onChange={(event) => setNombre(event.target.value)}
              placeholder="Ej: Sillas"
              maxLength={120}
              autoFocus
            />
          </div>

          {!isEditing && (
            <div className="space-y-2">
              <Label htmlFor="taxonomy-first-subcategory">
                Primera subcategoría
              </Label>
              <Input
                id="taxonomy-first-subcategory"
                value={subcategoria}
                onChange={(event) => setSubcategoria(event.target.value)}
                placeholder="Ej: Sillas Tapizadas"
                maxLength={120}
              />
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Obligatoria: un producto siempre necesita categoría y
                subcategoría.
              </p>
            </div>
          )}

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
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? 'Guardando…'
                : isEditing
                  ? 'Guardar cambios'
                  : 'Crear categoría'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
