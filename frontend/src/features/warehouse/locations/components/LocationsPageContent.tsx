'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import {
  Box,
  Boxes,
  ChevronRight,
  Download,
  Layers,
  List,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Search,
  Warehouse,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { DataTablePagination } from '@/components/data-table/DataTablePagination';
import { Button } from '@/components/ui/button';
import { cn, getApiErrorMessage } from '@/lib/utils';
import { WarehouseQrLabelDialog } from '@/features/warehouse/components/WarehouseQrLabelDialog';
import { useWarehouses } from '@/features/warehouses/hooks/useWarehouses';
import { useBoxTypesStore } from '../stores/box-types-store';
import { useLocationStore } from '../stores/location-store';
import { useRackLayoutStore } from '../stores/rack-layout-store';
import type {
  LocationStatus,
  LocationType,
  WarehouseLocationItem,
} from '../types/warehouse-location.types';
import { hasBlockingStockForDeactivation } from '../utils/location-inventory';
import {
  findRackByKey,
  getLocationFillState,
  groupLocationsByZone,
  type LocationFillState,
} from '../utils/location-view';
import {
  buildRackMetaMap,
  rackMetaKey,
  type RackMeta,
} from '../utils/rack-meta';
import {
  getLocationOccupancy,
  getOccupancyTier,
  getOccupancyTone,
  getRackOccupancy,
  occupancyPercent,
} from '../utils/occupancy';
import { BoxTypesSheet } from './BoxTypesSheet';
import { LocationDeactivateDialog } from './LocationDeactivateDialog';
import { LocationDeactivationBlockedDialog } from './LocationDeactivationBlockedDialog';
import { LocationDetailSheet } from './LocationDetailSheet';
import { LocationFormSheet } from './LocationFormSheet';
import { LocationReactivateDialog } from './LocationReactivateDialog';
import { RackDetailPanel } from './RackDetailPanel';
import { RackDistributionEditor } from './RackDistributionEditor';
import { RackFormSheet } from './RackFormSheet';
import { WarehouseDistributionSidebar } from './WarehouseDistributionSidebar';

const RackIsometricScene = dynamic(
  () =>
    import('./RackIsometricScene').then((mod) => mod.RackIsometricScene),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[360px] flex-col items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900 sm:h-[460px] lg:h-[560px]">
        <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        <p className="text-xs text-gray-500 dark:text-slate-400">
          Cargando vista isométrica...
        </p>
      </div>
    ),
  }
);

const LOCATION_TYPE_LABEL: Record<LocationType, string> = {
  RACK: 'Rack',
  FLOOR: 'Almacenamiento en piso',
  DISPATCH: 'Despacho',
  UNAVAILABLE: 'No disponibles',
};

const numberFormatter = new Intl.NumberFormat('es-EC');
const volumeFormatter = new Intl.NumberFormat('es-EC', {
  maximumFractionDigits: 2,
});

function formatVolume(value: number): string {
  return volumeFormatter.format(Number(value.toFixed(2)));
}

function locationHaystack(location: WarehouseLocationItem): string {
  const base = [
    location.code,
    location.name,
    location.zone,
    location.rack,
    location.level,
    location.warehouseCode,
    location.warehouseCity,
    LOCATION_TYPE_LABEL[location.type],
    `${location.warehouseCode}-${location.code}`,
  ];
  const products = location.products.flatMap((product) => [
    product.name,
    product.sku,
  ]);
  const packages = (location.packages ?? []).flatMap((pkg) => [
    pkg.code,
    pkg.productName ?? '',
    pkg.variantSku ?? '',
  ]);
  return [...base, ...products, ...packages].join(' ').toLowerCase();
}

type ViewMode = 'isometric' | 'list';

function csvCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text.trimStart())) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

const STATE_CARD_CLASS: Record<LocationFillState, string> = {
  STOCK:
    'border-emerald-200 bg-emerald-50/60 hover:border-emerald-400 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:hover:border-emerald-400/60',
  EMPTY:
    'border-gray-200 bg-white hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-500/50',
  INACTIVE:
    'border-dashed border-gray-300 bg-gray-50/70 text-gray-400 hover:border-gray-400 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-500',
};

const STATE_DOT_CLASS: Record<LocationFillState, string> = {
  STOCK: 'bg-emerald-500',
  EMPTY: 'bg-gray-300 dark:bg-slate-600',
  INACTIVE: 'bg-gray-400 dark:bg-slate-500',
};

function StatusDot({ status }: { status: LocationStatus }) {
  const active = status === 'ACTIVE';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
        active
          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
          : 'border-gray-200 bg-gray-50 text-gray-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          active ? 'bg-emerald-500' : 'bg-gray-400'
        )}
      />
      {active ? 'Activa' : 'Inactiva'}
    </span>
  );
}

function SummaryCard({
  label,
  value,
  unit,
  hint,
  badge,
  footer,
  className,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: ReactNode;
  badge?: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-xl border border-gray-200 bg-white px-4 py-3.5 dark:border-slate-700 dark:bg-slate-900',
        className
      )}
    >
      <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
        {label}
      </p>
      <div className="mt-1 flex items-baseline gap-1.5">
        <p className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
          {value}
        </p>
        {unit && (
          <span className="text-xs font-medium text-gray-400 dark:text-slate-500">
            {unit}
          </span>
        )}
      </div>
      {(hint || badge) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-gray-500 dark:text-slate-400">
          {hint}
          {badge}
        </div>
      )}
      {footer}
    </div>
  );
}

function LocationCard({
  location,
  onOpen,
  showZone = false,
}: {
  location: WarehouseLocationItem;
  onOpen: (location: WarehouseLocationItem) => void;
  showZone?: boolean;
}) {
  const state = getLocationFillState(location);
  return (
    <button
      type="button"
      onClick={() => onOpen(location)}
      className={cn(
        'rounded-xl border p-4 text-left transition-all hover:shadow-sm',
        STATE_CARD_CLASS[state]
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-mono text-sm font-semibold text-gray-900 dark:text-slate-100">
            {location.code}
          </p>
          <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-slate-400">
            {location.name || LOCATION_TYPE_LABEL[location.type]}
          </p>
        </div>
        <span
          className={cn(
            'mt-1 h-2 w-2 shrink-0 rounded-full',
            STATE_DOT_CLASS[state]
          )}
        />
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 text-xs text-gray-500 dark:text-slate-400">
        <span className="truncate">
          {showZone
            ? `${location.zone} · ${LOCATION_TYPE_LABEL[location.type]}`
            : LOCATION_TYPE_LABEL[location.type]}
        </span>
        <span className="shrink-0 font-semibold text-gray-700 dark:text-slate-300">
          {numberFormatter.format(location.physicalUnits)} u.
        </span>
      </div>
    </button>
  );
}

export function LocationsPageContent({
  initialWarehouseFilter,
}: {
  initialWarehouseFilter?: string | null;
}) {
  const router = useRouter();
  const locations = useLocationStore((state) => state.locations);
  const isLoading = useLocationStore((state) => state.isLoading);
  const fetchLocations = useLocationStore((state) => state.fetchLocations);
  const deactivateLocation = useLocationStore(
    (state) => state.deactivateLocation
  );
  const reactivateLocation = useLocationStore(
    (state) => state.reactivateLocation
  );
  const fetchLayout = useRackLayoutStore((state) => state.fetchLayout);
  const fetchBoxTypes = useBoxTypesStore((state) => state.fetchBoxTypes);
  const warehousesQuery = useWarehouses({ page: 1, limit: 100 });

  useEffect(() => {
    void fetchLocations().catch(() => {
      toast.error('No se pudieron cargar las ubicaciones desde el servidor.');
    });
  }, [fetchLocations]);

  useEffect(() => {
    void fetchLayout().catch(() => undefined);
  }, [fetchLayout]);

  useEffect(() => {
    void fetchBoxTypes().catch(() => undefined);
  }, [fetchBoxTypes]);

  const [search, setSearch] = useState('');
  const [warehouseFilter, setWarehouseFilter] = useState(
    initialWarehouseFilter || 'all'
  );
  const [zoneFilter, setZoneFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | LocationType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | LocationStatus>(
    'all'
  );
  const storedRackMetas = useRackLayoutStore((state) => state.racks);
  const [viewMode, setViewMode] = useState<ViewMode>('isometric');
  const [selectedRackKey, setSelectedRackKey] = useState<string | null>(
    null
  );
  const [editingDistribution, setEditingDistribution] = useState(false);
  const [rackEditOpen, setRackEditOpen] = useState(false);
  const [editingRackMeta, setEditingRackMeta] = useState<RackMeta | null>(
    null
  );
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(8);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingLocation, setEditingLocation] =
    useState<WarehouseLocationItem | null>(null);
  const [statusTarget, setStatusTarget] =
    useState<WarehouseLocationItem | null>(null);
  const [statusDialog, setStatusDialog] = useState<
    'deactivate' | 'blocked' | 'reactivate' | null
  >(null);
  const [qrTarget, setQrTarget] = useState<WarehouseLocationItem | null>(null);
  const [boxTypesOpen, setBoxTypesOpen] = useState(false);

  useEffect(() => {
    if (initialWarehouseFilter) {
      setWarehouseFilter(initialWarehouseFilter);
      setZoneFilter('all');
      setSelectedRackKey(null);
      setPageIndex(0);
    }
  }, [initialWarehouseFilter]);

  const detailLocation = useMemo(
    () => locations.find((location) => location.id === detailId) ?? null,
    [detailId, locations]
  );

  const warehouseOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const warehouse of warehousesQuery.data?.data.items ?? []) {
      seen.set(
        warehouse.code,
        `${warehouse.city || warehouse.name} — ${warehouse.code}`
      );
    }
    for (const location of locations) {
      if (!seen.has(location.warehouseCode)) {
        seen.set(
          location.warehouseCode,
          `${location.warehouseCity} — ${location.warehouseCode}`
        );
      }
    }
    return Array.from(seen.entries()).map(([code, label]) => ({
      value: code,
      label,
    }));
  }, [locations, warehousesQuery.data]);

  const warehouseScoped = useMemo(
    () =>
      warehouseFilter === 'all'
        ? locations
        : locations.filter(
            (location) => location.warehouseCode === warehouseFilter
          ),
    [locations, warehouseFilter]
  );

  const zoneOptions = useMemo(
    () =>
      Array.from(
        new Set(
          warehouseScoped
            .map((location) => location.zone?.trim())
            .filter(Boolean) as string[]
        )
      ).sort((a, b) => a.localeCompare(b, 'es', { numeric: true })),
    [warehouseScoped]
  );

  const warehouseGroups = useMemo(
    () => groupLocationsByZone(warehouseScoped),
    [warehouseScoped]
  );

  const warehouseRacks = useMemo(
    () => warehouseGroups.flatMap((group) => group.racks),
    [warehouseGroups]
  );

  const warehouseRackMetas = useMemo(
    () => buildRackMetaMap(warehouseRacks, storedRackMetas),
    [storedRackMetas, warehouseRacks]
  );

  const summary = useMemo(() => {
    let capacity = 0;
    let usedVolume = 0;
    let racksCount = 0;
    const zoneSet = new Set<string>();

    for (const group of warehouseGroups) {
      zoneSet.add(group.zone);
      racksCount += group.racks.length;
      for (const rack of group.racks) {
        const metrics = getRackOccupancy(
          rack,
          warehouseRackMetas[rack.key] ?? null
        );
        capacity += metrics.capacity;
        usedVolume += metrics.usedVolume;
      }
      for (const location of group.otherLocations) {
        if (location.status === 'INACTIVE') continue;
        const meta =
          location.type === 'RACK' && location.rack
            ? warehouseRackMetas[
                rackMetaKey(
                  location.warehouseCode,
                  location.zone,
                  location.rack
                )
              ] ?? null
            : null;
        const metrics = getLocationOccupancy(location, meta);
        capacity += metrics.capacity;
        usedVolume += metrics.usedVolume;
      }
    }

    const total = warehouseScoped.length;
    const active = warehouseScoped.filter(
      (location) => location.status === 'ACTIVE'
    ).length;
    const inactive = total - active;
    const occupancy = occupancyPercent(usedVolume, capacity);
    return {
      total,
      active,
      inactive,
      activePct: total > 0 ? Math.round((active / total) * 100) : 0,
      racksCount,
      zonesCount: zoneSet.size,
      capacity,
      usedVolume,
      freeVolume: Math.max(0, capacity - usedVolume),
      occupancy,
      tier: getOccupancyTier(occupancy),
      tone: getOccupancyTone(occupancy),
    };
  }, [warehouseGroups, warehouseRackMetas, warehouseScoped]);

  const zoneScoped = useMemo(
    () =>
      zoneFilter === 'all'
        ? warehouseScoped
        : warehouseScoped.filter((location) => location.zone === zoneFilter),
    [warehouseScoped, zoneFilter]
  );

  const query = search.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!query) {
      return [];
    }
    return zoneScoped.filter((location) =>
      locationHaystack(location).includes(query)
    );
  }, [query, zoneScoped]);

  const mapGroups = useMemo(
    () => groupLocationsByZone(zoneScoped),
    [zoneScoped]
  );

  const allRacks = useMemo(
    () => mapGroups.flatMap((group) => group.racks),
    [mapGroups]
  );

  const rackMetas = useMemo(
    () => buildRackMetaMap(allRacks, storedRackMetas),
    [allRacks, storedRackMetas]
  );

  const selectedRackGroup = useMemo(
    () => findRackByKey(allRacks, selectedRackKey),
    [allRacks, selectedRackKey]
  );

  const selectedRackMeta =
    selectedRackKey !== null
      ? rackMetas[selectedRackKey] ?? null
      : null;

  const detailRackMeta =
    detailLocation &&
    detailLocation.type === 'RACK' &&
    detailLocation.rack
      ? rackMetas[
          rackMetaKey(
            detailLocation.warehouseCode,
            detailLocation.zone,
            detailLocation.rack
          )
        ] ?? null
      : null;

  const otherLocations = useMemo(
    () =>
      zoneScoped.filter(
        (location) => location.type !== 'RACK' || !location.rack?.trim()
      ),
    [zoneScoped]
  );

  useEffect(() => {
    if (!selectedRackKey) {
      return;
    }
    if (!allRacks.some((rack) => rack.key === selectedRackKey)) {
      setSelectedRackKey(null);
    }
  }, [allRacks, selectedRackKey]);

  useEffect(() => {
    if (editingDistribution && mapGroups.length === 0) {
      setEditingDistribution(false);
    }
  }, [editingDistribution, mapGroups]);

  const filteredList = useMemo(() => {
    return zoneScoped.filter((location) => {
      if (typeFilter !== 'all' && location.type !== typeFilter) {
        return false;
      }
      if (statusFilter !== 'all' && location.status !== statusFilter) {
        return false;
      }
      if (query) {
        if (!locationHaystack(location).includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [query, statusFilter, typeFilter, zoneScoped]);

  const pageRows = filteredList.slice(
    pageIndex * pageSize,
    pageIndex * pageSize + pageSize
  );

  const resetPage = () => setPageIndex(0);
  const hasActiveFilters =
    Boolean(query) ||
    zoneFilter !== 'all' ||
    typeFilter !== 'all' ||
    statusFilter !== 'all';

  const changeWarehouse = (value: string) => {
    setWarehouseFilter(value);
    setZoneFilter('all');
    setSelectedRackKey(null);
    setEditingDistribution(false);
    resetPage();
  };

  const changeZone = (value: string) => {
    setZoneFilter(value);
    setSelectedRackKey(null);
    setEditingDistribution(false);
    resetPage();
  };

  const changeSearch = (value: string) => {
    setSearch(value);
    setSelectedRackKey(null);
    setEditingDistribution(false);
    resetPage();
  };

  const resetFilters = () => {
    setSearch('');
    setZoneFilter('all');
    setTypeFilter('all');
    setStatusFilter('all');
    setSelectedRackKey(null);
    resetPage();
  };

  const handleOpenDistributionEditor = () => {
    let targetZone = zoneFilter;
    if (targetZone === 'all') {
      if (mapGroups.length !== 1) {
        toast('Selecciona una zona para editar su distribución.');
        return;
      }
      targetZone = mapGroups[0].zone;
    }
    const targetGroup = mapGroups.find(
      (group) => group.zone === targetZone
    );
    if (!targetGroup) {
      toast('No hay ubicaciones en la zona seleccionada.');
      return;
    }
    setSearch('');
    setSelectedRackKey(null);
    setViewMode('isometric');
    setZoneFilter(targetZone);
    setEditingDistribution(true);
  };

  const openRackEditor = (meta: RackMeta) => {
    setEditingRackMeta(meta);
    setRackEditOpen(true);
  };

  const openLocation = (location: WarehouseLocationItem) => {
    setDetailId(location.id);
  };

  const openFullPage = (location: WarehouseLocationItem) => {
    router.push(
      `/operations/warehouse/locations/${encodeURIComponent(location.id)}`
    );
  };

  const handleNewLocation = () => {
    setEditingLocation(null);
    setFormOpen(true);
  };

  const handleEditLocation = (location: WarehouseLocationItem) => {
    setDetailId(null);
    setEditingLocation(location);
    setFormOpen(true);
  };

  const handleStatusAction = (location: WarehouseLocationItem) => {
    setStatusTarget(location);
    if (location.status === 'INACTIVE') {
      setStatusDialog('reactivate');
    } else if (hasBlockingStockForDeactivation(location)) {
      setStatusDialog('blocked');
    } else {
      setStatusDialog('deactivate');
    }
  };

  const closeStatusDialog = () => {
    setStatusDialog(null);
    setStatusTarget(null);
  };

  const handleDeactivateConfirm = async (reason: string) => {
    if (!statusTarget) {
      return;
    }
    const targetCode = statusTarget.code;
    try {
      await deactivateLocation(statusTarget.id, reason);
      closeStatusDialog();
      toast.success('Ubicación desactivada correctamente.', {
        description: `La ubicación ${targetCode} ha sido desactivada.`,
      });
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, 'No se pudo desactivar la ubicación.')
      );
    }
  };

  const handleReactivateConfirm = async (reason: string) => {
    if (!statusTarget) {
      return;
    }
    const targetCode = statusTarget.code;
    try {
      await reactivateLocation(statusTarget.id, reason);
      closeStatusDialog();
      toast.success('Ubicación reactivada correctamente.', {
        description: `La ubicación ${targetCode} está disponible nuevamente para operaciones de inventario.`,
      });
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, 'No se pudo reactivar la ubicación.')
      );
    }
  };

  const exportRows = viewMode === 'list' ? filteredList : zoneScoped;

  const exportCsv = () => {
    const header = [
      'Código de ubicación',
      'Nombre',
      'Bodega',
      'Zona',
      'Tipo de ubicación',
      'Rack',
      'Nivel',
      'Variantes almacenadas',
      'Unidades físicas',
      'Estado',
    ];
    const lines = [header.join(',')];
    for (const location of exportRows) {
      lines.push(
        [
          location.code,
          location.name,
          `${location.warehouseCity} — ${location.warehouseCode}`,
          location.zone,
          LOCATION_TYPE_LABEL[location.type],
          location.rack,
          location.level,
          location.storedVariants,
          location.physicalUnits,
          location.status === 'ACTIVE' ? 'Activa' : 'Inactiva',
        ]
          .map(csvCell)
          .join(',')
      );
    }
    const blob = new Blob([lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ubicaciones-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Ubicaciones exportadas.', {
      description: `${exportRows.length} registros exportados a CSV.`,
    });
  };

  const warehouseContext =
    warehouseFilter === 'all'
      ? 'Todas las bodegas'
      : warehouseOptions.find((option) => option.value === warehouseFilter)
          ?.label ?? warehouseFilter;

  return (
    <div className="mx-auto max-w-[1600px] space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
            Ubicaciones de bodega
          </h1>
          <p className="mt-1 text-base text-gray-500 dark:text-slate-400">
            Visualiza y gestiona la distribución, capacidad y ocupación de las
            ubicaciones de almacenamiento.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setBoxTypesOpen(true)}
            className="h-10 gap-2 text-sm"
          >
            <Boxes className="h-4 w-4" />
            Cajas por producto
          </Button>
          <Button
            variant="outline"
            onClick={handleOpenDistributionEditor}
            className="h-10 gap-2 text-sm"
          >
            <Pencil className="h-4 w-4" />
            Editar distribución
          </Button>
          <Button
            variant="outline"
            onClick={exportCsv}
            className="h-10 gap-2 text-sm"
          >
            <Download className="h-4 w-4" />
            Exportar
          </Button>
          <Button
            onClick={handleNewLocation}
            className="h-10 gap-2 bg-blue-600 px-4 text-sm text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            <Plus className="h-4 w-4" />
            Nueva ubicación
          </Button>
        </div>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
          Resumen general · {warehouseContext}
        </p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <SummaryCard
            label="Racks registrados"
            value={numberFormatter.format(summary.racksCount)}
            hint={`${summary.zonesCount} ${
              summary.zonesCount === 1 ? 'zona' : 'zonas'
            }`}
          />
          <SummaryCard
            label="Ubicaciones activas"
            value={numberFormatter.format(summary.active)}
            hint={`de ${numberFormatter.format(summary.total)}`}
            badge={
              <span className="rounded-full border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                {summary.activePct}% operativas
              </span>
            }
          />
          <SummaryCard
            label="Capacidad útil"
            value={formatVolume(summary.capacity)}
            unit="m³"
            hint="Volumen total"
          />
          <SummaryCard
            label="Volumen ocupado"
            value={formatVolume(summary.usedVolume)}
            unit="m³"
            hint={`${formatVolume(summary.freeVolume)} m³ libre`}
          />
          <SummaryCard
            label="Ocupación general"
            value={`${summary.occupancy}%`}
            badge={
              <span
                className={cn(
                  'rounded-full border px-2 py-0.5 text-[10px] font-medium',
                  summary.tone.chipClass
                )}
              >
                {summary.tone.label}
              </span>
            }
            footer={
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
                <span
                  className={cn(
                    'block h-full rounded-full transition-all',
                    summary.tone.barClass
                  )}
                  style={{
                    width: `${Math.max(summary.occupancy, 2)}%`,
                  }}
                />
              </div>
            }
          />
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:w-auto">
            <Warehouse className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <select
              value={warehouseFilter}
              onChange={(event) => changeWarehouse(event.target.value)}
              aria-label="Bodega"
              className="h-10 w-full appearance-none rounded-md border border-gray-200 bg-white pl-9 pr-8 text-sm font-medium text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:min-w-[190px]"
            >
              <option value="all">Todas las bodegas</option>
              {warehouseOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="relative w-full sm:w-auto">
            <Layers className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <select
              value={zoneFilter}
              onChange={(event) => changeZone(event.target.value)}
              aria-label="Zona"
              className="h-10 w-full appearance-none rounded-md border border-gray-200 bg-white pl-9 pr-8 text-sm font-medium text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:min-w-[180px]"
            >
              <option value="all">Todas las zonas</option>
              {zoneOptions.map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </select>
          </div>

          <div className="relative min-w-0 flex-1 sm:min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              value={search}
              onChange={(event) => changeSearch(event.target.value)}
              placeholder="Buscar producto, SKU, rack, ubicación o QR..."
              className="h-10 w-full rounded-md border border-gray-200 bg-white pl-9 pr-9 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            />
            {search && (
              <button
                type="button"
                onClick={() => changeSearch('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="inline-flex w-full rounded-md border border-gray-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900 sm:ml-auto sm:w-auto">
            <button
              type="button"
              onClick={() => {
                setViewMode('isometric');
                setEditingDistribution(false);
              }}
              className={cn(
                'inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded px-3 text-sm font-medium transition-colors sm:flex-none',
                viewMode === 'isometric'
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-600 hover:bg-gray-50 dark:text-slate-300 dark:hover:bg-slate-800'
              )}
            >
              <Box className="h-4 w-4" />
              Isométrica
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('list');
                setEditingDistribution(false);
              }}
              className={cn(
                'inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded px-3 text-sm font-medium transition-colors sm:flex-none',
                viewMode === 'list'
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-600 hover:bg-gray-50 dark:text-slate-300 dark:hover:bg-slate-800'
              )}
            >
              <List className="h-4 w-4" />
              Lista
            </button>
          </div>
        </div>

        {viewMode === 'list' && (
          <div className="mt-3 flex flex-col gap-2 border-t border-gray-100 pt-3 dark:border-slate-800 sm:flex-row sm:flex-wrap sm:items-center">
            <select
              value={typeFilter}
              onChange={(event) => {
                setTypeFilter(event.target.value as 'all' | LocationType);
                resetPage();
              }}
              aria-label="Tipo de ubicación"
              className="h-10 w-full rounded-md border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:w-auto"
            >
              <option value="all">Todos los tipos</option>
              {Object.entries(LOCATION_TYPE_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as 'all' | LocationStatus);
                resetPage();
              }}
              aria-label="Estado"
              className="h-10 w-full rounded-md border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:w-auto"
            >
              <option value="all">Todos los estados</option>
              <option value="ACTIVE">Activas</option>
              <option value="INACTIVE">Inactivas</option>
            </select>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md px-2 text-sm font-medium text-gray-500 hover:text-gray-700 dark:text-slate-400 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
                Limpiar filtros
              </button>
            )}
          </div>
        )}
      </div>

      {isLoading && locations.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-gray-200 bg-white px-6 py-20 dark:border-slate-700 dark:bg-slate-900">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
          <p className="text-sm text-gray-500 dark:text-slate-400">
            Cargando ubicaciones...
          </p>
        </div>
      ) : editingDistribution && mapGroups[0] ? (
        <RackDistributionEditor
          racks={allRacks}
          metas={rackMetas}
          warehouseCode={mapGroups[0].warehouseCode}
          warehouseCity={mapGroups[0].warehouseCity}
          zone={mapGroups[0].zone}
          onClose={() => setEditingDistribution(false)}
          onSaved={() => {
            setEditingDistribution(false);
            void fetchLocations(true).catch(() => undefined);
          }}
        />
      ) : viewMode === 'isometric' ? (
        <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[330px_minmax(0,1fr)]">
          <aside className="hidden lg:block">
            <div className="sticky top-4 max-h-[calc(100vh-220px)] overflow-y-auto">
              <WarehouseDistributionSidebar
                groups={mapGroups}
                rackMetas={rackMetas}
                selectedRackKey={selectedRackKey}
                onSelectRack={(key) => setSelectedRackKey(key)}
                activeZone={zoneFilter}
              />
            </div>
          </aside>

          <section className="min-w-0 space-y-4">
            {query ? (
              <div className="space-y-4">
                <div>
                  <h2 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
                    Resultados de búsqueda
                  </h2>
                  <p className="mt-0.5 text-sm text-gray-500 dark:text-slate-400">
                    {searchResults.length}{' '}
                    {searchResults.length === 1
                      ? 'ubicación encontrada'
                      : 'ubicaciones encontradas'}{' '}
                    para “{search.trim()}”.
                  </p>
                </div>
                {searchResults.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-gray-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
                    <Search className="mx-auto mb-3 h-7 w-7 text-gray-300 dark:text-slate-600" />
                    <p className="text-sm font-medium text-gray-700 dark:text-slate-200">
                      Sin coincidencias.
                    </p>
                    <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                      Prueba con otro código, rack o zona.
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {searchResults.map((location) => (
                      <LocationCard
                        key={location.id}
                        location={location}
                        onOpen={openLocation}
                        showZone
                      />
                    ))}
                  </div>
                )}
              </div>
            ) : selectedRackGroup && selectedRackMeta ? (
              <RackDetailPanel
                rack={selectedRackGroup}
                meta={selectedRackMeta}
                onBack={() => setSelectedRackKey(null)}
                onSelectLocation={openLocation}
                onEditRack={() => openRackEditor(selectedRackMeta)}
                onShowQr={(location) => setQrTarget(location)}
              />
            ) : (
              <>
                <RackIsometricScene
                  racks={allRacks}
                  metas={rackMetas}
                  onSelectRack={(key) => setSelectedRackKey(key)}
                  selectedRackKey={selectedRackKey}
                  contextLabel={`${warehouseContext}${
                    zoneFilter !== 'all' ? ` · ${zoneFilter}` : ''
                  }`}
                />
                {otherLocations.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                      Otras áreas
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {otherLocations.map((location) => (
                        <LocationCard
                          key={location.id}
                          location={location}
                          onOpen={openLocation}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
          <div className="divide-y divide-gray-100 md:hidden dark:divide-slate-800">
            {pageRows.length === 0 ? (
              <div className="px-4 py-12 text-center">
                <MapPin className="mx-auto mb-2 h-7 w-7 text-gray-300 dark:text-slate-600" />
                <p className="text-sm font-medium text-gray-700 dark:text-slate-200">
                  No hay ubicaciones para los filtros seleccionados.
                </p>
              </div>
            ) : (
              pageRows.map((location) => (
                <button
                  key={location.id}
                  type="button"
                  onClick={() => openLocation(location)}
                  className="flex w-full items-start gap-3 p-4 text-left transition-colors hover:bg-gray-50 dark:hover:bg-slate-800/50"
                >
                  <span className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-gray-50 text-gray-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500">
                    <Box className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate font-mono text-sm font-semibold text-blue-600 dark:text-blue-400">
                        {location.code}
                      </p>
                      <StatusDot status={location.status} />
                    </div>
                    <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-slate-400">
                      {location.name || LOCATION_TYPE_LABEL[location.type]} ·{' '}
                      {location.zone}
                    </p>
                    <p className="mt-1 text-sm font-medium text-gray-800 dark:text-slate-200">
                      {numberFormatter.format(location.physicalUnits)} unidades
                      · {location.storedVariants} variantes
                    </p>
                  </div>
                  <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-gray-300 dark:text-slate-600" />
                </button>
              ))
            )}
          </div>

          <div className="hidden md:block">
            <table className="w-full">
              <thead className="border-b border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800/50">
                <tr>
                  {['Ubicación', 'Zona / Tipo', 'Existencias', 'Estado', ''].map(
                    (header) => (
                      <th
                        key={header}
                        className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400"
                      >
                        {header}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody>
                {pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-14 text-center">
                      <MapPin className="mx-auto mb-2 h-7 w-7 text-gray-300 dark:text-slate-600" />
                      <p className="text-sm font-medium text-gray-700 dark:text-slate-200">
                        No hay ubicaciones para los filtros seleccionados.
                      </p>
                    </td>
                  </tr>
                ) : (
                  pageRows.map((location) => (
                    <tr
                      key={location.id}
                      onClick={() => openLocation(location)}
                      className="cursor-pointer border-b border-gray-100 last:border-0 hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                    >
                      <td className="px-4 py-3.5">
                        <p className="font-mono text-sm font-semibold text-blue-600 dark:text-blue-400">
                          {location.code}
                        </p>
                        <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                          {location.name || 'Sin nombre descriptivo'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-sm text-gray-700 dark:text-slate-300">
                          {location.zone}
                        </p>
                        <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                          {LOCATION_TYPE_LABEL[location.type]}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-sm font-medium text-gray-800 dark:text-slate-200">
                          {numberFormatter.format(location.physicalUnits)}{' '}
                          unidades
                        </p>
                        <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                          {location.storedVariants}{' '}
                          {location.storedVariants === 1
                            ? 'variante'
                            : 'variantes'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusDot status={location.status} />
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <ChevronRight className="ml-auto h-4 w-4 text-gray-300 dark:text-slate-600" />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <DataTablePagination
            page={pageIndex + 1}
            pageSize={pageSize}
            total={filteredList.length}
            onPageChange={(page) => setPageIndex(page - 1)}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPageIndex(0);
            }}
            pageSizeOptions={[8, 16, 32]}
            itemLabel="ubicaciones"
          />
        </div>
      )}

      <LocationDetailSheet
        location={detailLocation}
        rackMeta={detailRackMeta}
        open={Boolean(detailLocation)}
        onOpenChange={(next) => {
          if (!next) {
            setDetailId(null);
          }
        }}
        onEdit={handleEditLocation}
        onToggleStatus={handleStatusAction}
        onShowQr={(location) => setQrTarget(location)}
        onOpenFullPage={openFullPage}
        onManageBoxTypes={() => setBoxTypesOpen(true)}
      />

      <BoxTypesSheet open={boxTypesOpen} onOpenChange={setBoxTypesOpen} />

      <RackFormSheet
        open={rackEditOpen}
        onOpenChange={(next) => {
          setRackEditOpen(next);
          if (!next) {
            setEditingRackMeta(null);
          }
        }}
        mode="edit"
        warehouseCode={editingRackMeta?.warehouseCode ?? ''}
        warehouseCity={
          locations.find(
            (location) =>
              location.warehouseCode === editingRackMeta?.warehouseCode
          )?.warehouseCity ?? ''
        }
        zone={editingRackMeta?.zone ?? ''}
        existingRackCodes={[]}
        initialRack={editingRackMeta}
      />

      <LocationFormSheet
        open={formOpen}
        onOpenChange={(next) => {
          setFormOpen(next);
          if (!next) {
            setEditingLocation(null);
          }
        }}
        mode={editingLocation ? 'edit' : 'create'}
        location={editingLocation}
        defaultWarehouseCode={warehouseFilter}
        defaultZone={zoneFilter}
      />

      {qrTarget && (
        <WarehouseQrLabelDialog
          open={Boolean(qrTarget)}
          onOpenChange={(next) => {
            if (!next) {
              setQrTarget(null);
            }
          }}
          labelCode={`${qrTarget.warehouseCode}-${qrTarget.code}`}
          subtitle={`${qrTarget.warehouseCity} — ${qrTarget.warehouseCode} · ${qrTarget.zone}`}
        />
      )}

      {statusTarget && (
        <>
          <LocationDeactivateDialog
            location={statusTarget}
            open={statusDialog === 'deactivate'}
            onOpenChange={(next) => {
              if (!next) {
                closeStatusDialog();
              }
            }}
            onConfirm={handleDeactivateConfirm}
          />
          <LocationDeactivationBlockedDialog
            location={statusTarget}
            open={statusDialog === 'blocked'}
            onOpenChange={(next) => {
              if (!next) {
                closeStatusDialog();
              }
            }}
            onViewStock={() => {
              const targetId = statusTarget.id;
              closeStatusDialog();
              setDetailId(targetId);
            }}
          />
          <LocationReactivateDialog
            location={statusTarget}
            open={statusDialog === 'reactivate'}
            onOpenChange={(next) => {
              if (!next) {
                closeStatusDialog();
              }
            }}
            onConfirm={handleReactivateConfirm}
          />
        </>
      )}
    </div>
  );
}
