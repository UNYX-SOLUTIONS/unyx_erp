import type { WarehouseLocationItem } from '../types/warehouse-location.types';
import type { RackGroup } from './location-view';

export { rackMetaKey } from './location-view';

export const FLOOR_WIDTH_M = 24;
export const FLOOR_DEPTH_M = 14;

export interface RackLevelMeta {
  level: string;
  height: number;
  maxWeight: number;
  occupancyLimit: number;
  slots: number;
}

export interface RackLayoutPosition {
  x: number;
  y: number;
  rotation: number;
}

export interface RackMeta {
  key: string;
  warehouseCode: string;
  zone: string;
  rack: string;
  name: string;
  observations: string;
  status: 'ACTIVE' | 'INACTIVE';
  width: number;
  depth: number;
  levels: RackLevelMeta[];
  layout: RackLayoutPosition;
}

export function pad2(value: string): string {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return value.trim() || '01';
  }
  return String(Math.trunc(numeric)).padStart(2, '0');
}

export function normalizeRackCode(value: string): string {
  const trimmed = value.trim().toUpperCase();
  return /^R\d+$/.test(trimmed) ? trimmed.slice(1) : trimmed;
}

export function formatRackLabel(rack: string): string {
  const trimmed = rack.trim();
  if (!trimmed) {
    return 'Rack';
  }
  const stripped = trimmed.replace(/^R/i, '');
  if (/^\d+$/.test(stripped)) {
    return `R${stripped.padStart(2, '0')}`;
  }
  return trimmed.toUpperCase();
}

export function getZonePrefix(
  zone: string,
  locations: WarehouseLocationItem[],
  warehouseCode: string
): string {
  const rackLocations = locations.filter(
    (location) =>
      location.warehouseCode === warehouseCode &&
      location.zone === zone &&
      location.type === 'RACK'
  );
  for (const location of rackLocations) {
    const match = location.code.match(/^([A-Z0-9]+)-R/i);
    if (match) {
      return match[1];
    }
  }
  const zoneWithoutPrefix = zone.replace(/^zona\s*/i, '').trim();
  const match = zoneWithoutPrefix.match(/^([A-Za-z]+)(\d+)?/);
  if (match) {
    return `${match[1].toUpperCase()}${match[2] ?? '01'}`;
  }
  return 'A01';
}

export function buildRackLocationCode(
  prefix: string,
  rack: string,
  level: string,
  slotIndex: number | null,
  slotCount: number
): string {
  const suffix =
    slotCount > 1 && slotIndex !== null
      ? `-${String.fromCharCode(65 + slotIndex)}`
      : '';
  return `${prefix}-R${pad2(rack)}-N${pad2(level)}${suffix}`;
}

function levelOrderValue(level: string): number {
  const direct = Number(level);
  if (Number.isFinite(direct) && level.trim() !== '') {
    return direct;
  }
  const match = level.match(/(\d+)/);
  return match ? Number(match[1]) : 0;
}

export function sortRackLevels(
  levels: RackLevelMeta[],
  ascending = true
): RackLevelMeta[] {
  return [...levels].sort(
    (a, b) =>
      (levelOrderValue(a.level) - levelOrderValue(b.level)) *
      (ascending ? 1 : -1)
  );
}

function defaultLayout(index: number, total: number): RackLayoutPosition {
  const count = Math.max(1, total);
  const cols = Math.max(1, Math.ceil(Math.sqrt(count)));
  const rows = Math.max(1, Math.ceil(count / cols));
  const col = index % cols;
  const row = Math.floor(index / cols);
  return {
    x: ((col + 0.5) / cols) * 100,
    y: ((row + 0.5) / rows) * 100,
    rotation: 0,
  };
}

function mergeLevelsWithRack(
  metaLevels: RackLevelMeta[],
  rack: RackGroup
): RackLevelMeta[] {
  const byLevel = new Map(metaLevels.map((level) => [level.level, level]));
  const merged = rack.levelGroups.map((group) => {
    const existing = byLevel.get(group.level);
    if (existing) {
      return { ...existing, slots: group.slots.length };
    }
    return {
      level: group.level === '—' ? '01' : group.level,
      height: 1,
      maxWeight: 500,
      occupancyLimit: 100,
      slots: group.slots.length,
    };
  });
  return sortRackLevels(
    merged.length > 0 ? merged : metaLevels,
    true
  );
}

export function buildDefaultRackMeta(
  rack: RackGroup,
  index: number,
  totalRacks: number
): RackMeta {
  return {
    key: rack.key,
    warehouseCode: rack.warehouseCode,
    zone: rack.zone,
    rack: rack.rack,
    name: '',
    observations: '',
    status: 'ACTIVE',
    width: 4,
    depth: 1.5,
    levels: mergeLevelsWithRack([], rack),
    layout: defaultLayout(index, totalRacks),
  };
}

export function buildRackMetaMap(
  racks: RackGroup[],
  stored: Record<string, RackMeta>
): Record<string, RackMeta> {
  const map: Record<string, RackMeta> = {};
  racks.forEach((rack, index) => {
    const storedMeta = stored[rack.key];
    if (storedMeta) {
      map[rack.key] = {
        ...storedMeta,
        key: rack.key,
        warehouseCode: rack.warehouseCode,
        zone: rack.zone,
        rack: rack.rack,
        levels: mergeLevelsWithRack(storedMeta.levels, rack),
      };
    } else {
      map[rack.key] = buildDefaultRackMeta(rack, index, racks.length);
    }
  });
  return map;
}

export function getRackTotalCapacity(meta: RackMeta): number {
  const totalHeight = meta.levels.reduce(
    (sum, level) => sum + Math.max(0, level.height),
    0
  );
  return Math.max(0, meta.width * meta.depth * totalHeight);
}

export function getRackLevelMeta(
  meta: RackMeta,
  level: string
): RackLevelMeta {
  return (
    meta.levels.find((candidate) => candidate.level === level) ?? {
      level,
      height: 1,
      maxWeight: 500,
      occupancyLimit: 100,
      slots: 1,
    }
  );
}

export function getLocationDimensions(
  location: WarehouseLocationItem,
  meta: RackMeta | null
): {
  width: number;
  depth: number;
  height: number;
  volume: number;
  maxWeight: number;
  occupancyLimit: number;
} {
  const levelMeta = meta
    ? getRackLevelMeta(meta, location.level || '01')
    : null;
  const slotCount = Math.max(1, levelMeta?.slots ?? 1);
  const width = location.widthM ?? (meta?.width ?? 4) / slotCount;
  const depth = location.depthM ?? meta?.depth ?? 1.5;
  const height = location.heightM ?? levelMeta?.height ?? 1;
  const maxWeight = location.maxWeightKg ?? levelMeta?.maxWeight ?? 500;
  const occupancyLimit =
    location.occupancyLimitPct ?? levelMeta?.occupancyLimit ?? 100;
  return {
    width,
    depth,
    height,
    volume: width * depth * height,
    maxWeight,
    occupancyLimit,
  };
}

function overlaps(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
): boolean {
  return (
    Math.abs(a.x - b.x) * 2 < a.w + b.w + 1.5 &&
    Math.abs(a.y - b.y) * 2 < a.h + b.h + 2
  );
}

export function findFreeLayoutPosition(
  existingMetas: RackMeta[],
  widthM: number,
  depthM: number
): RackLayoutPosition {
  const wPct = (widthM / FLOOR_WIDTH_M) * 100;
  const hPct = (depthM / FLOOR_DEPTH_M) * 100;
  const candidates: Array<{ x: number; y: number }> = [];
  for (let y = 15; y <= 85; y += 12) {
    for (let x = 12; x <= 88; x += 12) {
      candidates.push({ x, y });
    }
  }
  for (const candidate of candidates) {
    const rect = { ...candidate, w: wPct, h: hPct };
    const collides = existingMetas.some((meta) => {
      const rotated = meta.layout.rotation % 180 !== 0;
      const otherW =
        ((rotated ? meta.depth : meta.width) / FLOOR_WIDTH_M) * 100;
      const otherH =
        ((rotated ? meta.width : meta.depth) / FLOOR_DEPTH_M) * 100;
      return overlaps(rect, {
        x: meta.layout.x,
        y: meta.layout.y,
        w: otherW,
        h: otherH,
      });
    });
    if (!collides) {
      return { x: candidate.x, y: candidate.y, rotation: 0 };
    }
  }
  const fallbackIndex = existingMetas.length;
  return {
    x: 20 + ((fallbackIndex * 13) % 60),
    y: 25 + ((fallbackIndex * 17) % 50),
    rotation: 0,
  };
}
