'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { RackLayoutPosition, RackMeta } from '../utils/rack-meta';

interface RackLayoutState {
  racks: Record<string, RackMeta>;
  upsertRack: (meta: RackMeta) => void;
  upsertRacks: (metas: RackMeta[]) => void;
  updateRack: (key: string, patch: Partial<RackMeta>) => void;
  updateLayout: (key: string, layout: Partial<RackLayoutPosition>) => void;
  removeRack: (key: string) => void;
  reset: () => void;
}

export const useRackLayoutStore = create<RackLayoutState>()(
  persist(
    (set) => ({
      racks: {},
      upsertRack: (meta) =>
        set((state) => ({
          racks: { ...state.racks, [meta.key]: meta },
        })),
      upsertRacks: (metas) =>
        set((state) => {
          const next = { ...state.racks };
          for (const meta of metas) {
            next[meta.key] = meta;
          }
          return { racks: next };
        }),
      updateRack: (key, patch) =>
        set((state) => {
          const current = state.racks[key];
          if (!current) {
            return state;
          }
          return {
            racks: {
              ...state.racks,
              [key]: { ...current, ...patch, key },
            },
          };
        }),
      updateLayout: (key, layout) =>
        set((state) => {
          const current = state.racks[key];
          if (!current) {
            return state;
          }
          return {
            racks: {
              ...state.racks,
              [key]: {
                ...current,
                layout: { ...current.layout, ...layout },
              },
            },
          };
        }),
      removeRack: (key) =>
        set((state) => {
          const next = { ...state.racks };
          delete next[key];
          return { racks: next };
        }),
      reset: () => set({ racks: {} }),
    }),
    { name: 'unyx-rack-layout-v1' }
  )
);
