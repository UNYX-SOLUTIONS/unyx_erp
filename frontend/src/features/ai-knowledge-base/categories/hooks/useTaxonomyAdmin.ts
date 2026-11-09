'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { toast } from 'sonner';
import type { ApiResponse } from '@/types/api-types';
import {
  createCategory,
  createSubcategory,
  deleteCategory,
  deleteSubcategory,
  listCategoriesAdmin,
  updateCategory,
  updateSubcategory,
} from '../../products/api/products.api';
import type {
  CategoryDto,
  CreateTaxonomyCategoryPayload,
  CreateTaxonomySubcategoryPayload,
  TaxonomyCategoryDto,
  TaxonomySubcategoryDto,
  UpdateTaxonomyCategoryPayload,
  UpdateTaxonomySubcategoryPayload,
} from '../../products/types/product.types';

export function taxonomyErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { message?: string; error?: { message?: string } }
      | undefined;
    return (
      data?.message ??
      data?.error?.message ??
      error.message ??
      'No se pudo completar la operación.'
    );
  }
  return error instanceof Error
    ? error.message
    : 'No se pudo completar la operación.';
}

function addCategoryToVisibleCache(
  queryClient: ReturnType<typeof useQueryClient>,
  category: TaxonomyCategoryDto
): void {
  queryClient.setQueryData<ApiResponse<CategoryDto[]>>(
    ['altosa-categories'],
    (current) => {
      if (!current) {
        return current;
      }
      return {
        ...current,
        data: [
          ...current.data,
          {
            id: category.id,
            nombre: category.nombre,
            subcategorias: category.subcategorias.map((subcategory) => ({
              id: subcategory.id,
              nombre: subcategory.nombre,
            })),
          },
        ],
      };
    }
  );
}

function addSubcategoryToVisibleCache(
  queryClient: ReturnType<typeof useQueryClient>,
  subcategory: TaxonomySubcategoryDto
): void {
  queryClient.setQueryData<ApiResponse<CategoryDto[]>>(
    ['altosa-categories'],
    (current) => {
      if (!current) {
        return current;
      }
      return {
        ...current,
        data: current.data.map((category) =>
          category.id === subcategory.idCategoria
            ? {
                ...category,
                subcategorias: [
                  ...category.subcategorias,
                  { id: subcategory.id, nombre: subcategory.nombre },
                ],
              }
            : category
        ),
      };
    }
  );
}

function invalidateTaxonomy(queryClient: ReturnType<typeof useQueryClient>): void {
  void queryClient.invalidateQueries({ queryKey: ['altosa-categories-admin'] });
  void queryClient.invalidateQueries({ queryKey: ['altosa-categories'] });
  void queryClient.invalidateQueries({
    queryKey: ['products'],
    refetchType: 'none',
  });
  void queryClient.invalidateQueries({
    queryKey: ['product'],
    refetchType: 'none',
  });
}

export function useCategoriesAdmin() {
  const query = useQuery({
    queryKey: ['altosa-categories-admin'],
    queryFn: listCategoriesAdmin,
    staleTime: 30_000,
  });

  return { ...query, data: query.data?.data };
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateTaxonomyCategoryPayload) => createCategory(payload),
    onSuccess: (response) => {
      addCategoryToVisibleCache(queryClient, response.data);
      invalidateTaxonomy(queryClient);
      toast.success('Categoría creada');
    },
  });
}

export function useUpdateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number;
      payload: UpdateTaxonomyCategoryPayload;
    }) => updateCategory(id, payload),
    onSuccess: () => {
      invalidateTaxonomy(queryClient);
    },
  });
}

export function useDeleteCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteCategory(id),
    onSuccess: () => {
      invalidateTaxonomy(queryClient);
      toast.success('Categoría eliminada');
    },
  });
}

export function useCreateSubcategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateTaxonomySubcategoryPayload) =>
      createSubcategory(payload),
    onSuccess: (response) => {
      addSubcategoryToVisibleCache(queryClient, response.data);
      invalidateTaxonomy(queryClient);
      toast.success('Subcategoría creada');
    },
  });
}

export function useUpdateSubcategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number;
      payload: UpdateTaxonomySubcategoryPayload;
    }) => updateSubcategory(id, payload),
    onSuccess: () => {
      invalidateTaxonomy(queryClient);
    },
  });
}

export function useDeleteSubcategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteSubcategory(id),
    onSuccess: () => {
      invalidateTaxonomy(queryClient);
      toast.success('Subcategoría eliminada');
    },
  });
}
