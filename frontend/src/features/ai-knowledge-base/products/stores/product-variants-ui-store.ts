import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface ProductVariantsUiState {
  showAnnulledByProduct: Record<string, boolean>;
  orderByProduct: Record<string, string[]>;
  toggleAnnulled: (productId: string) => void;
  setOrder: (productId: string, variantIds: string[]) => void;
}

export const useProductVariantsUiStore = create<ProductVariantsUiState>()(
  persist(
    (set) => ({
      showAnnulledByProduct: {},
      orderByProduct: {},
      toggleAnnulled: (productId) =>
        set((state) => ({
          showAnnulledByProduct: {
            ...state.showAnnulledByProduct,
            [productId]: !state.showAnnulledByProduct[productId],
          },
        })),
      setOrder: (productId, variantIds) =>
        set((state) => ({
          orderByProduct: {
            ...state.orderByProduct,
            [productId]: variantIds,
          },
        })),
    }),
    {
      name: 'unyx-product-variants-ui',
      partialize: (state) => ({
        showAnnulledByProduct: state.showAnnulledByProduct,
        orderByProduct: state.orderByProduct,
      }),
    }
  )
);

export function orderVariantsById<T extends { id: string }>(
  variants: T[],
  order?: string[]
): T[] {
  if (!order || order.length === 0) {
    return variants;
  }
  const rank = new Map(order.map((id, index) => [id, index]));
  return [...variants].sort((a, b) => {
    const rankA = rank.get(a.id);
    const rankB = rank.get(b.id);
    if (rankA === undefined && rankB === undefined) {
      return 0;
    }
    if (rankA === undefined) {
      return 1;
    }
    if (rankB === undefined) {
      return -1;
    }
    return rankA - rankB;
  });
}
