// frontend/src/features/warehouse/movements/components/MovementsPageContent.tsx

'use client';

import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Ban,
  Bookmark,
  CheckCircle2,
  Download,
  MoreHorizontal,
  Package,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Unlock,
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
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { useMovementRows } from '../hooks/useMovementRows';
import type { MovementKind, MovementRow, MovementSyncStatus } from '../types/movement.types';
import { InventoryAdjustmentSheet } from './InventoryAdjustmentSheet';
import { InventoryBlockSheet } from './InventoryBlockSheet';
import { InventoryReleaseSheet } from './InventoryReleaseSheet';
import { InventoryTransferSheet } from './InventoryTransferSheet';
import { MovementDetailSheet } from './MovementDetailSheet';
import { NewMovementDialog, type NewMovementKind } from './NewMovementDialog';

const numberFormatter = new Intl.NumberFormat('es-EC');

const KIND_META: Record<
  MovementKind,
  {
    label: string;
    icon: ComponentType<{ className?: string }>;
    className: string;
  }
> = {
  RESERVATION: {
    label: 'Reserva de pedido',
    icon: Bookmark,
    className: 'text-blue-600 dark:text-blue-400',
  },
  AUTHORIZATION: {
    label: 'Autorización de preparación',
    icon: CheckCircle2,
    className: 'text-blue-600 dark:text-blue-400',
  },
  TRANSFER: {
    label: 'Reubicación',
    icon: ArrowLeftRight,
    className: 'text-gray-500 dark:text-slate-400',
  },
  IN: {
    label: 'Ingreso',
    icon: ArrowDown,
    className: 'text-emerald-600 dark:text-emerald-400',
  },
  OUT: {
    label: 'Salida',
    icon: ArrowUp,
    className: 'text-red-600 dark:text-red-400',
  },
  BLOCK: {
    label: 'Bloqueo por daños',
    icon: Ban,
    className: 'text-red-600 dark:text-red-400',
  },
  RELEASE: {
    label: 'Liberación de unidades',
    icon: Unlock,
    className: 'text-emerald-600 dark:text-emerald-400',
  },
  ADJUSTMENT: {
    label: 'Ajuste',
    icon: SlidersHorizontal,
    className: 'text-amber-600 dark:text-amber-400',
  },
};

const SYNC_META: Record<
  MovementSyncStatus,
  { label: string; dot: string; className: string }
> = {
  CONTIFICO: {
    label: 'Sincronizado',
    dot: 'bg-emerald-500',
    className: 'text-emerald-700 dark:text-emerald-300',
  },
  ERP: {
    label: 'Solo ERP',
    dot: 'bg-gray-400',
    className: 'text-gray-500 dark:text-slate-400',
  },
};

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat('es-EC', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(date)
    .replace('.', '');
}

function quantityLabel(row: MovementRow): string {
  if (row.kind === 'ADJUSTMENT') {
    const sign = row.quantity >= 0 ? '+' : '-';
    return `${sign}${numberFormatter.format(Math.abs(row.quantity))}`;
  }
  if (row.kind === 'IN' || row.kind === 'RELEASE') {
    return `+${numberFormatter.format(row.quantity)}`;
  }
  if (row.kind === 'OUT' || row.kind === 'BLOCK') {
    return `-${numberFormatter.format(row.quantity)}`;
  }
  return numberFormatter.format(row.quantity);
}

function quantityClass(row: MovementRow): string {
  if (row.kind === 'ADJUSTMENT') {
    return row.quantity >= 0
      ? 'text-emerald-700 dark:text-emerald-300'
      : 'text-red-600 dark:text-red-400';
  }
  if (row.kind === 'IN' || row.kind === 'RELEASE') {
    return 'text-emerald-700 dark:text-emerald-300';
  }
  if (row.kind === 'OUT' || row.kind === 'BLOCK') {
    return 'text-red-600 dark:text-red-400';
  }
  return 'text-gray-800 dark:text-slate-200';
}

export function MovementsPageContent() {
  const router = useRouter();
  const {
    rows,
    summary,
    warehouses,
    products,
    distributions,
    defaultWarehouseId,
    reservedBySku,
    registerMovement,
    movements,
    isLoading,
    isError,
    refetch,
  } = useMovementRows();
  const [search, setSearch] = useState('');
  const [warehouseFilter, setWarehouseFilter] = useState('all');
  const [kindFilter, setKindFilter] = useState<'all' | MovementKind>('all');
  const [period, setPeriod] = useState<'30' | '90' | 'all'>('30');
  const [syncFilter, setSyncFilter] = useState<'all' | MovementSyncStatus>('all');
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [selected, setSelected] = useState<MovementRow | null>(null);
  const [newMovementOpen, setNewMovementOpen] = useState(false);
  const [adjustmentOpen, setAdjustmentOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [releaseOpen, setReleaseOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const query = params.get('search');
    if (query) {
      setSearch(query);
    }
  }, []);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const cutoff =
      period === 'all' ? null : Date.now() - Number(period) * 24 * 60 * 60 * 1000;
    return rows.filter((row) => {
      if (warehouseFilter !== 'all' && row.warehouseId !== warehouseFilter) {
        return false;
      }
      if (kindFilter !== 'all' && row.kind !== kindFilter) {
        return false;
      }
      if (syncFilter !== 'all' && row.syncStatus !== syncFilter) {
        return false;
      }
      if (cutoff && new Date(row.occurredAt).getTime() < cutoff) {
        return false;
      }
      if (query) {
        const haystack = [
          row.code,
          row.productName,
          row.productSku,
          row.variantSku,
          row.reference,
          row.responsible,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [kindFilter, period, rows, search, syncFilter, warehouseFilter]);

  const pageRows = filtered.slice(pageIndex * pageSize, pageIndex * pageSize + pageSize);
  const resetPage = () => setPageIndex(0);

  const exportCsv = () => {
    const header = [
      'Movimiento',
      'Fecha',
      'Producto',
      'SKU',
      'Bodega',
      'Tipo',
      'Cantidad',
      'Referencia',
      'Responsable',
      'Sincronización',
    ];
    const lines = [header.join(',')];
    for (const row of filtered) {
      lines.push(
        [
          row.code,
          formatDateTime(row.occurredAt),
          row.productName,
          row.variantSku,
          row.warehouseCode ?? '',
          KIND_META[row.kind].label,
          quantityLabel(row),
          row.reference,
          row.responsible,
          SYNC_META[row.syncStatus].label,
        ]
          .map((value) => `"${String(value).replace(/"/g, '""')}"`)
          .join(',')
      );
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `movimientos-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Movimientos exportados.');
  };

  const summaryCards = [
    {
      label: 'Total de movimientos',
      value: summary.total,
      icon: ArrowLeftRight,
      className: 'text-gray-500 dark:text-slate-400',
    },
    {
      label: 'Ingresos',
      value: summary.ingress,
      icon: ArrowDown,
      className: 'text-emerald-600 dark:text-emerald-300',
    },
    {
      label: 'Salidas',
      value: summary.egress,
      icon: ArrowUp,
      className: 'text-red-600 dark:text-red-300',
    },
    {
      label: 'Pendientes de sincronización',
      value: summary.pendingSync,
      icon: RefreshCw,
      className: 'text-amber-600 dark:text-amber-300',
      filter: true,
    },
  ];

  return (
    <div className="mx-auto max-w-[1600px] space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
            Movimientos
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
            Consulta el historial de operaciones y ajustes de inventario.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Conectado con Contifico
          </span>
          <Button variant="outline" size="sm" onClick={exportCsv} className="gap-1.5">
            <Download className="h-3.5 w-3.5" />
            Exportar
          </Button>
          <Button
            size="sm"
            onClick={() => setNewMovementOpen(true)}
            className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            <Plus className="h-3.5 w-3.5" />
            Nuevo movimiento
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
                <p className="mt-1 flex items-center gap-2 text-xl font-semibold text-gray-900 dark:text-slate-100">
                  {numberFormatter.format(card.value)}
                  {card.filter && (
                    <button
                      type="button"
                      onClick={() => {
                        setSyncFilter('ERP');
                        resetPage();
                      }}
                      className="text-[10px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      Filtrar
                    </button>
                  )}
                </p>
              </div>
              <Icon className={cn('h-5 w-5', card.className)} />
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
          placeholder="Buscar por producto, SKU o referencia..."
          className="min-w-[260px] max-w-[360px] flex-1"
        />
        <FilterSelect
          label="Bodega"
          options={[
            { label: 'Todas', value: 'all' },
            ...warehouses.map((warehouse) => ({
              label: `${warehouse.code} — ${warehouse.name}`,
              value: warehouse.id,
            })),
          ]}
          value={warehouseFilter}
          onChange={(value) => {
            setWarehouseFilter(value);
            resetPage();
          }}
          className="w-48"
        />
        <FilterSelect
          label="Tipo"
          options={[
            { label: 'Todos', value: 'all' },
            { label: 'Reservas', value: 'RESERVATION' },
            { label: 'Reubicaciones', value: 'TRANSFER' },
            { label: 'Ingresos', value: 'IN' },
            { label: 'Salidas', value: 'OUT' },
            { label: 'Bloqueos', value: 'BLOCK' },
            { label: 'Liberaciones', value: 'RELEASE' },
            { label: 'Ajustes', value: 'ADJUSTMENT' },
          ]}
          value={kindFilter}
          onChange={(value) => {
            setKindFilter(value as 'all' | MovementKind);
            resetPage();
          }}
          className="w-44"
        />
        <FilterSelect
          label="Periodo"
          options={[
            { label: 'Últimos 30 días', value: '30' },
            { label: 'Últimos 90 días', value: '90' },
            { label: 'Todo', value: 'all' },
          ]}
          value={period}
          onChange={(value) => {
            setPeriod(value as '30' | '90' | 'all');
            resetPage();
          }}
          className="w-44"
        />
        <FilterSelect
          label="Sync"
          options={[
            { label: 'Todas', value: 'all' },
            { label: 'Sincronizado', value: 'CONTIFICO' },
            { label: 'Solo ERP', value: 'ERP' },
          ]}
          value={syncFilter}
          onChange={(value) => {
            setSyncFilter(value as 'all' | MovementSyncStatus);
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
            setKindFilter('all');
            setPeriod('30');
            setSyncFilter('all');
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
          <table className="w-full min-w-[1000px]">
            <thead className="border-b border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800/50">
              <tr>
                {[
                  'Movimiento',
                  'Producto / SKU',
                  'Bodega',
                  'Tipo de movimiento',
                  'Cantidad',
                  'Referencia',
                  'Responsable',
                  'Sincronización',
                  '',
                ].map((header) => (
                  <th
                    key={header}
                    className="px-4 py-3 text-left text-[10px] font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400"
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-xs text-gray-500 dark:text-slate-400">
                    Cargando movimientos...
                  </td>
                </tr>
              ) : isError ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center">
                    <p className="text-xs text-gray-500 dark:text-slate-400">
                      No se pudieron cargar los movimientos.
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void refetch()}
                      className="mt-2 gap-1.5"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Reintentar
                    </Button>
                  </td>
                </tr>
              ) : pageRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-14 text-center">
                    <ArrowLeftRight className="mx-auto mb-2 h-7 w-7 text-gray-300 dark:text-slate-600" />
                    <p className="text-sm font-medium text-gray-700 dark:text-slate-200">
                      Sin movimientos
                    </p>
                    <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                      Los movimientos aparecen al reservar pedidos o actualizar ubicaciones.
                    </p>
                  </td>
                </tr>
              ) : (
                pageRows.map((row) => {
                  const kindMeta = KIND_META[row.kind];
                  const Icon = kindMeta.icon;
                  const syncMeta = SYNC_META[row.syncStatus];
                  return (
                    <tr
                      key={row.id}
                      onClick={() => setSelected(row)}
                      className="cursor-pointer border-b border-gray-100 transition-colors last:border-0 hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                    >
                      <td className="px-4 py-3">
                        <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                          {row.code}
                        </p>
                        <p className="mt-0.5 text-[10px] text-gray-400 dark:text-slate-500">
                          {formatDateTime(row.occurredAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded border border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800">
                            {row.imageUrl ? (
                              <span
                                className="h-full w-full bg-cover bg-center"
                                style={{ backgroundImage: `url("${row.imageUrl}")` }}
                              />
                            ) : (
                              <Package className="h-3.5 w-3.5 text-gray-400 dark:text-slate-500" />
                            )}
                          </span>
                          <div>
                            <p className="text-xs font-medium text-gray-900 dark:text-slate-100">
                              {row.productName}
                            </p>
                            <p className="text-[10px] uppercase text-gray-400 dark:text-slate-500">
                              {row.variantSku}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-600 dark:text-slate-300">
                        {row.warehouseCode ?? '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span className={cn('inline-flex items-center gap-1.5 text-xs', kindMeta.className)}>
                          <Icon className="h-3.5 w-3.5" />
                          {kindMeta.label}
                        </span>
                      </td>
                      <td className={cn('px-4 py-3 text-right text-xs font-semibold', quantityClass(row))}>
                        {quantityLabel(row)}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-600 dark:text-slate-300">
                        {row.reference}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-600 dark:text-slate-300">
                        {row.responsible}
                      </td>
                      <td className="px-4 py-3">
                        <span className={cn('inline-flex items-center gap-1.5 text-[10px]', syncMeta.className)}>
                          <span className={cn('h-1.5 w-1.5 rounded-full', syncMeta.dot)} />
                          {syncMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              onClick={(event) => event.stopPropagation()}
                              aria-label={`Acciones de ${row.code}`}
                              className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:text-slate-500 dark:hover:bg-slate-800"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            onClick={(event) => event.stopPropagation()}
                          >
                            <DropdownMenuItem onClick={() => setSelected(row)}>
                              <Bookmark className="mr-2 h-4 w-4" />
                              Ver detalle
                            </DropdownMenuItem>
                            {row.orderNumber && (
                              <DropdownMenuItem
                                onClick={() =>
                                  router.push(
                                    `/operations/orders/${encodeURIComponent(
                                      row.orderNumber!
                                    )}`
                                  )
                                }
                              >
                                <Package className="mr-2 h-4 w-4" />
                                Ver pedido de origen
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem
                              onClick={() =>
                                toast('Sincronización', {
                                  description:
                                    'La consulta de sincronización con Contifico se conectará al backend.',
                                })
                              }
                            >
                              <RefreshCw className="mr-2 h-4 w-4" />
                              Consultar sincronización
                            </DropdownMenuItem>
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

        <DataTablePagination
          page={pageIndex + 1}
          pageSize={pageSize}
          total={filtered.length}
          onPageChange={(page) => setPageIndex(page - 1)}
          onPageSizeChange={(size) => { setPageSize(size); setPageIndex(0); }}
          itemLabel="movimientos"
        />
      </div>

      <MovementDetailSheet
        movement={selected}
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) {
            setSelected(null);
          }
        }}
      />

      <NewMovementDialog
        open={newMovementOpen}
        onOpenChange={setNewMovementOpen}
        onSelect={(kind: NewMovementKind) => {
          setNewMovementOpen(false);
          if (kind === 'ADJUSTMENT') {
            setAdjustmentOpen(true);
            return;
          }
          if (kind === 'BLOCK') {
            setBlockOpen(true);
            return;
          }
          if (kind === 'RELEASE') {
            setReleaseOpen(true);
            return;
          }
          setTransferOpen(true);
        }}
      />

      <InventoryAdjustmentSheet
        open={adjustmentOpen}
        onOpenChange={setAdjustmentOpen}
        products={products}
        warehouses={warehouses}
        distributions={distributions}
        defaultWarehouseId={defaultWarehouseId}
        reservedBySku={reservedBySku}
        onRegister={registerMovement}
      />

      <InventoryBlockSheet
        open={blockOpen}
        onOpenChange={setBlockOpen}
        products={products}
        warehouses={warehouses}
        distributions={distributions}
        defaultWarehouseId={defaultWarehouseId}
        reservedBySku={reservedBySku}
        onRegister={registerMovement}
      />

      <InventoryReleaseSheet
        open={releaseOpen}
        onOpenChange={setReleaseOpen}
        products={products}
        warehouses={warehouses}
        distributions={distributions}
        defaultWarehouseId={defaultWarehouseId}
        reservedBySku={reservedBySku}
        movements={movements}
        onRegister={registerMovement}
      />

      <InventoryTransferSheet
        open={transferOpen}
        onOpenChange={setTransferOpen}
        products={products}
        warehouses={warehouses}
        distributions={distributions}
        defaultWarehouseId={defaultWarehouseId}
        reservedBySku={reservedBySku}
        movements={movements}
        onRegister={registerMovement}
      />
    </div>
  );
}
