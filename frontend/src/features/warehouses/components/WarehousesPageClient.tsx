'use client';

import { useState } from 'react';
import {
  MoreHorizontal,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
  Wrench,
  CheckCircle2,
} from 'lucide-react';
import { WarehouseQrLabelDialog } from '@/features/warehouse/components/WarehouseQrLabelDialog';
import { ContificoStatusBadge } from '@/features/warehouse/components/ContificoStatusBadge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { usePermission } from '@/hooks/usePermission';
import {
  useDeleteWarehouse,
  useSyncContificoWarehouses,
  useUpdateWarehouseStatus,
  useWarehouses,
} from '../hooks/useWarehouses';
import type { Warehouse, WarehouseStatus } from '../types/warehouse-types';
import { WarehouseFormDialog } from './WarehouseFormDialog';

function getInitials(firstName: string, lastName: string): string {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
}

function StatusBadge({ status }: { status: WarehouseStatus }) {
  if (status === 'ACTIVE') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
        <span className="h-1.5 w-1.5 rounded-full bg-indigo-600 dark:bg-indigo-400" />
        Activa
      </span>
    );
  }
  if (status === 'MAINTENANCE') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-600 dark:bg-rose-400" />
        Mantenimiento
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600 dark:bg-slate-800 dark:text-slate-400">
      <span className="h-1.5 w-1.5 rounded-full bg-gray-400" />
      Inactiva
    </span>
  );
}

export function WarehousesPageClient() {
  const { can } = usePermission();
  const canCreate = can('warehouses.create');
  const canUpdate = can('warehouses.update');
  const canDelete = can('warehouses.delete');

  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [statusFilter, setStatusFilter] = useState<WarehouseStatus | ''>('');
  const [page, setPage] = useState(1);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState<Warehouse | null>(null);
  const [qrWarehouse, setQrWarehouse] = useState<Warehouse | null>(null);

  const query = useWarehouses({
    page,
    limit: 20,
    search: search.trim() || undefined,
    city: city || undefined,
    status: statusFilter || undefined,
  });

  const statusMutation = useUpdateWarehouseStatus();
  const deleteMutation = useDeleteWarehouse();
  const syncContifico = useSyncContificoWarehouses();

  const items = query.data?.data.items ?? [];
  const summary = query.data?.data.summary ?? {
    total: 0,
    activeCount: 0,
    maintenanceCount: 0,
    inactiveCount: 0,
    connectedCities: 0,
    cities: [],
    totalCapacityM2: 0,
    totalOccupiedM2: 0,
    utilizationPercent: 0,
    totalZones: 0,
  };
  const totalCount = query.data?.meta?.total ?? items.length;

  function openCreate() {
    setEditingWarehouse(null);
    setDialogOpen(true);
  }

  function openEdit(warehouse: Warehouse) {
    setEditingWarehouse(warehouse);
    setDialogOpen(true);
  }

  function handleDelete(warehouse: Warehouse) {
    if (!window.confirm(`¿Eliminar la bodega "${warehouse.name}" (${warehouse.code})?`)) {
      return;
    }
    deleteMutation.mutate(warehouse.id);
  }

  const numberFormatter = new Intl.NumberFormat('es-EC');

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
            Bodegas
          </h1>
          <p className="text-sm text-gray-500 dark:text-slate-400">
            Administra las bodegas, sedes y su capacidad de almacenamiento
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ContificoStatusBadge />
          {canCreate && (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={syncContifico.isPending}
                onClick={() => syncContifico.mutate()}
                className="gap-1.5"
              >
                <RefreshCw
                  className={syncContifico.isPending ? 'h-4 w-4 animate-spin' : 'h-4 w-4'}
                />
                {syncContifico.isPending
                  ? 'Sincronizando...'
                  : 'Sincronizar Contífico'}
              </Button>
              <Button
                type="button"
                onClick={openCreate}
                className="gap-1.5 bg-blue-700 text-white hover:bg-blue-800"
              >
                <Plus className="h-4 w-4" />
                Nueva bodega
              </Button>
            </>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
            Bodegas activas
          </p>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-3xl font-bold text-gray-900 dark:text-slate-100">
              {summary.activeCount}
            </span>
            <span className="text-sm text-gray-500 dark:text-slate-400">
              {summary.connectedCities}{' '}
              {summary.connectedCities === 1 ? 'ciudad conectada' : 'ciudades conectadas'}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
            Capacidad utilizada
          </p>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-3xl font-bold text-gray-900 dark:text-slate-100">
              {summary.utilizationPercent}%
            </span>
            <span className="text-sm text-gray-500 dark:text-slate-400">
              {numberFormatter.format(summary.totalOccupiedM2)} /{' '}
              {numberFormatter.format(summary.totalCapacityM2)} m² ocupados
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
            Zonas y racks
          </p>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-3xl font-bold text-gray-900 dark:text-slate-100">
              {summary.totalZones}
            </span>
            <span className="text-sm text-gray-500 dark:text-slate-400">
              Zonas y racks registrados
            </span>
          </div>
        </div>
      </div>

      {/* Barra de filtros */}
      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[240px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar bodega o código..."
              className="pl-9"
            />
          </div>

          <select
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setPage(1);
            }}
            aria-label="Filtrar por ciudad"
            className="h-9 rounded-md border border-gray-200 bg-white px-3 text-sm text-gray-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="">Ciudad: Todas</option>
            {summary.cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as WarehouseStatus | '');
              setPage(1);
            }}
            aria-label="Filtrar por estado"
            className="h-9 rounded-md border border-gray-200 bg-white px-3 text-sm text-gray-700 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="">Estado: Todas</option>
            <option value="ACTIVE">Activas</option>
            <option value="MAINTENANCE">Mantenimiento</option>
            <option value="INACTIVE">Inactivas</option>
          </select>
        </div>

        {/* Pestañas segmentadas */}
        <div className="inline-flex items-center rounded-lg border border-gray-200 bg-gray-50 p-1 text-xs font-medium dark:border-slate-700 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => {
              setStatusFilter('');
              setPage(1);
            }}
            className={`rounded-md px-3 py-1.5 transition ${
              statusFilter === ''
                ? 'bg-white text-gray-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-gray-600 hover:text-gray-900 dark:text-slate-400'
            }`}
          >
            Todas <span className="ml-1 text-gray-400">{summary.total}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('ACTIVE');
              setPage(1);
            }}
            className={`rounded-md px-3 py-1.5 transition ${
              statusFilter === 'ACTIVE'
                ? 'bg-white text-gray-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-gray-600 hover:text-gray-900 dark:text-slate-400'
            }`}
          >
            Activas <span className="ml-1 text-gray-400">{summary.activeCount}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('MAINTENANCE');
              setPage(1);
            }}
            className={`rounded-md px-3 py-1.5 transition ${
              statusFilter === 'MAINTENANCE'
                ? 'bg-white text-gray-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-gray-600 hover:text-gray-900 dark:text-slate-400'
            }`}
          >
            Mantenimiento <span className="ml-1 text-gray-400">{summary.maintenanceCount}</span>
          </button>
        </div>
      </div>

      {/* Tabla */}
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50/80 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">Código</th>
                <th className="px-4 py-3">Bodega / Sucursal</th>
                <th className="px-4 py-3">Ciudad y dirección</th>
                <th className="px-4 py-3">Capacidad</th>
                <th className="px-4 py-3">Responsable</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
              {query.isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-gray-400">
                    Cargando bodegas...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-gray-500">
                    No hay bodegas registradas con estos filtros.
                  </td>
                </tr>
              ) : (
                items.map((warehouse) => {
                  const locationText = [warehouse.city, warehouse.address]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <tr
                      key={warehouse.id}
                      className="transition hover:bg-gray-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-semibold text-blue-700 dark:text-blue-400">
                        {warehouse.code}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-gray-900 dark:text-slate-100">
                        <div>{warehouse.name}</div>
                        <div className="text-xs font-normal text-gray-500 dark:text-slate-400">
                          {warehouse.branch.name}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-gray-600 dark:text-slate-300">
                        {locationText || (
                          <span className="text-gray-400">Sin dirección registrada</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="h-2 w-24 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
                            <div
                              className="h-full rounded-full bg-blue-700 transition-all dark:bg-blue-500"
                              style={{ width: `${warehouse.occupancyPercent}%` }}
                            />
                          </div>
                          <span className="w-9 text-xs font-medium text-gray-700 dark:text-slate-300">
                            {warehouse.occupancyPercent}%
                          </span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        {warehouse.responsibleUser ? (
                          <div className="flex items-center gap-2">
                            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                              {getInitials(
                                warehouse.responsibleUser.firstName,
                                warehouse.responsibleUser.lastName
                              )}
                            </span>
                            <span className="text-gray-800 dark:text-slate-200">
                              {warehouse.responsibleUser.firstName}{' '}
                              {warehouse.responsibleUser.lastName}
                            </span>
                          </div>
                        ) : (
                          <span className="text-gray-400">Sin asignar</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <StatusBadge status={warehouse.status} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <MoreHorizontal className="h-4 w-4" />
                              <span className="sr-only">Acciones</span>
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setQrWarehouse(warehouse)}>
                              <QrCode className="mr-2 h-4 w-4" />
                              Imprimir código QR
                            </DropdownMenuItem>
                            {canUpdate && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => openEdit(warehouse)}>
                                  <Pencil className="mr-2 h-4 w-4" />
                                  Editar bodega
                                </DropdownMenuItem>
                                {warehouse.status !== 'ACTIVE' && (
                                  <DropdownMenuItem
                                    onClick={() =>
                                      statusMutation.mutate({
                                        id: warehouse.id,
                                        status: 'ACTIVE',
                                      })
                                    }
                                  >
                                    <CheckCircle2 className="mr-2 h-4 w-4" />
                                    Marcar como Activa
                                  </DropdownMenuItem>
                                )}
                                {warehouse.status !== 'MAINTENANCE' && (
                                  <DropdownMenuItem
                                    onClick={() =>
                                      statusMutation.mutate({
                                        id: warehouse.id,
                                        status: 'MAINTENANCE',
                                      })
                                    }
                                  >
                                    <Wrench className="mr-2 h-4 w-4" />
                                    Pasar a Mantenimiento
                                  </DropdownMenuItem>
                                )}
                              </>
                            )}
                            {canDelete && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() => handleDelete(warehouse)}
                                  className="text-rose-600 focus:text-rose-600"
                                >
                                  <Trash2 className="mr-2 h-4 w-4" />
                                  Eliminar
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-gray-200 px-4 py-3 text-xs text-gray-500 dark:border-slate-800 dark:text-slate-400">
          <span>
            Mostrando {items.length === 0 ? 0 : 1}–{items.length} de {totalCount} bodegas
          </span>
        </div>
      </div>

      <WarehouseFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        warehouse={editingWarehouse}
      />

      {qrWarehouse && (
        <WarehouseQrLabelDialog
          open={Boolean(qrWarehouse)}
          onOpenChange={(next) => {
            if (!next) {
              setQrWarehouse(null);
            }
          }}
          labelCode={qrWarehouse.code}
          subtitle={`${qrWarehouse.name}${qrWarehouse.city ? ` · ${qrWarehouse.city}` : ''}`}
        />
      )}
    </div>
  );
}
