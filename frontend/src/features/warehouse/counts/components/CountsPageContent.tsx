// frontend/src/features/warehouse/counts/components/CountsPageContent.tsx

'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Download,
  Eye,
  MoreVertical,
  Play,
  Plus,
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
import { useCountStore } from '../stores/count-store';
import type {
  CountStatus,
  CountType,
  InventoryCount,
} from '../types/inventory-count.types';
import {
  COUNT_TYPE_LABEL,
  COUNT_WAREHOUSES,
} from '../utils/count-catalog';
import { NewCountSheet } from './NewCountSheet';
import {
  COUNT_STATUS_META,
  CountStatusBadge,
} from './CountStatusBadge';

const numberFormatter = new Intl.NumberFormat('es-EC');

function formatDate(value: string): string {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat('es-EC', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
    .format(date)
    .replace('.', '');
}

function progressPercentage(count: InventoryCount): number {
  if (count.estimatedRecords <= 0) {
    return 0;
  }
  return Math.min(
    100,
    Math.round((count.countedRecords / count.estimatedRecords) * 100)
  );
}

function progressColor(status: CountStatus): string {
  if (status === 'PENDING') {
    return 'bg-gray-300 dark:bg-slate-600';
  }
  if (status === 'IN_PROGRESS') {
    return 'bg-blue-600 dark:bg-blue-500';
  }
  return 'bg-emerald-500 dark:bg-emerald-400';
}

function CountProgress({ count }: { count: InventoryCount }) {
  const percentage = progressPercentage(count);
  return (
    <div className="flex min-w-[120px] items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
        <div
          className={cn('h-1.5 rounded-full', progressColor(count.status))}
          style={{ width: `${percentage}%` }}
        />
      </div>
      <span className="w-12 shrink-0 text-right text-[10px] text-gray-500 dark:text-slate-400">
        {numberFormatter.format(count.countedRecords)}/
        {numberFormatter.format(count.estimatedRecords)}
      </span>
    </div>
  );
}

export function CountsPageContent() {
  const router = useRouter();
  const counts = useCountStore((state) => state.counts);
  const fetchCounts = useCountStore((state) => state.fetchCounts);
  const startCount = useCountStore((state) => state.startCount);

  useEffect(() => {
    void fetchCounts().catch(() => {
      toast.error('No se pudieron cargar los conteos.');
    });
  }, [fetchCounts]);
  const [search, setSearch] = useState('');
  const [warehouseFilter, setWarehouseFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | CountType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | CountStatus>('all');
  const [period, setPeriod] = useState<'30' | '90' | 'all'>('30');
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(6);
  const [createOpen, setCreateOpen] = useState(false);

  const summary = useMemo(() => {
    const result: Record<CountStatus, number> = {
      PENDING: 0,
      IN_PROGRESS: 0,
      REVIEW: 0,
      COMPLETED: 0,
    };
    for (const count of counts) {
      result[count.status] += 1;
    }
    return result;
  }, [counts]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const cutoff =
      period === 'all'
        ? null
        : Date.now() - Number(period) * 24 * 60 * 60 * 1000;
    return counts.filter((count) => {
      if (
        warehouseFilter !== 'all' &&
        count.warehouse.code !== warehouseFilter
      ) {
        return false;
      }
      if (typeFilter !== 'all' && count.type !== typeFilter) {
        return false;
      }
      if (statusFilter !== 'all' && count.status !== statusFilter) {
        return false;
      }
      if (cutoff) {
        const date = new Date(`${count.scheduledDate}T12:00:00`);
        if (!Number.isNaN(date.getTime()) && date.getTime() < cutoff) {
          return false;
        }
      }
      if (query) {
        const haystack = [
          count.code,
          count.responsible,
          count.warehouse.city,
          count.warehouse.code,
          COUNT_TYPE_LABEL[count.type],
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [counts, period, search, statusFilter, typeFilter, warehouseFilter]);

  const pageRows = filtered.slice(
    pageIndex * pageSize,
    pageIndex * pageSize + pageSize
  );
  const resetPage = () => setPageIndex(0);

  const summaryCards: Array<{
    status: CountStatus;
    label: string;
    icon: typeof Clock;
    className: string;
  }> = [
    {
      status: 'PENDING',
      label: 'Pendientes',
      icon: Clock,
      className: 'text-amber-600 dark:text-amber-300',
    },
    {
      status: 'IN_PROGRESS',
      label: 'En conteo',
      icon: ClipboardList,
      className: 'text-blue-600 dark:text-blue-300',
    },
    {
      status: 'REVIEW',
      label: 'En revisión',
      icon: ClipboardCheck,
      className: 'text-violet-600 dark:text-violet-300',
    },
    {
      status: 'COMPLETED',
      label: 'Completados',
      icon: CheckCircle2,
      className: 'text-emerald-600 dark:text-emerald-300',
    },
  ];

  const exportCsv = () => {
    const header = [
      'Conteo',
      'Bodega',
      'Tipo',
      'Responsable',
      'Fecha',
      'Progreso',
      'Diferencias',
      'Estado',
    ];
    const lines = [header.join(',')];
    for (const count of filtered) {
      lines.push(
        [
          count.code,
          `${count.warehouse.city} — ${count.warehouse.code}`,
          COUNT_TYPE_LABEL[count.type],
          count.responsible,
          count.scheduledDate,
          `${count.countedRecords}/${count.estimatedRecords}`,
          count.differences ?? '',
          COUNT_STATUS_META[count.status].label,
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
    link.download = `conteos-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Conteos exportados.');
  };

  const handleStart = (count: InventoryCount) => {
    startCount(count.code);
    toast.success('Conteo iniciado correctamente.', {
      description: `${count.code} ahora está en conteo en ${count.warehouse.city} — ${count.warehouse.code}.`,
    });
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
            Conteos de inventario
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
            Gestiona y verifica las existencias físicas de tus bodegas.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Conectado con Contifico
          </span>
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
              setPageIndex(0);
              setCreateOpen(true);
            }}
            className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            <Plus className="h-3.5 w-3.5" />
            Nuevo conteo
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.status}
              type="button"
              onClick={() => {
                setStatusFilter((current) =>
                  current === card.status ? 'all' : card.status
                );
                resetPage();
              }}
              className="flex items-center justify-between rounded-lg border border-gray-200 bg-white px-4 py-3 text-left transition-colors hover:border-blue-200 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-800"
            >
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                  {card.label}
                </p>
                <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-slate-100">
                  {numberFormatter.format(summary[card.status])}
                </p>
              </div>
              <Icon className={cn('h-5 w-5', card.className)} />
            </button>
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
          placeholder="Buscar por código o responsable..."
          className="min-w-[260px] max-w-[340px] flex-1"
        />
        <FilterSelect
          label="Bodega"
          options={[
            { label: 'Todas las bodegas', value: 'all' },
            ...COUNT_WAREHOUSES.map((warehouse) => ({
              value: warehouse.code,
              label: `${warehouse.city} — ${warehouse.code}`,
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
          label="Tipo de conteo"
          options={[
            { label: 'Todos los tipos', value: 'all' },
            ...Object.entries(COUNT_TYPE_LABEL).map(([value, label]) => ({
              value,
              label,
            })),
          ]}
          value={typeFilter}
          onChange={(value) => {
            setTypeFilter(value as 'all' | CountType);
            resetPage();
          }}
          className="w-52"
        />
        <FilterSelect
          label="Estado"
          options={[
            { label: 'Todos los estados', value: 'all' },
            ...Object.entries(COUNT_STATUS_META).map(([value, meta]) => ({
              value,
              label: meta.label,
            })),
          ]}
          value={statusFilter}
          onChange={(value) => {
            setStatusFilter(value as 'all' | CountStatus);
            resetPage();
          }}
          className="w-48"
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
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setSearch('');
            setWarehouseFilter('all');
            setTypeFilter('all');
            setStatusFilter('all');
            setPeriod('30');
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
                  'Conteo',
                  'Bodega',
                  'Tipo',
                  'Responsable',
                  'Fecha',
                  'Progreso',
                  'Diferencias',
                  'Estado',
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
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-14 text-center">
                    <ClipboardList className="mx-auto mb-2 h-7 w-7 text-gray-300 dark:text-slate-600" />
                    <p className="text-sm font-medium text-gray-700 dark:text-slate-200">
                      No hay conteos para los filtros seleccionados.
                    </p>
                  </td>
                </tr>
              ) : (
                pageRows.map((count) => (
                  <tr
                    key={count.id}
                    onClick={() =>
                      router.push(
                        `/operations/warehouse/counts/${encodeURIComponent(
                          count.code
                        )}`
                      )
                    }
                    className="cursor-pointer border-b border-gray-100 transition-colors last:border-0 hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                  >
                    <td className="px-4 py-3">
                      <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                        {count.code}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-700 dark:text-slate-300">
                      {count.warehouse.city} — {count.warehouse.code}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600 dark:text-slate-300">
                      {COUNT_TYPE_LABEL[count.type]}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600 dark:text-slate-300">
                      {count.responsible}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600 dark:text-slate-300">
                      {formatDate(count.scheduledDate)}
                    </td>
                    <td className="px-4 py-3">
                      <CountProgress count={count} />
                    </td>
                    <td
                      className={cn(
                        'px-4 py-3 text-xs',
                        count.differences === null
                          ? 'text-gray-400 dark:text-slate-500'
                          : count.differences > 0
                            ? 'font-medium text-amber-600 dark:text-amber-300'
                            : 'text-gray-600 dark:text-slate-300'
                      )}
                    >
                      {count.differences === null ? '—' : count.differences}
                    </td>
                    <td className="px-4 py-3">
                      <CountStatusBadge status={count.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            onClick={(event) => event.stopPropagation()}
                            aria-label={`Acciones de ${count.code}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:text-slate-400 dark:hover:bg-slate-800"
                          >
                            <MoreVertical className="h-4 w-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="end"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <DropdownMenuItem
                            onClick={() =>
                              router.push(
                                `/operations/warehouse/counts/${encodeURIComponent(
                                  count.code
                                )}`
                              )
                            }
                          >
                            <Eye className="mr-2 h-4 w-4" />
                            Ver detalle
                          </DropdownMenuItem>
                          {count.status === 'PENDING' && (
                            <DropdownMenuItem
                              onClick={() => handleStart(count)}
                            >
                              <Play className="mr-2 h-4 w-4" />
                              Iniciar conteo
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            onClick={() =>
                              toast('Alcance del conteo', {
                                description: `${count.code} · ${COUNT_TYPE_LABEL[count.type]} · ${count.estimatedRecords} registros estimados.`,
                              })
                            }
                          >
                            <Download className="mr-2 h-4 w-4" />
                            Exportar alcance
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
          pageSizeOptions={[6, 10, 20]}
          itemLabel="conteos"
        />
      </div>

      <NewCountSheet open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}
