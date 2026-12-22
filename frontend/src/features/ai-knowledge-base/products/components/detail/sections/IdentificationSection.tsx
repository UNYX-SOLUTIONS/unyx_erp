'use client';

import { useMemo, useState } from 'react';
import { Controller, type UseFormReturn } from 'react-hook-form';
import { FileText } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FormField, detailInputClassName } from '../FormField';
import { SectionCard } from '../SectionCard';
import { usePermission } from '@/hooks/usePermission';
import { useCategories } from '../../../hooks/useCategories';
import type { GeneralFormValues } from '../../../schemas/product-schema';

const CREATE_CATEGORY_VALUE = '__create_category__';
const CREATE_SUBCATEGORY_VALUE = '__create_subcategory__';

function stableLocalId(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) || 1;
}

export function IdentificationSection({
  form,
  onToggleActive,
}: {
  form: UseFormReturn<GeneralFormValues>;
  onToggleActive?: (isActive: boolean) => void | Promise<void>;
}) {
  const { register, control, watch, formState, setValue } = form;
  const { can } = usePermission();
  const canManageTaxonomy = can('warehouses.update') || can('products.update');
  const [confirmInactivateOpen, setConfirmInactivateOpen] = useState(false);
  const [createCategoryOpen, setCreateCategoryOpen] = useState(false);
  const [createSubcategoryOpen, setCreateSubcategoryOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newSubcategoryName, setNewSubcategoryName] = useState('');

  const { data: fetchedCategories, isLoading: categoriesLoading } = useCategories();
  const selectedCategoryId = watch('categoryId');
  const selectedSubcategoryId = watch('subcategoryId');
  const selectedCategoryName = watch('category') ?? '';
  const selectedSubcategoryName = watch('subcategory') ?? '';

  // Incluye la categoría/subcategoría actual (o recién creada en línea) aunque aún no exista en otros productos.
  const categories = useMemo(() => {
    const base = (fetchedCategories ?? []).map((cat) => ({
      ...cat,
      subcategorias: [...cat.subcategorias],
    }));

    const trimmedCat = selectedCategoryName.trim();
    if (trimmedCat) {
      let existingCat = base.find(
        (cat) => cat.nombre.toLowerCase() === trimmedCat.toLowerCase()
      );
      if (!existingCat) {
        existingCat = {
          id: selectedCategoryId || stableLocalId(trimmedCat.toLowerCase()),
          nombre: trimmedCat,
          subcategorias: [],
        };
        base.push(existingCat);
      }

      const trimmedSub = selectedSubcategoryName.trim();
      if (
        trimmedSub &&
        !existingCat.subcategorias.some(
          (sub) => sub.nombre.toLowerCase() === trimmedSub.toLowerCase()
        )
      ) {
        existingCat.subcategorias.push({
          id:
            selectedSubcategoryId ||
            stableLocalId(`${trimmedCat.toLowerCase()}:${trimmedSub.toLowerCase()}`),
          nombre: trimmedSub,
        });
      }
    }

    return base.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }, [
    fetchedCategories,
    selectedCategoryId,
    selectedCategoryName,
    selectedSubcategoryId,
    selectedSubcategoryName,
  ]);

  const selectedCategory =
    categories.find((category) => category.id === selectedCategoryId) ??
    categories.find(
      (category) =>
        selectedCategoryName.trim() !== '' &&
        category.nombre.toLowerCase() === selectedCategoryName.trim().toLowerCase()
    );

  const handleConfirmNewCategory = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      return;
    }
    const id = stableLocalId(trimmed.toLowerCase());
    setValue('categoryId', id, { shouldDirty: true });
    setValue('category', trimmed, { shouldDirty: true });
    setValue('line', trimmed, { shouldDirty: true });
    setValue('subcategoryId', 0, { shouldDirty: true });
    setValue('subcategory', '', { shouldDirty: true });
    setNewCategoryName('');
    setCreateCategoryOpen(false);
  };

  const handleConfirmNewSubcategory = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = newSubcategoryName.trim();
    if (!trimmed || !selectedCategory) {
      return;
    }
    const id = stableLocalId(
      `${selectedCategory.nombre.toLowerCase()}:${trimmed.toLowerCase()}`
    );
    setValue('subcategoryId', id, { shouldDirty: true });
    setValue('subcategory', trimmed, { shouldDirty: true });
    setNewSubcategoryName('');
    setCreateSubcategoryOpen(false);
  };

  return (
    <>
      <SectionCard
        icon={FileText}
        title="Identificación del producto"
        headerRight={
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500 dark:text-slate-400">Estado:</span>
            <Controller
              control={control}
              name="isActive"
              render={({ field }) => (
                <Switch
                  checked={field.value}
                  onCheckedChange={(value) => {
                    if (!value) {
                      setConfirmInactivateOpen(true);
                      return;
                    }
                    field.onChange(true);
                    void onToggleActive?.(true);
                  }}
                  aria-label="Activar o desactivar producto"
                />
              )}
            />
            <span className="text-xs font-medium text-gray-700 dark:text-slate-300">
              {watch('isActive') ? 'Activo' : 'Inactivo'}
            </span>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            label="Nombre del producto"
            required
            htmlFor="detail-product-name"
            error={formState.errors.name?.message}
          >
            <input
              id="detail-product-name"
              className={detailInputClassName}
              placeholder="Ej: Silla Sandy"
              {...register('name')}
            />
          </FormField>

          <FormField
            label="SKU / Código interno"
            required
            htmlFor="detail-product-sku"
            error={formState.errors.sku?.message}
          >
            <input
              id="detail-product-sku"
              className={detailInputClassName}
              placeholder="Ej: ALT-P-1042"
              {...register('sku')}
            />
          </FormField>

          <FormField
            label="Categoría"
            required
            error={formState.errors.categoryId?.message}
          >
            <Controller
              control={control}
              name="categoryId"
              render={({ field }) => (
                <Select
                  value={selectedCategory ? String(selectedCategory.id) : undefined}
                  onValueChange={(value) => {
                    if (value === CREATE_CATEGORY_VALUE) {
                      setCreateCategoryOpen(true);
                      return;
                    }
                    const id = Number(value);
                    const category = categories.find((item) => item.id === id);
                    field.onChange(id);
                    setValue('category', category?.nombre ?? '', {
                      shouldDirty: true,
                    });
                    setValue('line', category?.nombre ?? '', {
                      shouldDirty: true,
                    });
                    setValue('subcategoryId', 0, { shouldDirty: true });
                    setValue('subcategory', '', { shouldDirty: true });
                  }}
                  disabled={categoriesLoading}
                >
                  <SelectTrigger className="h-10 border-gray-200 dark:border-slate-800">
                    <SelectValue
                      placeholder={
                        categoriesLoading
                          ? 'Cargando categorías…'
                          : 'Selecciona una categoría'
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((category) => (
                      <SelectItem key={category.id} value={String(category.id)}>
                        {category.nombre}
                      </SelectItem>
                    ))}
                    {canManageTaxonomy && (
                      <>
                        <SelectSeparator />
                        <SelectItem value={CREATE_CATEGORY_VALUE}>
                          + Nueva categoría
                        </SelectItem>
                      </>
                    )}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>

          <FormField
            label="Subcategoría"
            error={formState.errors.subcategoryId?.message}
          >
            <Controller
              control={control}
              name="subcategoryId"
              render={({ field }) => {
                const selectedSub =
                  selectedCategory?.subcategorias.find(
                    (sub) => sub.id === field.value
                  ) ??
                  selectedCategory?.subcategorias.find(
                    (sub) =>
                      selectedSubcategoryName.trim() !== '' &&
                      sub.nombre.toLowerCase() ===
                        selectedSubcategoryName.trim().toLowerCase()
                  );

                return (
                  <Select
                    value={selectedSub ? String(selectedSub.id) : undefined}
                    onValueChange={(value) => {
                      if (value === CREATE_SUBCATEGORY_VALUE) {
                        setCreateSubcategoryOpen(true);
                        return;
                      }
                      const id = Number(value);
                      const subcategory = selectedCategory?.subcategorias.find(
                        (item) => item.id === id
                      );
                      field.onChange(id);
                      setValue('subcategory', subcategory?.nombre ?? '', {
                        shouldDirty: true,
                      });
                    }}
                    disabled={!selectedCategory}
                  >
                    <SelectTrigger className="h-10 border-gray-200 dark:border-slate-800">
                      <SelectValue
                        placeholder={
                          selectedCategory
                            ? 'Selecciona una subcategoría'
                            : 'Primero selecciona una categoría'
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {selectedCategory?.subcategorias.map((subcategory) => (
                        <SelectItem
                          key={subcategory.id}
                          value={String(subcategory.id)}
                        >
                          {subcategory.nombre}
                        </SelectItem>
                      ))}
                      {canManageTaxonomy && selectedCategory && (
                        <>
                          <SelectSeparator />
                          <SelectItem value={CREATE_SUBCATEGORY_VALUE}>
                            + Nueva subcategoría
                          </SelectItem>
                        </>
                      )}
                    </SelectContent>
                  </Select>
                );
              }}
            />
          </FormField>
        </div>
      </SectionCard>

      <Dialog
        open={confirmInactivateOpen}
        onOpenChange={setConfirmInactivateOpen}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Inactivar producto</DialogTitle>
            <DialogDescription>
              ¿Seguro que quieres inactivar este producto? Se inactivarán
              automáticamente todas sus variantes.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmInactivateOpen(false)}
              className="border-gray-300 text-gray-700 dark:text-slate-300"
            >
              Cancelar
            </Button>
            <Button
              onClick={() => {
                form.setValue('isActive', false, { shouldDirty: true });
                setConfirmInactivateOpen(false);
                void onToggleActive?.(false);
              }}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              Inactivar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={createCategoryOpen} onOpenChange={setCreateCategoryOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Nueva categoría</DialogTitle>
            <DialogDescription>
              Se aplicará a este producto y se guardará en la base de datos al
              confirmar los cambios.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmNewCategory} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="inline-new-category">Nombre de categoría</Label>
              <Input
                id="inline-new-category"
                placeholder="Ej: Sillas de Oficina"
                value={newCategoryName}
                onChange={(event) => setNewCategoryName(event.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateCategoryOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={!newCategoryName.trim()}>
                Usar categoría
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={createSubcategoryOpen}
        onOpenChange={setCreateSubcategoryOpen}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Nueva subcategoría</DialogTitle>
            <DialogDescription>
              Se agregará bajo{' '}
              <span className="font-medium text-foreground">
                {selectedCategory?.nombre ?? 'la categoría seleccionada'}
              </span>{' '}
              al guardar el producto.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmNewSubcategory} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="inline-new-subcategory">
                Nombre de subcategoría
              </Label>
              <Input
                id="inline-new-subcategory"
                placeholder="Ej: Ergonómicas"
                value={newSubcategoryName}
                onChange={(event) => setNewSubcategoryName(event.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateSubcategoryOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={!newSubcategoryName.trim()}>
                Usar subcategoría
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
