// frontend/src/features/warehouse/inventory/utils/inventory-locations.ts

const LOCATIONS_PREFIX = 'unyx:inventory-locations:';

type WarehouseLocationMap = Record<string, Record<string, number>>;

export function readLocationAllocations(
  variantId: string
): WarehouseLocationMap {
  if (typeof window === 'undefined') {
    return {};
  }
  try {
    const raw = window.sessionStorage.getItem(`${LOCATIONS_PREFIX}${variantId}`);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as WarehouseLocationMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function writeLocationAllocations(
  variantId: string,
  allocations: WarehouseLocationMap
): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.setItem(
      `${LOCATIONS_PREFIX}${variantId}`,
      JSON.stringify(allocations)
    );
  } catch {
    // La distribución física es local; best-effort.
  }
}

export function getWarehouseLocations(
  variantId: string,
  warehouseId: string,
  warehouseCode: string,
  totalPhysical: number
): Record<string, number> {
  const all = readLocationAllocations(variantId);
  const saved = all[warehouseId];
  const fallback = {
    [`${warehouseCode}-01`]: Math.max(0, totalPhysical),
    [`${warehouseCode}-02`]: 0,
  };
  const locations = saved && Object.keys(saved).length > 0 ? { ...saved } : fallback;
  const codes = Object.keys(locations);
  if (codes.length < 2) {
    const nextCode = `${warehouseCode}-0${codes.length + 1}`;
    locations[nextCode] = 0;
  }
  return locations;
}

export function saveWarehouseLocations(
  variantId: string,
  warehouseId: string,
  locations: Record<string, number>
): void {
  const all = readLocationAllocations(variantId);
  writeLocationAllocations(variantId, { ...all, [warehouseId]: locations });
}

export const LOCATION_DESCRIPTIONS: Record<string, string> = {
  '01': 'Pasillo A01 · Rack 02 · Nivel 01',
  '02': 'Pasillo A02 · Rack 01 · Nivel 02',
};
