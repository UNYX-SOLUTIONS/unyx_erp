'use client';

import { useState } from 'react';
import { Pencil, Plus, Power, PowerOff, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { usePermission } from '@/hooks/usePermission';
import {
  taxonomyErrorMessage,
  useCategoriesAdmin,
  useDeleteCategory,
  useDeleteSubcategory,
  useUpdateCategory,
  useUpdateSubcategory,
} from '../hooks/useTaxonomyAdmin';
import type {
  TaxonomyCategoryDto,
  TaxonomySubcategoryDto,
} from '../../products/types/product.types';
import { CategoryFormDialog } from './CategoryFormDialog';
import { SubcategoryFormDialog } from './SubcategoryFormDialog';

type ConfirmAction =
  | {
      kind: 'category';
      action: 'delete' | 'deactivate';
      category: TaxonomyCategoryDto;
    }
  | {
      kind: 'subcategory';
      action: 'delete' | 'deactivate';
      category: TaxonomyCategoryDto;
      subcategory: TaxonomySubcategoryDto;
    };

export function TaxonomyManager() {
  const { can } = usePermission();
  const canEdit = can('products.update');
  const { data, isLoading, isError, error, refetch } = useCategoriesAdmin();
  const updateCategory = useUpdateCategory();
  const updateSubcategory = useUpdateSubcategory();
  const deleteCategory = useDeleteCategory();
  const deleteSubcategory = useDeleteSubcategory();

  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] =
    useState<TaxonomyCategoryDto | null>(null);
  const [subcategoryDialog, setSubcategoryDialog] = useState<{
    open: boolean;
    category: TaxonomyCategoryDto | null;
    subcategory: TaxonomySubcategoryDto | null;
  }>({ open: false, category: null, subcategory: null });
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(
    null
  );
  const [confirming, setConfirming] = useState(false);

  const openCreateCategory = () => {
    setEditingCategory(null);
    setCategoryDialogOpen(true);
  };

  const openEditCategory = (category: TaxonomyCategoryDto) => {
    setEditingCategory(category);
    setCategoryDialogOpen(true);
  };

  const openCreateSubcategory = (category: TaxonomyCategoryDto) => {
    setSubcategoryDialog({ open: true, category, subcategory: null });
  };

  const openEditSubcategory = (
    category: TaxonomyCategoryDto,
    subcategory: TaxonomySubcategoryDto
  ) => {
    setSubcategoryDialog({ open: true, category, subcategory });
  };

  const activateCategory = async (category: TaxonomyCategoryDto) => {
    try {
      await updateCategory.mutateAsync({
        id: category.id,
        payload: { isActive: true },
      });
      toast.success('Categoría activada');
    } catch (error) {
      toast.error(taxonomyErrorMessage(error));
    }
  };

  const activateSubcategory = async (
    subcategory: TaxonomySubcategoryDto
  ) => {
    try {
      await updateSubcategory.mutateAsync({
        id: subcategory.id,
        payload: { isActive: true },
      });
      toast.success('Subcategoría activada');
    } catch (error) {
      toast.error(taxonomyErrorMessage(error));
    }
  };

  const handleConfirm = async () => {
    if (!confirmAction) {
      return;
    }
    setConfirming(true);
    try {
      if (confirmAction.kind === 'category') {
        if (confirmAction.action === 'delete') {
          await deleteCategory.mutateAsync(confirmAction.category.id);
        } else {
          await updateCategory.mutateAsync({
            id: confirmAction.category.id,
            payload: { isActive: false },
          });
          toast.success('Categoría desactivada');
        }
      } else if (confirmAction.action === 'delete') {
        await deleteSubcategory.mutateAsync(confirmAction.subcategory.id);
      } else {
        await updateSubcategory.mutateAsync({
          id: confirmAction.subcategory.id,
          payload: { isActive: false },
        });
        toast.success('Subcategoría desactivada');
      }
      setConfirmAction(null);
    } catch (error) {
      toast.error(taxonomyErrorMessage(error));
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
            Categorías y subcategorías
          </h2>
          <p className="text-xs text-gray-500 dark:text-slate-400">
            Solo las categorías activas y no marcadas como sistema aparecen en
            el formulario de producto.
          </p>
        </div>
        {canEdit && (
          <Button onClick={openCreateCategory} className="gap-2">
            <Plus className="h-4 w-4" />
            Nueva categoría
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : isError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-sm text-red-600 dark:text-red-400">
              {taxonomyErrorMessage(error)}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refetch()}
            >
              Reintentar
            </Button>
          </CardContent>
        </Card>
      ) : !data || data.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-gray-500 dark:text-slate-400">
            No hay categorías todavía.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {data.map((category) => (
            <Card key={category.id}>
              <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 p-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-base">
                      {category.nombre}
                    </CardTitle>
                    {category.isSystem && (
                      <Badge variant="secondary">Sistema</Badge>
                    )}
                    {!category.isActive && (
                      <Badge variant="warning">Inactiva</Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                    {category.subcategorias.length} subcategorías ·{' '}
                    {category.productCount} productos
                  </p>
                  {category.isSystem && (
                    <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                      Fallback de sync/imports no clasificados. No aparece en el
                      formulario de producto.
                    </p>
                  )}
                </div>

                {canEdit && !category.isSystem && (
                  <div className="flex flex-wrap items-center justify-end gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="gap-1"
                      onClick={() => openEditCategory(category)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="gap-1"
                      onClick={() => openCreateSubcategory(category)}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Subcategoría
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="gap-1"
                      onClick={() =>
                        category.isActive
                          ? setConfirmAction({
                              kind: 'category',
                              action: 'deactivate',
                              category,
                            })
                          : void activateCategory(category)
                      }
                    >
                      {category.isActive ? (
                        <PowerOff className="h-3.5 w-3.5" />
                      ) : (
                        <Power className="h-3.5 w-3.5" />
                      )}
                      {category.isActive ? 'Desactivar' : 'Activar'}
                    </Button>
                    {category.subcategorias.length === 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="gap-1 text-red-600 hover:text-red-700 dark:text-red-400"
                        onClick={() =>
                          setConfirmAction({
                            kind: 'category',
                            action: 'delete',
                            category,
                          })
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Eliminar
                      </Button>
                    )}
                  </div>
                )}
              </CardHeader>

              <CardContent className="p-4 pt-0">
                {category.subcategorias.length === 0 ? (
                  <p className="rounded-md border border-dashed border-gray-200 px-3 py-2 text-xs text-gray-500 dark:border-slate-800 dark:text-slate-400">
                    Esta categoría no tiene subcategorías y no aparecerá en el
                    formulario de producto.
                  </p>
                ) : (
                  <div className="divide-y divide-gray-100 dark:divide-slate-800">
                    {category.subcategorias.map((subcategory) => (
                      <div
                        key={subcategory.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2"
                      >
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <span
                            className={
                              subcategory.isActive
                                ? 'text-sm text-gray-800 dark:text-slate-200'
                                : 'text-sm text-gray-400 line-through dark:text-slate-500'
                            }
                          >
                            {subcategory.nombre}
                          </span>
                          {subcategory.isSystem && (
                            <Badge variant="secondary">Sistema</Badge>
                          )}
                          {!subcategory.isActive && (
                            <Badge variant="warning">Inactiva</Badge>
                          )}
                          <span className="text-xs text-gray-500 dark:text-slate-400">
                            {subcategory.productCount} productos
                          </span>
                        </div>

                        {canEdit && !subcategory.isSystem && (
                          <div className="flex flex-wrap items-center justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="gap-1"
                              onClick={() =>
                                openEditSubcategory(category, subcategory)
                              }
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Editar
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="gap-1"
                              onClick={() =>
                                subcategory.isActive
                                  ? setConfirmAction({
                                      kind: 'subcategory',
                                      action: 'deactivate',
                                      category,
                                      subcategory,
                                    })
                                  : void activateSubcategory(subcategory)
                              }
                            >
                              {subcategory.isActive ? (
                                <PowerOff className="h-3.5 w-3.5" />
                              ) : (
                                <Power className="h-3.5 w-3.5" />
                              )}
                              {subcategory.isActive ? 'Desactivar' : 'Activar'}
                            </Button>
                            {subcategory.productCount === 0 && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="gap-1 text-red-600 hover:text-red-700 dark:text-red-400"
                                onClick={() =>
                                  setConfirmAction({
                                    kind: 'subcategory',
                                    action: 'delete',
                                    category,
                                    subcategory,
                                  })
                                }
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Eliminar
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <CategoryFormDialog
        open={categoryDialogOpen}
        onOpenChange={setCategoryDialogOpen}
        category={editingCategory}
      />

      <SubcategoryFormDialog
        open={subcategoryDialog.open}
        onOpenChange={(open) =>
          setSubcategoryDialog((current) => ({ ...current, open }))
        }
        category={subcategoryDialog.category}
        subcategory={subcategoryDialog.subcategory}
      />

      <Dialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmAction(null);
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {confirmAction?.action === 'delete'
                ? 'Eliminar'
                : 'Desactivar'}{' '}
              {confirmAction?.kind === 'category'
                ? 'categoría'
                : 'subcategoría'}
            </DialogTitle>
            <DialogDescription>
              {confirmAction?.action === 'delete'
                ? 'Esta acción no se puede deshacer.'
                : confirmAction?.kind === 'category'
                  ? `Los ${confirmAction.category.productCount} productos de esta categoría seguirán existiendo, pero la categoría dejará de aparecer en el formulario.`
                  : confirmAction?.kind === 'subcategory'
                    ? `Los ${confirmAction.subcategory.productCount} productos de esta subcategoría seguirán existiendo, pero la subcategoría dejará de aparecer en el formulario.`
                    : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmAction(null)}
              disabled={confirming}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() => void handleConfirm()}
              disabled={confirming}
              className={
                confirmAction?.action === 'delete'
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : undefined
              }
            >
              {confirming
                ? 'Procesando…'
                : confirmAction?.action === 'delete'
                  ? 'Eliminar'
                  : 'Desactivar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
