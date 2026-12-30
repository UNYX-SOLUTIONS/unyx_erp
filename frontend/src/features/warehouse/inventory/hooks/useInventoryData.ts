// frontend/src/features/warehouse/inventory/hooks/useInventoryData.ts

'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuthStore } from '@/features/auth/stores/auth-store';
import { warehouseOpsApi } from '@/features/warehouse/api/warehouse-ops-api';
import { useLocationStore } from '@/features/warehouse/locations/stores/location-store';
import { useWarehouses } from '@/features/warehouses/hooks/useWarehouses';
import { getApiErrorMessage } from '@/lib/utils';
import { fetchInventoryProducts } from '../api/inventory-api';
import type {
  InventoryLocalReservation,
  InventoryMovement,
  InventoryVariant,
  WarehouseAllocation,
} from '../types/inventory.types';

export function useInventoryProducts() {
  return useQuery({
    queryKey: ['inventory', 'products'],
    queryFn: fetchInventoryProducts,
    staleTime: 30_000,
  });
}

export function useInventoryWarehouses() {
  const query = useWarehouses({ page: 1, limit: 100, status: 'ACTIVE' });
  const warehouses = query.data?.data.items ?? [];
  const defaultWarehouse =
    warehouses.find((warehouse) => warehouse.isDefault) ?? warehouses[0] ?? null;
  return { ...query, warehouses, defaultWarehouse };
}

export function useInventoryLocalState() {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const [distributions, setDistributions] = useState<
    Record<string, Record<string, number>>
  >({});
  const [unavailable, setUnavailable] = useState<
    Record<string, Record<string, number>>
  >({});
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [dbReservations, setDbReservations] = useState<InventoryLocalReservation[]>([]);

  const syncFromServer = useCallback(async () => {
    try {
      const state = await warehouseOpsApi.getInventoryState();
      setDistributions(state.distributions);
      setUnavailable(state.unavailable ?? {});
      setMovements(state.movements);
      setDbReservations(state.reservations);
    } catch {
      // Mantiene el último estado conocido si hay error momentáneo de red.
    }
  }, []);

  const reloadReservations = useCallback(() => {
    void syncFromServer();
  }, [syncFromServer]);

  useEffect(() => {
    void syncFromServer();

    const handleFocus = () => reloadReservations();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        reloadReservations();
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [reloadReservations, syncFromServer]);

  const reservations = dbReservations;

  const responsible =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() ||
    user?.email ||
    'Usuario';

  const saveDistribution = (
    variant: InventoryVariant,
    allocations: WarehouseAllocation[],
    note = ''
  ) => {
    const map: Record<string, number> = {};
    for (const allocation of allocations) {
      if (allocation.quantity > 0) {
        map[allocation.warehouseId] = allocation.quantity;
      }
    }

    setDistributions((current) => ({
      ...current,
      [variant.id]: map,
      [variant.sku]: map,
    }));

    const tempMovement: InventoryMovement = {
      id: `mov-temp-${Date.now()}`,
      variantId: variant.id,
      variantSku: variant.sku,
      type: 'LOCATION_UPDATE',
      reference: note || `Distribución ${variant.sku}`,
      quantity: allocations.reduce((sum, allocation) => sum + allocation.quantity, 0),
      warehouseId:
        allocations.length === 1 ? (allocations[0]?.warehouseId ?? null) : null,
      responsible,
      createdAt: new Date().toISOString(),
    };
    setMovements((current) => [tempMovement, ...current]);

    void warehouseOpsApi
      .saveDistribution(variant.sku, {
        variantId: variant.id,
        productName: variant.name,
        note,
        allocations,
      })
      .then((serverState) => {
        setDistributions(serverState.distributions);
        setUnavailable(serverState.unavailable ?? {});
        setMovements(serverState.movements);
        setDbReservations(serverState.reservations);
        void queryClient.invalidateQueries({ queryKey: ['inventory', 'products'] });
        void queryClient.invalidateQueries({ queryKey: ['products'] });
        void queryClient.invalidateQueries({ queryKey: ['product'] });
        void useLocationStore.getState().fetchLocations(true).catch(() => undefined);
      })
      .catch((error) => {
        toast.error(
          getApiErrorMessage(error, 'No se pudo guardar la distribución en base de datos.')
        );
      });
  };

  const reservedBySku = useMemo(() => {
    const map: Record<string, number> = {};
    for (const reservation of reservations) {
      const sku = reservation.variantSku.trim();
      if (!sku) continue;
      const upper = sku.toUpperCase();
      map[sku] = (map[sku] ?? 0) + reservation.reservedQuantity;
      if (upper !== sku) {
        map[upper] = (map[upper] ?? 0) + reservation.reservedQuantity;
      }
    }
    return map;
  }, [reservations]);

  const registerMovement = (
    input: Omit<InventoryMovement, 'id' | 'responsible' | 'createdAt'> & {
      responsible?: string;
    }
  ): InventoryMovement => {
    const tempId = `mov-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const optimistic: InventoryMovement = {
      ...input,
      id: tempId,
      responsible: input.responsible || responsible,
      createdAt: new Date().toISOString(),
    };
    setMovements((current) => [optimistic, ...current]);

    void warehouseOpsApi
      .createMovement(input)
      .then((created) => {
        setMovements((current) =>
          current.map((item) => (item.id === tempId ? created : item))
        );
        if (created.contificoSync?.synced) {
          toast.success('Movimiento sincronizado con Contífico', {
            description: created.contificoSync.externalCode
              ? `Código Contífico: ${created.contificoSync.externalCode}`
              : undefined,
          });
        } else if (created.contificoSync && !created.contificoSync.synced) {
          toast.warning('Guardado en ERP (pendiente en Contífico)', {
            description: created.contificoSync.message,
          });
        }
        void syncFromServer();
        void queryClient.invalidateQueries({ queryKey: ['inventory', 'products'] });
        void queryClient.invalidateQueries({ queryKey: ['products'] });
        void queryClient.invalidateQueries({ queryKey: ['product'] });
        void useLocationStore.getState().fetchLocations(true).catch(() => undefined);
      })
      .catch((error) => {
        setMovements((current) => current.filter((item) => item.id !== tempId));
        toast.error(
          getApiErrorMessage(error, 'No se pudo registrar el movimiento en base de datos.')
        );
      });

    return optimistic;
  };

  const authorizedBySku = useMemo(() => {
    const map: Record<string, number> = {};
    for (const reservation of reservations) {
      map[reservation.variantSku] =
        (map[reservation.variantSku] ?? 0) + reservation.authorizedQuantity;
    }
    return map;
  }, [reservations]);

  return {
    distributions,
    unavailable,
    movements,
    reservations,
    reservedBySku,
    authorizedBySku,
    saveDistribution,
    registerMovement,
    reloadReservations,
  };
}
