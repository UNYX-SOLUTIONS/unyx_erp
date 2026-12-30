'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Warehouse } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { RackGroup, ZoneGroup } from '../utils/location-view';
import { getLocationDimensions, type RackMeta } from '../utils/rack-meta';
import {
  getLocationOccupancy,
  getRackOccupancy,
  occupancyPercent,
} from '../utils/occupancy';

interface Props {
  groups: ZoneGroup[];
  rackMetas: Record<string, RackMeta>;
  selectedRackKey: string | null;
  onSelectRack: (rackKey: string) => void;
  activeZone?: string;
}

function formatRackLabelShort(rack: string): string {
  const trimmed = rack.trim();
  if (!trimmed) return 'Rack';
  const stripped = trimmed.replace(/^R/i, '');
  return /^\d+$/.test(stripped)
    ? `R${stripped.padStart(2, '0')}`
    : trimmed.toUpperCase();
}

export function WarehouseDistributionSidebar({
  groups,
  rackMetas,
  selectedRackKey,
  onSelectRack,
  activeZone,
}: Props) {
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    if (activeZone && activeZone !== 'all') {
      const match = groups.find((group) => group.zone === activeZone);
      if (match) initial.add(match.key);
    } else if (groups[0]) {
      initial.add(groups[0].key);
    }
    return initial;
  });

  useEffect(() => {
    if (activeZone && activeZone !== 'all') {
      const match = groups.find((group) => group.zone === activeZone);
      if (match) {
        setExpanded((current) => {
          if (current.has(match.key)) return current;
          const next = new Set(current);
          next.add(match.key);
          return next;
        });
      }
    }
  }, [activeZone, groups]);

  const zoneMetrics = useMemo(() => {
    const map = new Map<
      string,
      { capacity: number; used: number; pct: number }
    >();
    for (const group of groups) {
      let capacity = 0;
      let used = 0;
      for (const rack of group.racks) {
        const metrics = getRackOccupancy(rack, rackMetas[rack.key] ?? null);
        capacity += metrics.capacity;
        used += metrics.usedVolume;
      }
      for (const location of group.otherLocations) {
        if (location.status === 'INACTIVE') continue;
        const meta = rackMetas[rackMetaKeyForLocation(location)] ?? null;
        const dims = getLocationDimensions(location, meta);
        const metrics = getLocationOccupancy(location, meta);
        capacity += dims.volume;
        used += metrics.usedVolume;
      }
      map.set(group.key, {
        capacity,
        used,
        pct: occupancyPercent(used, capacity),
      });
    }
    return map;
  }, [groups, rackMetas]);

  const totalRacks = groups.reduce((sum, group) => sum + group.racks.length, 0);

  return (
    <aside className="flex max-h-[720px] flex-col overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="border-b border-gray-100 px-4 py-3.5 dark:border-slate-800">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
              Distribución de bodega
            </p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
              {groups.length} {groups.length === 1 ? 'zona' : 'zonas'} ·{' '}
              {totalRacks} {totalRacks === 1 ? 'rack' : 'racks'}
            </p>
          </div>
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-100 bg-gray-50 text-gray-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
            <Warehouse className="h-4 w-4" />
          </span>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5">
        {groups.map((group) => {
          const isOpen = expanded.has(group.key);
          const metrics = zoneMetrics.get(group.key) ?? {
            capacity: 0,
            used: 0,
            pct: 0,
          };
          return (
            <div
              key={group.key}
              className="rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900"
            >
              <button
                type="button"
                onClick={() =>
                  setExpanded((current) => {
                    const next = new Set(current);
                    if (next.has(group.key)) {
                      next.delete(group.key);
                    } else {
                      next.add(group.key);
                    }
                    return next;
                  })
                }
                className="flex w-full items-start justify-between gap-2 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-gray-50/70 dark:hover:bg-slate-800/40"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-gray-800 dark:text-slate-100">
                    {group.zone}
                  </p>
                  <p className="mt-0.5 text-[11px] text-gray-500 dark:text-slate-400">
                    {group.racks.length}{' '}
                    {group.racks.length === 1 ? 'rack' : 'racks'} ·{' '}
                    {group.locationsCount}{' '}
                    {group.locationsCount === 1 ? 'ubicación' : 'ubicaciones'}
                    {metrics.capacity > 0
                      ? ` · Ocupación: ${metrics.pct}%`
                      : ''}
                  </p>
                </div>
                <ChevronDown
                  className={cn(
                    'mt-0.5 h-4 w-4 shrink-0 text-gray-400 transition-transform',
                    isOpen && 'rotate-180'
                  )}
                />
              </button>

              {isOpen && (
                <div className="space-y-1.5 border-t border-gray-100 px-2.5 pb-2.5 pt-2 dark:border-slate-800">
                  {group.racks.map((rack) => (
                    <RackListItem
                      key={rack.key}
                      rack={rack}
                      meta={rackMetas[rack.key] ?? null}
                      selected={selectedRackKey === rack.key}
                      onClick={() => onSelectRack(rack.key)}
                    />
                  ))}
                  {group.racks.length === 0 &&
                    group.otherLocations.length > 0 && (
                      <p className="rounded-md border border-dashed border-gray-200 px-3 py-2.5 text-xs text-gray-500 dark:border-slate-700 dark:text-slate-400">
                        {group.otherLocations.length}{' '}
                        {group.otherLocations.length === 1
                          ? 'ubicación'
                          : 'ubicaciones'}{' '}
                        de almacenamiento directo sin racks.
                      </p>
                    )}
                  {group.locationsCount === 0 && (
                    <p className="px-3 py-2 text-xs text-gray-400 dark:text-slate-500">
                      Sin ubicaciones registradas.
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}

function rackMetaKeyForLocation(location: {
  warehouseCode: string;
  zone: string;
  rack: string;
}): string {
  return `${location.warehouseCode}::${location.zone}::${location.rack}`;
}

function RackListItem({
  rack,
  meta,
  selected,
  onClick,
}: {
  rack: RackGroup;
  meta: RackMeta | null;
  selected: boolean;
  onClick: () => void;
}) {
  const metrics = getRackOccupancy(rack, meta);
  const tone = metrics.tone;
  const isEmpty = metrics.occupancyPct <= 0;
  const levelsCount = Math.max(1, rack.levelGroups.length);
  const label = formatRackLabelShort(meta?.rack ?? rack.rack);

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'w-full rounded-md border px-2.5 py-2 text-left transition-all',
        selected
          ? 'border-blue-400 bg-blue-50/60 ring-1 ring-blue-200 dark:border-blue-500/60 dark:bg-blue-500/10 dark:ring-blue-500/20'
          : 'border-gray-100 bg-gray-50/50 hover:border-gray-300 hover:bg-gray-50 dark:border-slate-800 dark:bg-slate-800/30 dark:hover:border-slate-600'
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: tone.hex }}
          />
          <span className="font-mono text-xs font-semibold text-gray-800 dark:text-slate-100">
            {label}
          </span>
          <span className="truncate text-[11px] text-gray-500 dark:text-slate-400">
            {levelsCount} {levelsCount === 1 ? 'nivel' : 'niveles'} ·{' '}
            {rack.locations.length}{' '}
            {rack.locations.length === 1 ? 'ubic.' : 'ubic.'}
          </span>
        </span>
        <span
          className={cn(
            'shrink-0 text-[11px] font-semibold',
            isEmpty ? 'text-gray-400 dark:text-slate-500' : tone.textClass
          )}
        >
          {isEmpty ? 'Disponible (0%)' : `${metrics.occupancyPct}% ocupado`}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-gray-200/80 dark:bg-slate-700">
        <span
          className={cn('block h-full rounded-full', tone.barClass)}
          style={{
            width: `${isEmpty ? 0 : Math.max(4, metrics.occupancyPct)}%`,
          }}
        />
      </div>
    </button>
  );
}
