// frontend/src/features/warehouse/locations/utils/location-warehouse-match.ts

export function locationMatchesWarehouse(
  location: { warehouseId?: string; warehouseCode: string },
  warehouse: { id: string; code: string }
): boolean {
  if (location.warehouseId) {
    return location.warehouseId === warehouse.id;
  }
  return (
    location.warehouseCode.trim().toUpperCase() ===
    warehouse.code.trim().toUpperCase()
  );
}
