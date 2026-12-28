// frontend/src/features/warehouse/locations/components/LocationsPageContent.tsx

'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  MapPin,
  MoreVertical,
  Package,
  Pencil,
  Plus,
  Power,
  QrCode,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { DataTablePagination } from '@/components/data-table/DataTablePagination';
import { FilterSelect } from '@/components/filters/FilterSelect';
import { SearchInput } from '@/components/filters/SearchInput';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import { LocationDeactivateDialog } from './LocationDeactivateDialog';
import { LocationDeactivationBlockedDialog } from './LocationDeactivationBlockedDialog';
import { LocationFormSheet } from './LocationFormSheet';
import { LocationReactivateDialog } from './LocationReactivateDialog';

const LOCATION_TYPE_LABEL: Record<LocationType, string> = {
  RACK: 'Rack',
  FLOOR: 'Almacenamiento en piso',
  DISPATCH: 'Despacho',
  UNAVAILABLE: 'No disponibles',
};

const LOCATION_STATUS_LABEL: Record<LocationStatus, string> = {
  ACTIVE: 'Activa',
  INACTIVE: 'Inactiva',
};

const numberFormatter = new Intl.NumberFormat('es-EC');

function StatusIndicator({ status }: { status: LocationStatus }) {
  const active = status === 'ACTIVE';
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-700 dark:text-slate-300">
      <span
        className={cn(
          'h-2 w-2 rounded-full',
          active ? 'bg-emerald-500' : 'bg-gray-400 dark:bg-slate-500'
        )}
      />
      {LOCATION_STATUS_LABEL[status]}
    </span>
  );
}

export function LocationsPageContent({
  initialWarehouseFilter,
}: {
  initialWarehouseFilter?: string | null;
}) {
  const router = useRouter();
  const locations = useLocationStore((state) => state.locations);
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
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(8);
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
      setPageIndex(0);
    }
  }, [initialWarehouseFilter]);

  const summary = useMemo(
    () => ({
      total: locations.length,
      active: locations.filter((location) => location.status === 'ACTIVE')
        .length,
      withStock: locations.filter((location) => location.physicalUnits > 0)
        .length,
      inactive: locations.filter(
        (location) => location.status === 'INACTIVE'
      ).length,
    }),
    [locations]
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

  const zoneOptions = useMemo(
    () =>
      Array.from(new Set(locations.map((location) => location.zone))),
    [locations]
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return locations.filter((location) => {
      if (
        warehouseFilter !== 'all' &&
        location.warehouseCode !== warehouseFilter
      ) {
        return false;
      }
      if (zoneFilter !== 'all' && location.zone !== zoneFilter) {
        return false;
      }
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
          location.warehouseCity,
          location.warehouseCode,
          location.zone,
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
  }, [
    locations,
    search,
    statusFilter,
    typeFilter,
    warehouseFilter,
    zoneFilter,
  ]);

  const pageRows = filtered.slice(
    pageIndex * pageSize,
    pageIndex * pageSize + pageSize
  );
  const resetPage = () => setPageIndex(0);

  const summaryCards = [
    {
      label: 'Total de ubicaciones',
      value: summary.total,
      icon: MapPin,
      className: 'text-gray-500 dark:text-slate-400',
    },
    {
      label: 'Activas',
      value: summary.active,
      icon: CheckCircle2,
      className: 'text-emerald-600 dark:text-emerald-300',
    },
    {
      label: 'Con existencias',
      value: summary.withStock,
      icon: Package,
      className: 'text-blue-600 dark:text-blue-400',
    },
    {
      label: 'Inactivas',
      value: summary.inactive,
      icon: AlertCircle,
      className: 'text-gray-500 dark:text-slate-400',
    },
  ];

  const exportCsv = () => {
    const header = [
      'Código de ubicación',
      'Nombre',
      'Bodega',
      'Zona',
      'Tipo de ubicación',
      'Variantes almacenadas',
      'Unidades físicas',
      'Estado',
    ];
    const lines = [header.join(',')];
    for (const location of filtered) {
      lines.push(
        [
          location.code,
          location.name,
          `${location.warehouseCity} — ${location.warehouseCode}`,
          location.zone,
          LOCATION_TYPE_LABEL[location.type],
          location.storedVariants,
          location.physicalUnits,
          LOCATION_STATUS_LABEL[location.status],
        ]
          .map((value) => `"${String(value).replace(/"/g, '""')}"`)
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
    toast.success('Ubicaciones exportadas.');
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
      toast.error(getApiErrorMessage(error, 'No se pudo desactivar la ubicación.'));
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
      toast.error(getApiErrorMessage(error, 'No se pudo reactivar la ubicación.'));
    }
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
            Ubicaciones de bodega
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
            Administra los espacios físicos de almacenamiento de tus bodegas.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={exportCsv}
            className="gap-1.5"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setEditingLocation(null);
              setPageIndex(0);
              setFormOpen(true);
            }}
            className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            <Plus className="h-3.5 w-3.5" />
            Nueva ubicación
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="flex items-center justify-between rounded-lg border border-gray-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900"
            >
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                  {card.label}
                </p>
                <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-slate-100">
                  {numberFormatter.format(card.value)}
                </p>
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-50 dark:bg-slate-800/60">
                <Icon className={cn('h-4 w-4', card.className)} />
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-gray-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
        <SearchInput
          value={search}
          onChange={(value) => {
            setSearch(value);
            resetPage();
          }}
          placeholder="Buscar por código o nombre de ubicación..."
          className="min-w-[260px] max-w-[420px] flex-1"
        />
        <FilterSelect
          label="Bodega"
          options={[
            { label: 'Todas las bodegas', value: 'all' },
            ...warehouseOptions,
          ]}
          value={warehouseFilter}
          onChange={(value) => {
            setWarehouseFilter(value);
            resetPage();
          }}
          className="w-48"
        />
        <FilterSelect
          label="Zona"
          options={[
            { label: 'Todas las zonas', value: 'all' },
            ...zoneOptions.map((zone) => ({ value: zone, label: zone })),
          ]}
          value={zoneFilter}
          onChange={(value) => {
            setZoneFilter(value);
            resetPage();
          }}
          className="w-44"
        />
        <FilterSelect
          label="Tipo de ubicación"
          options={[
            { label: 'Todos los tipos', value: 'all' },
            ...Object.entries(LOCATION_TYPE_LABEL).map(([value, label]) => ({
              value,
              label,
            })),
          ]}
          value={typeFilter}
          onChange={(value) => {
            setTypeFilter(value as 'all' | LocationType);
            resetPage();
          }}
          className="w-56"
        />
        <FilterSelect
          label="Estado"
          options={[
            { label: 'Todos los estados', value: 'all' },
            { label: 'Activas', value: 'ACTIVE' },
            { label: 'Inactivas', value: 'INACTIVE' },
          ]}
          value={statusFilter}
          onChange={(value) => {
            setStatusFilter(value as 'all' | LocationStatus);
            resetPage();
          }}
          className="w-40"
        />
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setSearch('');
            setWarehouseFilter('all');
            setZoneFilter('all');
            setTypeFilter('all');
            setStatusFilter('all');
            resetPage();
          }}
          className="gap-1.5 text-gray-500 hover:text-gray-700 dark:text-slate-400"
        >
          <X className="h-3.5 w-3.5" />
          Limpiar filtros
        </Button>
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1080px]">
            <thead className="border-b border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800/50">
              <tr>
                <th className="px-4 py-3 text-left text-[10px] font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
                  Código de ubicación
                </th>
                <th className="px-4 py-3 text-left text-[10px] font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
                  Bodega
                </th>
                <th className="px-4 py-3 text-left text-[10px] font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
                  Zona
                </th>
                <th className="px-4 py-3 text-left text-[10px] font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
                  Tipo de ubicación
                </th>
                <th className="px-4 py-3 text-right text-[10px] font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
                  Variantes almacenadas
                </th>
                <th className="px-4 py-3 text-right text-[10px] font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
                  Unidades físicas
                </th>
                <th className="px-4 py-3 text-left text-[10px] font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
                  Estado
                </th>
                <th className="w-12 px-2 py-3" />
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-14 text-center">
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
                    className="border-b border-gray-100 last:border-0 hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                  >
                    <td className="px-4 py-3 text-xs font-semibold">
                      <Link
                        href={`/operations/warehouse/locations/${encodeURIComponent(
                          location.id
                        )}`}
                        className="text-blue-600 hover:underline dark:text-blue-400"
                      >
                        {location.code}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-700 dark:text-slate-300">
                      {location.warehouseCity} — {location.warehouseCode}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600 dark:text-slate-300">
                      {location.zone}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600 dark:text-slate-300">
                      {LOCATION_TYPE_LABEL[location.type]}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-gray-700 dark:text-slate-300">
                      {numberFormatter.format(location.storedVariants)}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-gray-700 dark:text-slate-300">
                      {numberFormatter.format(location.physicalUnits)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusIndicator status={location.status} />
                    </td>
                    <td className="px-2 py-3 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label={`Acciones de ${location.code}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:text-slate-400 dark:hover:bg-slate-800"
                          >
                            <MoreVertical className="h-4 w-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() =>
                              router.push(
                                `/operations/warehouse/locations/${encodeURIComponent(
                                  location.id
                                )}`
                              )
                            }
                          >
                            <Eye className="mr-2 h-4 w-4" />
                            Ver detalle
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => {
                              setEditingLocation(location);
                              setFormOpen(true);
                            }}
                          >
                            <Pencil className="mr-2 h-4 w-4" />
                            Editar ubicación
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => setQrTarget(location)}
                          >
                            <QrCode className="mr-2 h-4 w-4" />
                            Imprimir código QR
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => handleStatusAction(location)}
                          >
                            <Power className="mr-2 h-4 w-4" />
                            {location.status === 'ACTIVE'
                              ? 'Desactivar ubicación'
                              : 'Reactivar ubicación'}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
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
          total={filtered.length}
          onPageChange={(page) => setPageIndex(page - 1)}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPageIndex(0);
          }}
          pageSizeOptions={[8, 16, 32]}
          itemLabel="ubicaciones"
        />
      </div>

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
              router.push(
                `/operations/warehouse/locations/${encodeURIComponent(
                  targetId
                )}`
              );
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
