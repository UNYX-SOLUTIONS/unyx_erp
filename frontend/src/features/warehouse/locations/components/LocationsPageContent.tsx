'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Box,
  ChevronRight,
  Download,
  Layers,
  List,
  Loader2,
  Map as MapIcon,
  MapPin,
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
import { useLocationStore } from '../stores/location-store';
import type {
  LocationStatus,
  LocationType,
  WarehouseLocationItem,
} from '../types/warehouse-location.types';
import { hasBlockingStockForDeactivation } from '../utils/location-inventory';
import {
  findRackGroup,
  getLocationFillState,
  groupLocationsByZone,
  type LocationFillState,
  type RackGroup,
} from '../utils/location-view';
import { LocationDeactivateDialog } from './LocationDeactivateDialog';
import { LocationDeactivationBlockedDialog } from './LocationDeactivationBlockedDialog';
import { LocationDetailSheet } from './LocationDetailSheet';
import { LocationFormSheet } from './LocationFormSheet';
import { LocationReactivateDialog } from './LocationReactivateDialog';

const LOCATION_TYPE_LABEL: Record<LocationType, string> = {
  RACK: 'Rack',
  FLOOR: 'Almacenamiento en piso',
  DISPATCH: 'Despacho',
  UNAVAILABLE: 'No disponibles',
};

const numberFormatter = new Intl.NumberFormat('es-EC');

type ViewMode = 'map' | 'list';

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
  tone = 'default',
}: {
  label: string;
  value: number;
  tone?: 'default' | 'success' | 'info';
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white px-4 py-3.5 dark:border-slate-700 dark:bg-slate-900">
      <p className="text-sm font-medium text-gray-500 dark:text-slate-400">
        {label}
      </p>
      <p
        className={cn(
          'mt-1 text-2xl font-semibold',
          tone === 'success'
            ? 'text-emerald-600 dark:text-emerald-400'
            : tone === 'info'
              ? 'text-blue-600 dark:text-blue-400'
              : 'text-gray-900 dark:text-slate-100'
        )}
      >
        {numberFormatter.format(value)}
      </p>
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

function RackCard({
  rack,
  onSelect,
}: {
  rack: RackGroup;
  onSelect: () => void;
}) {
  const visibleLocations = rack.locations.slice(0, 6);
  return (
    <button
      type="button"
      onClick={onSelect}
      className="group rounded-xl border border-gray-200 bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-500/50"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
            Rack {rack.rack}
          </p>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
            {rack.locations.length}{' '}
            {rack.locations.length === 1 ? 'nivel' : 'niveles'} ·{' '}
            {numberFormatter.format(rack.units)} unidades
          </p>
        </div>
        <ChevronRight className="h-4 w-4 shrink-0 text-gray-300 transition-colors group-hover:text-blue-500 dark:text-slate-600" />
      </div>
      <div className="mt-3 flex flex-col gap-1">
        {visibleLocations.map((location) => {
          const state = getLocationFillState(location);
          return (
            <span
              key={location.id}
              title={`${location.code} · ${location.physicalUnits} u.`}
              className={cn(
                'h-1.5 w-full rounded-full',
                STATE_DOT_CLASS[state]
              )}
            />
          );
        })}
        {rack.locations.length > visibleLocations.length && (
          <span className="text-xs text-gray-400 dark:text-slate-500">
            +{rack.locations.length - visibleLocations.length} niveles
          </span>
        )}
      </div>
      <p className="mt-3 text-xs text-gray-500 dark:text-slate-400">
        {rack.stocked} de {rack.locations.length} con existencias
      </p>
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
  const warehousesQuery = useWarehouses({ page: 1, limit: 100 });

  useEffect(() => {
    void fetchLocations().catch(() => {
      toast.error('No se pudieron cargar las ubicaciones desde el servidor.');
    });
  }, [fetchLocations]);

  const [search, setSearch] = useState('');
  const [warehouseFilter, setWarehouseFilter] = useState(
    initialWarehouseFilter || 'all'
  );
  const [zoneFilter, setZoneFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | LocationType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | LocationStatus>(
    'all'
  );
  const [viewMode, setViewMode] = useState<ViewMode>('map');
  const [selectedRack, setSelectedRack] = useState<{
    zone: string;
    rack: string;
  } | null>(null);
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

  useEffect(() => {
    if (initialWarehouseFilter) {
      setWarehouseFilter(initialWarehouseFilter);
      setZoneFilter('all');
      setSelectedRack(null);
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

  const summary = useMemo(
    () => ({
      total: warehouseScoped.length,
      active: warehouseScoped.filter(
        (location) => location.status === 'ACTIVE'
      ).length,
      withStock: warehouseScoped.filter(
        (location) => location.physicalUnits > 0
      ).length,
      inactive: warehouseScoped.filter(
        (location) => location.status === 'INACTIVE'
      ).length,
    }),
    [warehouseScoped]
  );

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
      [
        location.code,
        location.name,
        location.zone,
        location.rack,
        LOCATION_TYPE_LABEL[location.type],
      ]
        .join(' ')
        .toLowerCase()
        .includes(query)
    );
  }, [query, zoneScoped]);

  const mapGroups = useMemo(
    () => groupLocationsByZone(zoneScoped),
    [zoneScoped]
  );

  const selectedRackGroup = useMemo(
    () => findRackGroup(mapGroups, selectedRack),
    [mapGroups, selectedRack]
  );

  useEffect(() => {
    if (selectedRack && !selectedRackGroup) {
      setSelectedRack(null);
    }
  }, [selectedRack, selectedRackGroup]);

  const filteredList = useMemo(() => {
    return zoneScoped.filter((location) => {
      if (typeFilter !== 'all' && location.type !== typeFilter) {
        return false;
      }
      if (statusFilter !== 'all' && location.status !== statusFilter) {
        return false;
      }
      if (query) {
        const haystack = [
          location.code,
          location.name,
          location.zone,
          location.rack,
          LOCATION_TYPE_LABEL[location.type],
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) {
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

  const totalRacks = mapGroups.reduce(
    (sum, group) => sum + group.racks.length,
    0
  );

  const changeWarehouse = (value: string) => {
    setWarehouseFilter(value);
    setZoneFilter('all');
    setSelectedRack(null);
    resetPage();
  };

  const changeZone = (value: string) => {
    setZoneFilter(value);
    setSelectedRack(null);
    resetPage();
  };

  const changeSearch = (value: string) => {
    setSearch(value);
    setSelectedRack(null);
    resetPage();
  };

  const resetFilters = () => {
    setSearch('');
    setZoneFilter('all');
    setTypeFilter('all');
    setStatusFilter('all');
    setSelectedRack(null);
    resetPage();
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

  const renderRackDetail = (rack: RackGroup) => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={() => setSelectedRack(null)}
            className="mb-2 inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a la vista general
          </button>
          <h2 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
            Rack {rack.rack}
          </h2>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-slate-400">
            {rack.zone}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-gray-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            {rack.locations.length}{' '}
            {rack.locations.length === 1 ? 'nivel' : 'niveles'}
          </span>
          <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
            {numberFormatter.format(rack.units)} unidades
          </span>
          <span className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-gray-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            {rack.variants} variantes
          </span>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900 sm:p-5">
        <div className="mx-auto h-1.5 max-w-3xl rounded-full bg-gray-200 dark:bg-slate-700" />
        <div className="mx-auto mt-3 max-w-3xl space-y-2.5">
          {rack.locations.map((location) => {
            const state = getLocationFillState(location);
            return (
              <div key={location.id} className="flex items-center gap-3">
                <div className="w-9 shrink-0 text-center">
                  <p className="text-xs font-semibold uppercase text-gray-400 dark:text-slate-500">
                    {location.level ? `N${location.level}` : '—'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openLocation(location)}
                  className={cn(
                    'flex min-w-0 flex-1 items-center gap-3 rounded-xl border-2 px-4 py-3.5 text-left transition-all hover:shadow-sm',
                    STATE_CARD_CLASS[state]
                  )}
                >
                  <span
                    className={cn(
                      'h-2.5 w-2.5 shrink-0 rounded-full',
                      STATE_DOT_CLASS[state]
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-sm font-semibold text-gray-900 dark:text-slate-100">
                      {location.code}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-slate-400">
                      {location.name || LOCATION_TYPE_LABEL[location.type]}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold text-gray-800 dark:text-slate-200">
                      {numberFormatter.format(location.physicalUnits)} u.
                    </p>
                    <p className="text-xs text-gray-500 dark:text-slate-400">
                      {location.storedVariants}{' '}
                      {location.storedVariants === 1 ? 'variante' : 'variantes'}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-gray-300 dark:text-slate-600" />
                </button>
              </div>
            );
          })}
        </div>
        <div className="mx-auto mt-3 h-1.5 max-w-3xl rounded-full bg-gray-200 dark:bg-slate-700" />
      </div>
      <p className="text-center text-xs text-gray-400 dark:text-slate-500">
        Selecciona un nivel para ver el detalle de la ubicación y su
        mercadería.
      </p>
    </div>
  );

  const renderOverview = () => (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
            Distribución por zonas
          </h2>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-slate-400">
            Selecciona un rack para ver sus niveles o una ubicación para ver su
            mercadería.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Con existencias
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-gray-300 dark:bg-slate-600" />
            Vacía
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-gray-400 dark:bg-slate-500" />
            Inactiva
          </span>
        </div>
      </div>

      {mapGroups.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
          <MapPin className="mx-auto mb-3 h-8 w-8 text-gray-300 dark:text-slate-600" />
          <p className="text-sm font-medium text-gray-700 dark:text-slate-200">
            No hay ubicaciones para los filtros seleccionados.
          </p>
          <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
            Cambia la bodega o la zona, o crea una nueva ubicación.
          </p>
        </div>
      ) : (
        mapGroups.map((group) => (
          <section
            key={group.zone}
            className="rounded-xl border border-gray-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900 sm:p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-gray-900 dark:text-slate-100">
                  {group.zone}
                </h3>
                <p className="mt-0.5 text-sm text-gray-500 dark:text-slate-400">
                  {group.racks.length}{' '}
                  {group.racks.length === 1 ? 'rack' : 'racks'} ·{' '}
                  {group.locationsCount} ubicaciones ·{' '}
                  {numberFormatter.format(group.units)} unidades
                </p>
              </div>
              <span className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                {group.stocked} con existencias
              </span>
            </div>

            {group.racks.length > 0 && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {group.racks.map((rack) => (
                  <RackCard
                    key={rack.key}
                    rack={rack}
                    onSelect={() =>
                      setSelectedRack({
                        zone: group.zone,
                        rack: rack.rack,
                      })
                    }
                  />
                ))}
              </div>
            )}

            {group.otherLocations.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  Otras áreas
                </p>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  {group.otherLocations.map((location) => (
                    <LocationCard
                      key={location.id}
                      location={location}
                      onOpen={openLocation}
                    />
                  ))}
                </div>
              </div>
            )}
          </section>
        ))
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-[1600px] space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
            Ubicaciones de bodega
          </h1>
          <p className="mt-1 text-base text-gray-500 dark:text-slate-400">
            Visualiza y administra los espacios de almacenamiento de tu bodega
            de forma simple.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
          Resumen · {warehouseContext}
        </p>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <SummaryCard label="Ubicaciones" value={summary.total} />
          <SummaryCard
            label="Activas"
            value={summary.active}
            tone="success"
          />
          <SummaryCard
            label="Con existencias"
            value={summary.withStock}
            tone="info"
          />
          <SummaryCard label="Inactivas" value={summary.inactive} />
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
              placeholder="Buscar ubicación, rack, zona o tipo..."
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
              onClick={() => setViewMode('map')}
              className={cn(
                'inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded px-3 text-sm font-medium transition-colors sm:flex-none',
                viewMode === 'map'
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-600 hover:bg-gray-50 dark:text-slate-300 dark:hover:bg-slate-800'
              )}
            >
              <MapIcon className="h-4 w-4" />
              Mapa
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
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
      ) : viewMode === 'map' ? (
        <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[330px_minmax(0,1fr)]">
          <aside className="hidden lg:block">
            <div className="sticky top-4 max-h-[calc(100vh-220px)] overflow-y-auto rounded-xl border border-gray-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                Distribución de bodega
              </p>
              <p className="mt-1 text-xs text-gray-400 dark:text-slate-500">
                {mapGroups.length}{' '}
                {mapGroups.length === 1 ? 'zona' : 'zonas'} · {totalRacks}{' '}
                {totalRacks === 1 ? 'rack' : 'racks'}
              </p>
              <div className="mt-4 space-y-4">
                {mapGroups.map((group) => (
                  <div key={group.zone}>
                    <p className="px-1 text-sm font-semibold text-gray-800 dark:text-slate-200">
                      {group.zone}
                    </p>
                    <p className="mt-0.5 px-1 text-xs text-gray-500 dark:text-slate-400">
                      {group.racks.length}{' '}
                      {group.racks.length === 1 ? 'rack' : 'racks'} ·{' '}
                      {group.locationsCount} ubicaciones
                    </p>
                    {group.racks.length > 0 && (
                      <div className="mt-2 space-y-1.5">
                        {group.racks.map((rack) => {
                          const isSelected =
                            selectedRack?.zone === group.zone &&
                            selectedRack.rack === rack.rack;
                          return (
                            <button
                              key={rack.key}
                              type="button"
                              onClick={() =>
                                setSelectedRack({
                                  zone: group.zone,
                                  rack: rack.rack,
                                })
                              }
                              className={cn(
                                'flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors',
                                isSelected
                                  ? 'border-blue-300 bg-blue-50 dark:border-blue-500/50 dark:bg-blue-500/10'
                                  : 'border-gray-200 hover:border-blue-200 hover:bg-gray-50 dark:border-slate-700 dark:hover:border-blue-500/40 dark:hover:bg-slate-800/60'
                              )}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <span
                                  className={cn(
                                    'h-2 w-2 shrink-0 rounded-full',
                                    rack.stocked > 0
                                      ? 'bg-emerald-500'
                                      : 'bg-gray-300 dark:bg-slate-600'
                                  )}
                                />
                                <span className="truncate text-sm font-medium text-gray-800 dark:text-slate-200">
                                  Rack {rack.rack}
                                </span>
                              </span>
                              <span className="shrink-0 text-xs text-gray-500 dark:text-slate-400">
                                {rack.locations.length} niv. · {rack.units} u.
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </aside>

          <section className="min-w-0">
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
            ) : selectedRackGroup ? (
              renderRackDetail(selectedRackGroup)
            ) : (
              renderOverview()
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
