import type {
  BoxTypeKind,
  LocationPackageItem,
  LocationProductLine,
  WarehouseLocationItem,
} from '../types/warehouse-location.types';
import type { RackGroup } from './location-view';
import {
  getLocationDimensions,
  getRackTotalCapacity,
  type RackMeta,
} from './rack-meta';

export const UNPACKED_UNIT_VOLUME_M3 = 0.18;

export type OccupancyTier = 'empty' | 'low' | 'medium' | 'high' | 'full';

export interface OccupancyTone {
  label: string;
  hex: string;
  dotClass: string;
  barClass: string;
  textClass: string;
  chipClass: string;
  borderClass: string;
  bgClass: string;
}

export const OCCUPANCY_TONES: Record<OccupancyTier, OccupancyTone> = {
  empty: {
    label: 'Disponible',
    hex: '#cbd5e1',
    dotClass: 'bg-gray-300 dark:bg-slate-600',
    barClass: 'bg-gray-300 dark:bg-slate-600',
    textClass: 'text-gray-500 dark:text-slate-400',
    chipClass:
      'border-gray-200 bg-gray-50 text-gray-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    borderClass: 'border-gray-200 dark:border-slate-700',
    bgClass: 'bg-white dark:bg-slate-900',
  },
  low: {
    label: 'Óptimo',
    hex: '#10b981',
    dotClass: 'bg-emerald-500',
    barClass: 'bg-emerald-500',
    textClass: 'text-emerald-600 dark:text-emerald-400',
    chipClass:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
    borderClass: 'border-emerald-200 dark:border-emerald-500/30',
    bgClass: 'bg-emerald-50/40 dark:bg-emerald-500/5',
  },
  medium: {
    label: 'Moderado',
    hex: '#f59e0b',
    dotClass: 'bg-amber-400',
    barClass: 'bg-amber-400',
    textClass: 'text-amber-600 dark:text-amber-400',
    chipClass:
      'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
    borderClass: 'border-amber-200 dark:border-amber-500/30',
    bgClass: 'bg-amber-50/40 dark:bg-amber-500/5',
  },
  high: {
    label: 'Alto',
    hex: '#f97316',
    dotClass: 'bg-orange-500',
    barClass: 'bg-orange-500',
    textClass: 'text-orange-600 dark:text-orange-400',
    chipClass:
      'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-300',
    borderClass: 'border-orange-200 dark:border-orange-500/30',
    bgClass: 'bg-orange-50/40 dark:bg-orange-500/5',
  },
  full: {
    label: 'Completo',
    hex: '#ef4444',
    dotClass: 'bg-red-500',
    barClass: 'bg-red-500',
    textClass: 'text-red-600 dark:text-red-400',
    chipClass:
      'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300',
    borderClass: 'border-red-200 dark:border-red-500/30',
    bgClass: 'bg-red-50/40 dark:bg-red-500/5',
  },
};

export function occupancyPercent(usedVolume: number, capacity: number): number {
  if (!Number.isFinite(capacity) || capacity <= 0) {
    return 0;
  }
  const raw = (usedVolume / capacity) * 100;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

export function getOccupancyTier(percent: number): OccupancyTier {
  if (percent <= 0) return 'empty';
  if (percent < 70) return 'low';
  if (percent < 90) return 'medium';
  if (percent < 100) return 'high';
  return 'full';
}

export function getOccupancyTone(percent: number): OccupancyTone {
  return OCCUPANCY_TONES[getOccupancyTier(percent)];
}

export function packageMatchesProduct(
  pkg: LocationPackageItem,
  product: LocationProductLine
): boolean {
  if (pkg.variantId && product.variantId && pkg.variantId === product.variantId) {
    return true;
  }
  return Boolean(product.sku && pkg.variantSku === product.sku);
}

export interface ProductPackagingSummary {
  key: string;
  product: LocationProductLine;
  packages: LocationPackageItem[];
  boxes: LocationPackageItem[];
  stacks: LocationPackageItem[];
  unitsWithoutPackaging: LocationPackageItem[];
  packedUnits: number;
  unpackedUnits: number;
  totalUnits: number;
  totalVolume: number;
}

function buildSummary(
  key: string,
  product: LocationProductLine,
  packages: LocationPackageItem[]
): ProductPackagingSummary {
  const boxes = packages.filter((pkg) => pkg.kind === 'BOX');
  const stacks = packages.filter((pkg) => pkg.kind === 'STACK');
  const unitsWithoutPackaging = packages.filter((pkg) => pkg.kind === 'UNIT');
  const packedUnits = packages.reduce((sum, pkg) => sum + pkg.units, 0);
  const unpackedUnits = Math.max(0, product.physical - packedUnits);
  const packagedVolume = packages.reduce((sum, pkg) => sum + pkg.volumeM3, 0);
  return {
    key,
    product,
    packages,
    boxes,
    stacks,
    unitsWithoutPackaging,
    packedUnits,
    unpackedUnits,
    totalUnits: product.physical,
    totalVolume: packagedVolume + unpackedUnits * UNPACKED_UNIT_VOLUME_M3,
  };
}

export function getProductPackaging(
  location: WarehouseLocationItem
): ProductPackagingSummary[] {
  const packages = location.packages ?? [];
  const matchedPackageIds = new Set<string>();
  const summaries: ProductPackagingSummary[] = [];

  for (const product of location.products) {
    const matched = packages.filter((pkg) => packageMatchesProduct(pkg, product));
    matched.forEach((pkg) => matchedPackageIds.add(pkg.id));
    summaries.push(
      buildSummary(
        product.variantId ?? `${product.sku}-${product.id}`,
        product,
        matched
      )
    );
  }

  const orphanGroups = new Map<string, LocationPackageItem[]>();
  for (const pkg of packages) {
    if (matchedPackageIds.has(pkg.id)) continue;
    const key =
      pkg.variantId ?? pkg.variantSku ?? pkg.productName ?? 'sin-producto';
    const list = orphanGroups.get(key) ?? [];
    list.push(pkg);
    orphanGroups.set(key, list);
  }
  for (const [key, group] of Array.from(orphanGroups.entries())) {
    const first = group[0];
    const units = group.reduce((sum, pkg) => sum + pkg.units, 0);
    summaries.push(
      buildSummary(
        `orphan-${key}`,
        {
          id: `orphan-${key}`,
          variantId: first.variantId,
          name: first.productName ?? first.variantSku ?? 'Producto sin asignar',
          sku: first.variantSku ?? '',
          imageUrl: null,
          physical: units,
          reserved: 0,
          unavailable: 0,
          available: units,
        },
        group
      )
    );
  }

  return summaries;
}

export interface LocationOccupancyMetrics {
  capacity: number;
  usedVolume: number;
  freeVolume: number;
  occupancyPct: number;
  tier: OccupancyTier;
  tone: OccupancyTone;
  boxesCount: number;
  stacksCount: number;
  unitPackagesCount: number;
  productsCount: number;
  totalUnits: number;
  packedUnits: number;
  unpackedUnits: number;
  packaging: ProductPackagingSummary[];
}

export function getLocationOccupancy(
  location: WarehouseLocationItem,
  meta: RackMeta | null
): LocationOccupancyMetrics {
  const dims = getLocationDimensions(location, meta);
  const packaging = getProductPackaging(location);
  const packages = location.packages ?? [];
  const packagedVolume = packages.reduce((sum, pkg) => sum + pkg.volumeM3, 0);
  const unpackedUnits = packaging.reduce((sum, item) => sum + item.unpackedUnits, 0);
  const packedUnits = packages.reduce((sum, pkg) => sum + pkg.units, 0);
  const usedVolume = packagedVolume + unpackedUnits * UNPACKED_UNIT_VOLUME_M3;
  const capacity = Math.max(0, dims.volume);
  const occupancyPct = occupancyPercent(usedVolume, capacity);
  const tier = getOccupancyTier(occupancyPct);
  return {
    capacity,
    usedVolume,
    freeVolume: Math.max(0, capacity - usedVolume),
    occupancyPct,
    tier,
    tone: OCCUPANCY_TONES[tier],
    boxesCount: packages.filter((pkg) => pkg.kind === 'BOX').length,
    stacksCount: packages.filter((pkg) => pkg.kind === 'STACK').length,
    unitPackagesCount: packages.filter((pkg) => pkg.kind === 'UNIT').length,
    productsCount: location.storedVariants,
    totalUnits: location.physicalUnits,
    packedUnits,
    unpackedUnits,
    packaging,
  };
}

export interface RackOccupancyMetrics {
  capacity: number;
  usedVolume: number;
  freeVolume: number;
  occupancyPct: number;
  tier: OccupancyTier;
  tone: OccupancyTone;
  boxesCount: number;
  stacksCount: number;
  productsCount: number;
  totalUnits: number;
  locationsCount: number;
  activeLocations: number;
}

export function getRackOccupancy(
  rack: RackGroup,
  meta: RackMeta | null
): RackOccupancyMetrics {
  let capacity = 0;
  let usedVolume = 0;
  let boxesCount = 0;
  let stacksCount = 0;
  let totalUnits = 0;
  let activeLocations = 0;
  const variantKeys = new Set<string>();

  for (const location of rack.locations) {
    if (location.status === 'INACTIVE') continue;
    activeLocations += 1;
    const metrics = getLocationOccupancy(location, meta);
    capacity += metrics.capacity;
    usedVolume += metrics.usedVolume;
    boxesCount += metrics.boxesCount;
    stacksCount += metrics.stacksCount;
    totalUnits += metrics.totalUnits;
    for (const product of location.products) {
      variantKeys.add(product.variantId ?? product.sku ?? product.id);
    }
  }

  if (activeLocations === 0 && meta) {
    capacity = getRackTotalCapacity(meta);
  }

  const occupancyPct = occupancyPercent(usedVolume, capacity);
  const tier = getOccupancyTier(occupancyPct);
  return {
    capacity,
    usedVolume,
    freeVolume: Math.max(0, capacity - usedVolume),
    occupancyPct,
    tier,
    tone: OCCUPANCY_TONES[tier],
    boxesCount,
    stacksCount,
    productsCount: variantKeys.size,
    totalUnits,
    locationsCount: rack.locations.length,
    activeLocations,
  };
}

export interface VisualPackage {
  id: string;
  kind: BoxTypeKind;
  color: string | null;
  units: number;
}

export function getLocationVisualPackages(
  location: WarehouseLocationItem
): VisualPackage[] {
  const packages = location.packages ?? [];
  if (packages.length > 0) {
    return packages.map((pkg) => ({
      id: pkg.id,
      kind: pkg.kind,
      color: pkg.boxTypeColor,
      units: pkg.units,
    }));
  }
  if (location.physicalUnits <= 0) {
    return [];
  }
  const count =
    location.physicalUnits >= 20 ? 3 : location.physicalUnits >= 6 ? 2 : 1;
  return Array.from({ length: count }, (_, index) => ({
    id: `${location.id}-derived-${index}`,
    kind: 'BOX' as const,
    color: null,
    units: 0,
  }));
}

export function getPackageKindDefaults(kind: BoxTypeKind): {
  color: string;
  label: string;
} {
  if (kind === 'STACK') {
    return { color: '#a97f52', label: 'Grupo apilado' };
  }
  if (kind === 'UNIT') {
    return { color: '#8da2c0', label: 'Unidad' };
  }
  return { color: '#d6a36a', label: 'Caja' };
}
