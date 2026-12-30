import type { WarehouseLocationItem } from '../types/warehouse-location.types';

export type LocationFillState = 'STOCK' | 'EMPTY' | 'INACTIVE';

export interface RackLevelGroup {
  level: string;
  slots: WarehouseLocationItem[];
}

export interface RackGroup {
  key: string;
  warehouseCode: string;
  zone: string;
  rack: string;
  locations: WarehouseLocationItem[];
  levelGroups: RackLevelGroup[];
  units: number;
  variants: number;
  stocked: number;
}

export interface ZoneGroup {
  key: string;
  warehouseCode: string;
  warehouseCity: string;
  zone: string;
  racks: RackGroup[];
  otherLocations: WarehouseLocationItem[];
  locationsCount: number;
  units: number;
  stocked: number;
}

export function getLocationFillState(
  location: WarehouseLocationItem
): LocationFillState {
  if (location.status === 'INACTIVE') {
    return 'INACTIVE';
  }
  return location.physicalUnits > 0 ? 'STOCK' : 'EMPTY';
}

export function levelSortValue(location: WarehouseLocationItem): number {
  const direct = Number(location.level);
  if (Number.isFinite(direct) && String(location.level).trim() !== '') {
    return direct;
  }
  const match = location.code.match(/(\d+)$/);
  return match ? Number(match[1]) : 0;
}

function levelTextSortValue(level: string): number {
  const direct = Number(level);
  if (Number.isFinite(direct) && level.trim() !== '') {
    return direct;
  }
  const match = level.match(/(\d+)/);
  return match ? Number(match[1]) : 0;
}

export function buildRackLevelGroups(
  locations: WarehouseLocationItem[]
): RackLevelGroup[] {
  const levelMap = new Map<string, WarehouseLocationItem[]>();
  for (const location of locations) {
    const level = location.level?.trim() || '—';
    const entry = levelMap.get(level) ?? [];
    entry.push(location);
    levelMap.set(level, entry);
  }
  return Array.from(levelMap.entries())
    .map(([level, slots]) => ({
      level,
      slots: [...slots].sort((a, b) =>
        a.code.localeCompare(b.code, 'es', { numeric: true })
      ),
    }))
    .sort(
      (a, b) =>
        levelTextSortValue(b.level) - levelTextSortValue(a.level) ||
        b.level.localeCompare(a.level, 'es', { numeric: true })
    );
}

export function rackMetaKey(
  warehouseCode: string,
  zone: string,
  rack: string
): string {
  return `${warehouseCode}::${zone}::${rack}`;
}

export function groupLocationsByZone(
  locations: WarehouseLocationItem[]
): ZoneGroup[] {
  const groupMap = new Map<
    string,
    {
      warehouseCode: string;
      warehouseCity: string;
      zone: string;
      racks: Map<string, WarehouseLocationItem[]>;
      other: WarehouseLocationItem[];
    }
  >();

  for (const location of locations) {
    const zone = location.zone?.trim() || 'Sin zona';
    const warehouseCode = location.warehouseCode;
    const groupKey = `${warehouseCode}::${zone}`;
    let entry = groupMap.get(groupKey);
    if (!entry) {
      entry = {
        warehouseCode,
        warehouseCity: location.warehouseCity,
        zone,
        racks: new Map(),
        other: [],
      };
      groupMap.set(groupKey, entry);
    }
    if (location.type === 'RACK' && location.rack?.trim()) {
      const rack = location.rack.trim();
      const list = entry.racks.get(rack) ?? [];
      list.push(location);
      entry.racks.set(rack, list);
    } else {
      entry.other.push(location);
    }
  }

  const groups: ZoneGroup[] = [];
  for (const [groupKey, entry] of Array.from(groupMap.entries())) {
    const racks: RackGroup[] = Array.from(entry.racks.entries())
      .sort(([a], [b]) => a.localeCompare(b, 'es', { numeric: true }))
      .map(([rack, rackLocations]) => {
        const sorted = [...rackLocations].sort(
          (a, b) =>
            levelSortValue(b) - levelSortValue(a) ||
            a.code.localeCompare(b.code, 'es', { numeric: true })
        );
        return {
          key: rackMetaKey(entry.warehouseCode, entry.zone, rack),
          warehouseCode: entry.warehouseCode,
          zone: entry.zone,
          rack,
          locations: sorted,
          levelGroups: buildRackLevelGroups(sorted),
          units: sorted.reduce((sum, item) => sum + item.physicalUnits, 0),
          variants: sorted.reduce(
            (sum, item) => sum + item.storedVariants,
            0
          ),
          stocked: sorted.filter((item) => item.physicalUnits > 0).length,
        };
      });

    const otherLocations = [...entry.other].sort((a, b) =>
      a.code.localeCompare(b.code, 'es', { numeric: true })
    );
    const all = [...racks.flatMap((rack) => rack.locations), ...otherLocations];

    groups.push({
      key: groupKey,
      warehouseCode: entry.warehouseCode,
      warehouseCity: entry.warehouseCity,
      zone: entry.zone,
      racks,
      otherLocations,
      locationsCount: all.length,
      units: all.reduce((sum, item) => sum + item.physicalUnits, 0),
      stocked: all.filter((item) => item.physicalUnits > 0).length,
    });
  }

  return groups.sort(
    (a, b) =>
      a.warehouseCode.localeCompare(b.warehouseCode) ||
      a.zone.localeCompare(b.zone, 'es', { numeric: true })
  );
}

export function findRackByKey(
  racks: RackGroup[],
  key: string | null
): RackGroup | null {
  if (!key) {
    return null;
  }
  return racks.find((rack) => rack.key === key) ?? null;
}
