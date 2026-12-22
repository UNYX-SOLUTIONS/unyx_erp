// frontend/src/features/warehouse/transfers/components/TransfersPageContent.tsx

'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Clock,
  Download,
  History,
  MoreVertical,
  Package,
  PackageCheck,
  Pencil,
  Plus,
  Truck,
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
import { ContificoStatusBadge } from '@/features/warehouse/components/ContificoStatusBadge';
import { useInventoryWarehouses } from '@/features/warehouse/inventory/hooks/useInventoryData';
import { useTransferStore } from '../stores/transfer-store';
import type {
  TransferStatus,
  TransferType,
  WarehouseTransfer,
} from '../types/transfer.types';
import { NewTransferSheet } from './NewTransferSheet';
import { TRANSFER_STATUS_META } from './TransferStatusBadge';

const numberFormatter = new Intl.NumberFormat('es-EC');

function formatDate(value: string | null): string {
  if (!value) {
    return '—';
  }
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

function transferUnits(transfer: WarehouseTransfer): number {
  return transfer.items.reduce((sum, item) => sum + item.requested, 0);
}

export function TransfersPageContent() {
  const router = useRouter();
  const transfers = useTransferStore((state) => state.transfers);
  const fetchTransfers = useTransferStore((state) => state.fetchTransfers);
  const { warehouses } = useInventoryWarehouses();

  useEffect(() => {
    void fetchTransfers().catch(() => {
      toast.error('No se pudieron cargar las transferencias.');
    });
  }, [fetchTransfers]);
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [destFilter, setDestFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | TransferStatus>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | TransferType>('all');
  const [period, setPeriod] = useState<'30' | '90' | 'all'>('30');
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingTransfer, setEditingTransfer] = useState<WarehouseTransfer | null>(null);

  const warehouseOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const wh of warehouses) {
      map.set(wh.code, `${wh.code} — ${wh.name}`);
    }
    for (const transfer of transfers) {
      if (!map.has(transfer.source.code)) {
        map.set(transfer.source.code, `${transfer.source.code} — ${transfer.source.name}`);
      }
      if (!map.has(transfer.destination.code)) {
        map.set(
          transfer.destination.code,
          `${transfer.destination.code} — ${transfer.destination.name}`
        );
      }
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [transfers, warehouses]);

  const summary = useMemo(() => {
    const counts: Record<TransferStatus, number> = {
      PENDING: 0,
      PREPARING: 0,
      IN_TRANSIT: 0,
      PENDING_RECEIPT: 0,
      COMPLETED: 0,
      WITH_DIFFERENCES: 0,
    };
    for (const transfer of transfers) {
      counts[transfer.status] += 1;
    }
    return counts;
  }, [transfers]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const cutoff =
      period === 'all' ? null : Date.now() - Number(period) * 24 * 60 * 60 * 1000;
    return transfers.filter((transfer) => {
      if (sourceFilter !== 'all' && transfer.source.code !== sourceFilter) {
        return false;
      }
      if (destFilter !== 'all' && transfer.destination.code !== destFilter) {
        return false;
      }
      if (statusFilter !== 'all' && transfer.status !== statusFilter) {
        return false;
      }
      if (typeFilter !== 'all' && transfer.type !== typeFilter) {
        return false;
      }
      if (cutoff && new Date(transfer.requestDate).getTime() < cutoff) {
        return false;
      }
      if (query) {
        const haystack = [
          transfer.code,
          transfer.orderNumber,
          transfer.source.city,
          transfer.source.code,
          transfer.destination.city,
          transfer.destination.code,
          ...transfer.items.flatMap((item) => [item.productName, item.sku]),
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
  }, [
    destFilter,
    period,
    search,
    sourceFilter,
    statusFilter,
    transfers,
    typeFilter,
  ]);

  const pageRows = filtered.slice(pageIndex * pageSize, pageIndex * pageSize + pageSize);
  const resetPage = () => setPageIndex(0);

  const summaryCards: Array<{
    status: TransferStatus;
    label: string;
    count: number;
    icon: typeof Clock;
    className: string;
  }> = [
    {
      status: 'PENDING',
      label: 'Pendientes',
      count: summary.PENDING,
      icon: Clock,
      className: 'text-amber-600 dark:text-amber-300',
    },
    {
      status: 'PREPARING',
      label: 'En preparación',
      count: summary.PREPARING,
      icon: Package,
      className: 'text-blue-600 dark:text-blue-300',
    },
    {
      status: 'IN_TRANSIT',
      label: 'En tránsito',
      count: summary.IN_TRANSIT,
      icon: Truck,
      className: 'text-violet-600 dark:text-violet-300',
    },
    {
      status: 'PENDING_RECEIPT',
      label: 'Pendientes de recepción',
      count: summary.PENDING_RECEIPT,
      icon: PackageCheck,
      className: 'text-sky-600 dark:text-sky-300',
    },
  ];

  const exportCsv = () => {
    const header = [
      'Transferencia',
      'Pedido',
      'Origen',
      'Destino',
      'Tipo',
      'Unidades',
      'Fecha',
      'Estado',
    ];
    const lines = [header.join(',')];
    for (const transfer of filtered) {
      lines.push(
        [
          transfer.code,
          transfer.orderNumber ?? '',
          `${transfer.source.city} — ${transfer.source.code}`,
          `${transfer.destination.city} — ${transfer.destination.code}`,
          transfer.type === 'ORDER' ? 'Por pedido' : 'Interna',
          transferUnits(transfer),
          transfer.shipDate ?? transfer.requestDate,
          TRANSFER_STATUS_META[transfer.status].label,
        ]
          .map((value) => `"${String(value).replace(/"/g, '""')}"`)
          .join(',')
      );
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `transferencias-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Transferencias exportadas.');
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
            Transferencias entre bodegas
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
            Gestiona los traslados de inventario entre sucursales.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ContificoStatusBadge />
          <Button variant="outline" size="sm" onClick={exportCsv} className="gap-1.5">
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
            Nueva transferencia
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
                  {numberFormatter.format(card.count)}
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
          placeholder="Buscar por transferencia, pedido o producto..."
          className="min-w-[260px] max-w-[340px] flex-1"
        />
        <FilterSelect
          label="Origen"
          options={[
            { label: 'Bodega de origen', value: 'all' },
            ...warehouseOptions,
          ]}
          value={sourceFilter}
          onChange={(value) => {
            setSourceFilter(value);
            resetPage();
          }}
          className="w-52"
        />
        <FilterSelect
          label="Destino"
          options={[
            { label: 'Bodega de destino', value: 'all' },
            ...warehouseOptions,
          ]}
          value={destFilter}
          onChange={(value) => {
            setDestFilter(value);
            resetPage();
          }}
          className="w-52"
        />
        <FilterSelect
          label="Estado"
          options={[
            { label: 'Todos los estados', value: 'all' },
            ...Object.entries(TRANSFER_STATUS_META).map(([value, meta]) => ({
              value,
              label: meta.label,
            })),
          ]}
          value={statusFilter}
          onChange={(value) => {
            setStatusFilter(value as 'all' | TransferStatus);
            resetPage();
          }}
          className="w-48"
        />
        <FilterSelect
          label="Tipo"
          options={[
            { label: 'Todos los tipos', value: 'all' },
            { label: 'Por pedido', value: 'ORDER' },
            { label: 'Interna', value: 'INTERNAL' },
          ]}
          value={typeFilter}
          onChange={(value) => {
            setTypeFilter(value as 'all' | TransferType);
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
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setSearch('');
            setSourceFilter('all');
            setDestFilter('all');
            setStatusFilter('all');
            setTypeFilter('all');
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
          <table className="w-full min-w-[980px]">
            <thead className="border-b border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800/50">
              <tr>
                {[
                  'Transferencia',
                  'Origen',
                  'Destino',
                  'Tipo',
                  'Unidades',
                  'Fecha',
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
                  <td colSpan={8} className="px-4 py-14 text-center">
                    <Truck className="mx-auto mb-2 h-7 w-7 text-gray-300 dark:text-slate-600" />
                    <p className="text-sm font-medium text-gray-700 dark:text-slate-200">
                      No hay transferencias para los filtros seleccionados.
                    </p>
                  </td>
                </tr>
              ) : (
                pageRows.map((transfer) => {
                  const meta = TRANSFER_STATUS_META[transfer.status];
                  const Icon = meta.icon;
                  return (
                    <tr
                      key={transfer.id}
                      onClick={() =>
                        router.push(
                          `/operations/warehouse/transfers/${encodeURIComponent(
                            transfer.code
                          )}`
                        )
                      }
                      className="cursor-pointer border-b border-gray-100 transition-colors last:border-0 hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                    >
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                            {transfer.code}
                          </p>
                          {transfer.contificoSync?.synced && (
                            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                              Contífico
                            </span>
                          )}
                        </div>
                        {transfer.orderNumber && (
                          <p className="mt-0.5 text-[10px] text-gray-400 dark:text-slate-500">
                            {transfer.orderNumber}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-700 dark:text-slate-300">
                        {transfer.source.city} — {transfer.source.code}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-700 dark:text-slate-300">
                        {transfer.destination.city} — {transfer.destination.code}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-600 dark:text-slate-300">
                        {transfer.type === 'ORDER' ? 'Por pedido' : 'Interna'}
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-gray-700 dark:text-slate-300">
                        {numberFormatter.format(transferUnits(transfer))}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-600 dark:text-slate-300">
                        {formatDate(transfer.shipDate ?? transfer.requestDate)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium',
                            meta.className
                          )}
                        >
                          <Icon className="h-3 w-3" />
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              onClick={(event) => event.stopPropagation()}
                              aria-label={`Acciones de ${transfer.code}`}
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
                                  `/operations/warehouse/transfers/${encodeURIComponent(
                                    transfer.code
                                  )}`
                                )
                              }
                            >
                              <Truck className="mr-2 h-4 w-4" />
                              Ver transferencia
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                setEditingTransfer(transfer);
                                setCreateOpen(true);
                              }}
                            >
                              <Pencil className="mr-2 h-4 w-4" />
                              Editar transferencia
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() =>
                                toast(
                                  transfer.guide
                                    ? `Guía de remisión ${transfer.guide.number}`
                                    : 'Guía de remisión pendiente',
                                  {
                                    description: transfer.guide
                                      ? `Emitida el ${formatDate(transfer.guide.date)}.`
                                      : 'La guía se genera al confirmar la salida de bodega.',
                                  }
                                )
                              }
                            >
                              <PackageCheck className="mr-2 h-4 w-4" />
                              Consultar guía de remisión
                            </DropdownMenuItem>
                            {transfer.status === 'IN_TRANSIT' && (
                              <DropdownMenuItem
                                onClick={() =>
                                  router.push(
                                    `/operations/warehouse/transfers/${encodeURIComponent(
                                      transfer.code
                                    )}?action=arrival`
                                  )
                                }
                              >
                                <PackageCheck className="mr-2 h-4 w-4" />
                                Registrar llegada
                              </DropdownMenuItem>
                            )}
                            {transfer.status === 'PENDING_RECEIPT' && (
                              <DropdownMenuItem
                                onClick={() =>
                                  router.push(
                                    `/operations/warehouse/transfers/${encodeURIComponent(
                                      transfer.code
                                    )}?action=reception`
                                  )
                                }
                              >
                                <PackageCheck className="mr-2 h-4 w-4" />
                                Registrar recepción
                              </DropdownMenuItem>
                            )}
                            {transfer.status === 'WITH_DIFFERENCES' && (
                              <DropdownMenuItem
                                onClick={() =>
                                  router.push(
                                    `/operations/warehouse/transfers/${encodeURIComponent(
                                      transfer.code
                                    )}?action=differences`
                                  )
                                }
                              >
                                <AlertTriangle className="mr-2 h-4 w-4" />
                                Gestionar diferencias
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem
                              onClick={() =>
                                toast('Historial de transferencia', {
                                  description:
                                    'El historial detallado se conectará al backend.',
                                })
                              }
                            >
                              <History className="mr-2 h-4 w-4" />
                              Ver historial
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
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPageIndex(0);
          }}
          itemLabel="transferencias"
        />
      </div>

      <NewTransferSheet
        open={createOpen}
        editingTransfer={editingTransfer}
        onOpenChange={(next) => {
          setCreateOpen(next);
          if (!next) setEditingTransfer(null);
        }}
      />
    </div>
  );
}
