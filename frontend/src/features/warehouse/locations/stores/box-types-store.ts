'use client';

import { create } from 'zustand';
import { warehouseOpsApi } from '@/features/warehouse/api/warehouse-ops-api';
import type {
  BoxType,
  BoxTypeInput,
} from '../types/warehouse-location.types';

interface BoxTypesState {
  items: BoxType[];
  isLoading: boolean;
  loaded: boolean;
  fetchBoxTypes: (force?: boolean) => Promise<void>;
  createBoxType: (input: BoxTypeInput) => Promise<BoxType>;
  updateBoxType: (id: string, input: Partial<BoxTypeInput>) => Promise<BoxType>;
  deleteBoxType: (id: string) => Promise<void>;
  reset: () => void;
}

export const useBoxTypesStore = create<BoxTypesState>()((set, get) => ({
  items: [],
  isLoading: false,
  loaded: false,
  fetchBoxTypes: async (force = false) => {
    if (get().isLoading || (get().loaded && !force)) {
      return;
    }
    set({ isLoading: true });
    try {
      const items = await warehouseOpsApi.listBoxTypes();
      set({ items, loaded: true });
    } finally {
      set({ isLoading: false });
    }
  },
  createBoxType: async (input) => {
    const created = await warehouseOpsApi.createBoxType(input);
    set((state) => ({ items: [...state.items, created], loaded: true }));
    return created;
  },
  updateBoxType: async (id, input) => {
    const updated = await warehouseOpsApi.updateBoxType(id, input);
    set((state) => ({
      items: state.items.map((item) => (item.id === id ? updated : item)),
    }));
    return updated;
  },
  deleteBoxType: async (id) => {
    await warehouseOpsApi.deleteBoxType(id);
    set((state) => ({
      items: state.items.filter((item) => item.id !== id),
    }));
  },
  reset: () => set({ items: [], isLoading: false, loaded: false }),
}));
