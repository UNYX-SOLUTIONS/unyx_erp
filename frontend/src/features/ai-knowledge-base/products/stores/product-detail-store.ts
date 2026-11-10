import { create } from 'zustand';
import type { ProductDetailTab } from '../types/product.types';

export type ProductDetailMode = 'create' | 'edit';

export interface OpenProductDetailOptions {
  tab?: ProductDetailTab;
  variantId?: string;
  createVariant?: boolean;
}

interface ProductDetailState {
  isOpen: boolean;
  mode: ProductDetailMode | null;
  productId: string | null;
  initialTab: ProductDetailTab;
  focusVariantId: string | null;
  createVariantRequest: number;
  open: (productId: string, options?: OpenProductDetailOptions) => void;
  openCreate: () => void;
  close: () => void;
}

export const useProductDetailStore = create<ProductDetailState>()((set) => ({
  isOpen: false,
  mode: null,
  productId: null,
  initialTab: 'general',
  focusVariantId: null,
  createVariantRequest: 0,
  open: (productId, options) =>
    set((state) => ({
      isOpen: true,
      mode: 'edit',
      productId,
      initialTab: options?.tab ?? 'general',
      focusVariantId: options?.variantId ?? null,
      createVariantRequest: options?.createVariant
        ? state.createVariantRequest + 1
        : 0,
    })),
  openCreate: () =>
    set({
      isOpen: true,
      mode: 'create',
      productId: null,
      initialTab: 'general',
      focusVariantId: null,
      createVariantRequest: 0,
    }),
  close: () =>
    set({
      isOpen: false,
      mode: null,
      productId: null,
      initialTab: 'general',
      focusVariantId: null,
      createVariantRequest: 0,
    }),
}));
