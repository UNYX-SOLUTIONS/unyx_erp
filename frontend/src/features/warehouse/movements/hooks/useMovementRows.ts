// frontend/src/features/warehouse/movements/hooks/useMovementRows.ts

'use client';

import { useMemo } from 'react';
import {
  useInventoryLocalState,
  useInventoryProducts,
  useInventoryWarehouses,
} from '@/features/warehouse/inventory/hooks/useInventoryData';
import { buildMovementRows } from '../utils/movements-local';

export function useMovementRows() {
  const productsQuery = useInventoryProducts();
  const { warehouses, defaultWarehouse } = useInventoryWarehouses();
  const local = useInventoryLocalState();
  const products = useMemo(
    () => productsQuery.data ?? [],
    [productsQuery.data]
  );

  const rows = useMemo(
    () =>
      buildMovementRows({
        products,
        warehouses,
        defaultWarehouseId: defaultWarehouse?.id ?? null,
        distributions: local.distributions,
        reservations: local.reservations,
        movements: local.movements,
        reservedBySku: local.reservedBySku,
      }),
    [
      defaultWarehouse?.id,
      local.distributions,
      local.movements,
      local.reservations,
      local.reservedBySku,
      products,
      warehouses,
    ]
  );

  const summary = useMemo(() => {
    return {
      total: rows.length,
      ingress: rows.filter((row) => row.kind === 'IN').length,
      egress: rows.filter((row) => row.kind === 'OUT').length,
      adjustments: rows.filter((row) => row.kind === 'ADJUSTMENT').length,
    };
  }, [rows]);

  const refetch = async () => {
    local.reloadReservations();
    return productsQuery.refetch();
  };

  return {
    rows,
    summary,
    warehouses,
    products,
    distributions: local.distributions,
    unavailable: local.unavailable,
    defaultWarehouseId: defaultWarehouse?.id ?? null,
    reservedBySku: local.reservedBySku,
    registerMovement: local.registerMovement,
    movements: local.movements,
    isLoading: productsQuery.isLoading,
    isError: productsQuery.isError,
    refetch,
    reloadReservations: local.reloadReservations,
  };
}
