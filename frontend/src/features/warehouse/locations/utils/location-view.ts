import type { WarehouseLocationItem } from '../types/warehouse-location.types';

export type LocationFillState = 'STOCK' | 'EMPTY' | 'INACTIVE';

export interface RackGroup {
  key: string;
  zone: string;
  rack: string;
  locations: WarehouseLocationItem[];
  units: number;
  variants: number;
  stocked: number;
}

export interface ZoneGroup {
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

export function groupLocationsByZone(
  locations: WarehouseLocationItem[]
): ZoneGroup[] {
  const zoneMap = new Map<
    string,
    {
      racks: Map<string, WarehouseLocationItem[]>;
      other: WarehouseLocationItem[];
    }
  >();

  for (const location of locations) {
    const zone = location.zone?.trim() || 'Sin zona';
    let entry = zoneMap.get(zone);
    if (!entry) {
      entry = { racks: new Map(), other: [] };
      zoneMap.set(zone, entry);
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
  for (const [zone, entry] of Array.from(zoneMap.entries())) {
    const racks: RackGroup[] = Array.from(entry.racks.entries())
      .sort(([a], [b]) => a.localeCompare(b, 'es', { numeric: true }))
      .map(([rack, rackLocations]) => {
        const sorted = [...rackLocations].sort(
          (a, b) =>
            levelSortValue(b) - levelSortValue(a) ||
            a.code.localeCompare(b.code, 'es', { numeric: true })
        );
        return {
          key: `${zone}::${rack}`,
          zone,
          rack,
          locations: sorted,
          units: sorted.reduce((sum, item) => sum + item.physicalUnits, 0),
          variants: sorted.reduce((sum, item) => sum + item.storedVariants, 0),
          stocked: sorted.filter((item) => item.physicalUnits > 0).length,
        };
      });

    const otherLocations = [...entry.other].sort((a, b) =>
      a.code.localeCompare(b.code, 'es', { numeric: true })
    );
    const all = [...racks.flatMap((rack) => rack.locations), ...otherLocations];

    groups.push({
      zone,
      racks,
      otherLocations,
      locationsCount: all.length,
      units: all.reduce((sum, item) => sum + item.physicalUnits, 0),
      stocked: all.filter((item) => item.physicalUnits > 0).length,
    });
  }

  return groups.sort((a, b) =>
    a.zone.localeCompare(b.zone, 'es', { numeric: true })
  );
}

export function findRackGroup(
  groups: ZoneGroup[],
  selection: { zone: string; rack: string } | null
): RackGroup | null {
  if (!selection) {
    return null;
  }
  return (
    groups
      .find((group) => group.zone === selection.zone)
      ?.racks.find((rack) => rack.rack === selection.rack) ?? null
  );
}
