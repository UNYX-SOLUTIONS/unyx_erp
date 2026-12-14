// frontend/src/features/warehouse/locations/utils/location-inventory.ts

import type { WarehouseLocationItem } from '../types/warehouse-location.types';

export interface LocationInventoryTotals {
  physical: number;
  reserved: number;
  unavailable: number;
  available: number;
}

export function getLocationTotals(
  location: WarehouseLocationItem
): LocationInventoryTotals {
  if (location.products.length === 0) {
    return {
      physical: location.physicalUnits,
      reserved: 0,
      unavailable: 0,
      available: location.physicalUnits,
    };
  }
  return location.products.reduce(
    (totals, product) => ({
      physical: totals.physical + product.physical,
      reserved: totals.reserved + product.reserved,
      unavailable: totals.unavailable + product.unavailable,
      available: totals.available + product.available,
    }),
    { physical: 0, reserved: 0, unavailable: 0, available: 0 }
  );
}

export function hasBlockingStockForDeactivation(
  location: WarehouseLocationItem
): boolean {
  const totals = getLocationTotals(location);
  return totals.physical > 0 || totals.reserved > 0;
}
