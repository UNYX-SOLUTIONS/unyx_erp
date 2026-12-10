import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface InventoryVariantsUiState {
  orderByProduct: Record<string, string[]>;
  setOrder: (productId: string, variantIds: string[]) => void;
}

export const useInventoryVariantsUiStore = create<InventoryVariantsUiState>()(
  persist(
    (set) => ({
      orderByProduct: {},
      setOrder: (productId, variantIds) =>
        set((state) => ({
          orderByProduct: {
            ...state.orderByProduct,
            [productId]: variantIds,
          },
        })),
    }),
    {
      name: 'unyx-inventory-variants-ui',
      partialize: (state) => ({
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
