// frontend/src/features/warehouse/preparation/hooks/usePreparationOrders.ts

'use client';

import { useEffect, useState } from 'react';
import { useInventoryWarehouses } from '@/features/warehouse/inventory/hooks/useInventoryData';
import type { PreparationOrder } from '../types/preparation.types';
import {
  readPreparationLocalState,
  readPreparationOrders,
  writePreparationLocalState,
} from '../utils/preparation-local';

export function usePreparationOrders() {
  const { warehouses, defaultWarehouse } = useInventoryWarehouses();
  const [, setVersion] = useState(0);

  useEffect(() => {
    const reload = () => setVersion((current) => current + 1);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        reload();
      }
    };
    window.addEventListener('focus', reload);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', reload);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const orders = readPreparationOrders(warehouses, defaultWarehouse);

  const assignResponsible = (
    order: PreparationOrder,
    user: { id: string; name: string } | null
  ) => {
    const current = readPreparationLocalState();
    const next = {
      ...current,
      [order.id]: {
        ...current[order.id],
        responsibleId: user?.id ?? null,
        responsibleName: user?.name ?? null,
      },
    };
    writePreparationLocalState(next);
    setVersion((value) => value + 1);
  };

  const reload = () => setVersion((value) => value + 1);

  return {
    warehouses,
    defaultWarehouse,
    orders,
    assignResponsible,
    reload,
  };
}
