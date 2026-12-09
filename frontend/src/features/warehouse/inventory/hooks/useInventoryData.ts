// frontend/src/features/warehouse/inventory/hooks/useInventoryData.ts

'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/features/auth/stores/auth-store';
import { useWarehouses } from '@/features/warehouses/hooks/useWarehouses';
import { fetchInventoryProducts } from '../api/inventory-api';
import type {
  InventoryLocalReservation,
  InventoryMovement,
  InventoryVariant,
  WarehouseAllocation,
} from '../types/inventory.types';
import {
  appendMovement,
  readDistributions,
  readLocalReservations,
  readMovements,
  writeDistribution,
} from '../utils/inventory-local';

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
  const user = useAuthStore((state) => state.user);
  const [distributions, setDistributions] = useState<
    Record<string, Record<string, number>>
  >({});
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [reservations, setReservations] = useState<InventoryLocalReservation[]>([]);

  const reloadReservations = () => {
    setReservations(readLocalReservations());
  };

  useEffect(() => {
    setDistributions(readDistributions());
    setMovements(readMovements());
    reloadReservations();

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
  }, []);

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
    writeDistribution(variant.id, map);
    setDistributions((current) => ({ ...current, [variant.id]: map }));

    const movement: InventoryMovement = {
      id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      variantId: variant.id,
      variantSku: variant.sku,
      type: 'LOCATION_UPDATE',
      reference: note || `Distribución ${variant.sku}`,
      quantity: allocations.reduce((sum, allocation) => sum + allocation.quantity, 0),
      warehouseId:
        allocations.length === 1 ? allocations[0]?.warehouseId ?? null : null,
      responsible,
      createdAt: new Date().toISOString(),
    };
    const nextMovements = appendMovement(movement);
    setMovements(nextMovements);
  };

  const reservedBySku = useMemo(() => {
    const map: Record<string, number> = {};
    for (const reservation of reservations) {
      map[reservation.variantSku] =
        (map[reservation.variantSku] ?? 0) + reservation.reservedQuantity;
    }
    return map;
  }, [reservations]);

  const registerMovement = (
    input: Omit<InventoryMovement, 'id' | 'responsible' | 'createdAt'> & {
      responsible?: string;
    }
  ): InventoryMovement => {
    const movement: InventoryMovement = {
      ...input,
      id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      responsible: input.responsible || responsible,
      createdAt: new Date().toISOString(),
    };
    const next = appendMovement(movement);
    setMovements(next);
    return movement;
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
    movements,
    reservations,
    reservedBySku,
    authorizedBySku,
    saveDistribution,
    registerMovement,
    reloadReservations,
  };
}
