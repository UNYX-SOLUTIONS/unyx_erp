// frontend/src/features/warehouse/locations/stores/location-store.ts

import { create } from 'zustand';
import { warehouseOpsApi } from '@/features/warehouse/api/warehouse-ops-api';
import type {
  LocationType,
  WarehouseLocationItem,
} from '../types/warehouse-location.types';

interface LocationPayload {
  warehouseId?: string;
  warehouseCode: string;
  warehouseCity: string;
  type: LocationType;
  zone: string;
  rack: string;
  level: string;
  code: string;
  name: string;
  observations: string;
}

interface LocationStoreState {
  locations: WarehouseLocationItem[];
  isLoading: boolean;
  loaded: boolean;
  fetchLocations: (force?: boolean) => Promise<void>;
  addLocation: (input: LocationPayload) => Promise<WarehouseLocationItem>;
  updateLocation: (id: string, input: LocationPayload) => Promise<WarehouseLocationItem>;
  deactivateLocation: (id: string, reason: string) => Promise<WarehouseLocationItem>;
  reactivateLocation: (id: string, reason: string) => Promise<WarehouseLocationItem>;
  assignVariantToLocations: (
    variantSku: string,
    payload: {
      warehouseId: string;
      productName?: string;
      note?: string;
      locations: Array<{ locationId: string; quantity: number }>;
    }
  ) => Promise<void>;
  reset: () => void;
}

export const useLocationStore = create<LocationStoreState>()((set, get) => ({
  locations: [],
  isLoading: false,
  loaded: false,
  fetchLocations: async (force = false) => {
    if (get().isLoading || (get().loaded && !force)) {
      return;
    }
    set({ isLoading: true });
    try {
      const locations = await warehouseOpsApi.listLocations();
      set({ locations, loaded: true });
    } finally {
      set({ isLoading: false });
    }
  },
  addLocation: async (input) => {
    const created = await warehouseOpsApi.createLocation(input);
    set((state) => ({ locations: [created, ...state.locations], loaded: true }));
    return created;
  },
  updateLocation: async (id, input) => {
    const updated = await warehouseOpsApi.updateLocation(id, input);
    set((state) => ({
      locations: state.locations.map((loc) => (loc.id === id ? updated : loc)),
    }));
    return updated;
  },
  deactivateLocation: async (id, reason) => {
    const updated = await warehouseOpsApi.deactivateLocation(id, reason);
    set((state) => ({
      locations: state.locations.map((loc) => (loc.id === id ? updated : loc)),
    }));
    return updated;
  },
  reactivateLocation: async (id, reason) => {
    const updated = await warehouseOpsApi.reactivateLocation(id, reason);
    set((state) => ({
      locations: state.locations.map((loc) => (loc.id === id ? updated : loc)),
    }));
    return updated;
  },
  assignVariantToLocations: async (variantSku, payload) => {
    await warehouseOpsApi.saveLocationsDistribution(variantSku, payload);
    const locations = await warehouseOpsApi.listLocations();
    set({ locations, loaded: true });
  },
  reset: () => set({ locations: [], isLoading: false, loaded: false }),
}));
