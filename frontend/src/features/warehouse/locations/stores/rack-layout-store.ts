'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { warehouseOpsApi } from '@/features/warehouse/api/warehouse-ops-api';
import type { RackLayoutPosition, RackMeta } from '../utils/rack-meta';

interface RackLayoutState {
  racks: Record<string, RackMeta>;
  synced: boolean;
  upsertRack: (meta: RackMeta) => void;
  upsertRacks: (metas: RackMeta[]) => void;
  updateRack: (key: string, patch: Partial<RackMeta>) => void;
  updateLayout: (key: string, layout: Partial<RackLayoutPosition>) => void;
  removeRack: (key: string) => void;
  fetchLayout: () => Promise<void>;
  saveLayout: (
    warehouseCode: string,
    metas: RackMeta[]
  ) => Promise<Record<string, RackMeta>>;
  reset: () => void;
}

export const useRackLayoutStore = create<RackLayoutState>()(
  persist(
    (set, get) => ({
      racks: {},
      synced: false,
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
      fetchLayout: async () => {
        const remote = await warehouseOpsApi.getWarehouseLayout();
        const remoteRacks = remote.racks ?? {};
        const local = get().racks;

        if (
          Object.keys(remoteRacks).length === 0 &&
          Object.keys(local).length > 0
        ) {
          const grouped = new Map<string, RackMeta[]>();
          for (const meta of Object.values(local)) {
            if (!meta?.warehouseCode) continue;
            const list = grouped.get(meta.warehouseCode) ?? [];
            list.push(meta);
            grouped.set(meta.warehouseCode, list);
          }
          if (grouped.size > 0) {
            try {
              for (const [warehouseCode, metas] of Array.from(grouped.entries())) {
                await warehouseOpsApi.saveWarehouseLayout({
                  warehouseCode,
                  racks: metas,
                });
              }
              set({ synced: true });
              return;
            } catch {
              // Si falla la migración del layout local, conservamos el caché.
            }
          }
        }

        set({ racks: remoteRacks, synced: true });
      },
      saveLayout: async (warehouseCode, metas) => {
        const remote = await warehouseOpsApi.saveWarehouseLayout({
          warehouseCode,
          racks: metas,
        });
        set((state) => ({
          racks: { ...state.racks, ...remote.racks },
          synced: true,
        }));
        return remote.racks;
      },
      reset: () => set({ racks: {}, synced: false }),
    }),
    {
      name: 'unyx-rack-layout-v1',
      partialize: (state) => ({ racks: state.racks }) as RackLayoutState,
    }
  )
);
