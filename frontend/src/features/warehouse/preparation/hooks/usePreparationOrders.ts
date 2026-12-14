// frontend/src/features/warehouse/preparation/hooks/usePreparationOrders.ts

'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { warehouseOpsApi } from '@/features/warehouse/api/warehouse-ops-api';
import { useInventoryWarehouses } from '@/features/warehouse/inventory/hooks/useInventoryData';
import { getApiErrorMessage } from '@/lib/utils';
import type { PreparationOrder } from '../types/preparation.types';
import { readPreparationOrders } from '../utils/preparation-local';

export function usePreparationOrders() {
  const { warehouses, defaultWarehouse } = useInventoryWarehouses();
  const [orders, setOrders] = useState<PreparationOrder[]>([]);

  const loadOrders = useCallback(async () => {
    try {
      const serverOrders = await warehouseOpsApi.listPickingOrders();
      const sessionOrders = readPreparationOrders(warehouses, defaultWarehouse);
      const existingCodes = new Set(serverOrders.map((o) => o.code));
      const missing = sessionOrders.filter((o) => !existingCodes.has(o.code));

      if (missing.length > 0) {
        const synced = await warehouseOpsApi.syncPickingOrders(missing);
        setOrders(synced);
      } else {
        setOrders(serverOrders);
      }
    } catch {
      setOrders(readPreparationOrders(warehouses, defaultWarehouse));
    }
  }, [defaultWarehouse, warehouses]);

  useEffect(() => {
    void loadOrders();
    const handleFocus = () => void loadOrders();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadOrders();
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [loadOrders]);

  const assignResponsible = (
    order: PreparationOrder,
    user: { id: string; name: string } | null
  ) => {
    setOrders((current) =>
      current.map((item) =>
        item.id === order.id
          ? {
              ...item,
              responsibleId: user?.id ?? null,
              responsibleName: user?.name ?? null,
            }
          : item
      )
    );

    void warehouseOpsApi
      .assignPicking(order.id, {
        responsibleId: user?.id ?? null,
        responsibleName: user?.name ?? null,
      })
      .then((updated) => {
        setOrders((current) =>
          current.map((item) => (item.id === order.id ? updated : item))
        );
      })
      .catch((error) => {
        toast.error(
          getApiErrorMessage(error, 'No se pudo asignar el responsable del picking.')
        );
      });
  };

  const reload = () => {
    void loadOrders();
  };

  return {
    warehouses,
    defaultWarehouse,
    orders,
    assignResponsible,
    reload,
  };
}
