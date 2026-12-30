// frontend/src/features/warehouse/preparation/components/PreparationPageContent.tsx

'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeftRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock,
  History,
  MoreHorizontal,
  Package,
  Printer,
  Search,
  UserRound,
  Warehouse,
} from 'lucide-react';
import { toast } from 'sonner';
import { DataTablePagination } from '@/components/data-table/DataTablePagination';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useTeamUsers } from '@/features/team/hooks/useTeam';
import { cn } from '@/lib/utils';
import { usePreparationOrders } from '../hooks/usePreparationOrders';
import type {
  PreparationOrder,
  PreparationStatus,
} from '../types/preparation.types';
import { PreparationAssignDialog } from './PreparationAssignDialog';

const numberFormatter = new Intl.NumberFormat('es-EC');

const STATUS_META: Record<
  PreparationStatus,
  {
    label: string;
    className: string;
    progressClassName: string;
    icon: typeof Clock;
  }
> = {
  PENDING: {
    label: 'Pendiente',
    className:
      'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
    progressClassName: 'bg-amber-400',
    icon: Clock,
  },
  ASSIGNED: {
    label: 'Asignado',
    className:
      'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300',
    progressClassName: 'bg-indigo-500',
    icon: UserRound,
  },
  IN_PROGRESS: {
    label: 'En preparación',
    className:
      'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300',
    progressClassName: 'bg-blue-500',
    icon: Package,
  },
  IN_TRANSFER: {
    label: 'En transferencia',
    className:
      'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300',
    progressClassName: 'bg-violet-500',
    icon: ArrowLeftRight,
  },
  READY: {
    label: 'Lista para despacho',
    className:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
    progressClassName: 'bg-emerald-500',
    icon: CheckCircle2,
  },
};

function formatDate(value: string): string {
  if (!value) {
    return 'Por coordinar';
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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function PreparationPageContent() {
  const router = useRouter();
  const { warehouses, orders, assignResponsible } = usePreparationOrders();
  const usersQuery = useTeamUsers();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PreparationStatus>('all');
  const [deliveryFilter, setDeliveryFilter] = useState<'all' | 'upcoming' | 'overdue'>(
    'all'
  );
  const [responsibleFilter, setResponsibleFilter] = useState('all');
  const [warehouseFilter, setWarehouseFilter] = useState('all');
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [assignTarget, setAssignTarget] = useState<PreparationOrder | null>(null);

  const scopedOrders = useMemo(
    () =>
      orders.filter(
        (order) => warehouseFilter === 'all' || order.warehouseId === warehouseFilter
      ),
    [orders, warehouseFilter]
  );

  const summary = useMemo(() => {
    const counts: Record<PreparationStatus, number> = {
      PENDING: 0,
      ASSIGNED: 0,
      IN_PROGRESS: 0,
      IN_TRANSFER: 0,
      READY: 0,
    };
    for (const order of scopedOrders) {
      counts[order.status] += 1;
    }
    return counts;
  }, [scopedOrders]);

  const responsibleOptions = useMemo(
    () => [
      { label: 'Responsable: Todos', value: 'all' },
      { label: 'Sin asignar', value: 'unassigned' },
      ...(usersQuery.data ?? []).map((user) => ({
        label: `${user.firstName} ${user.lastName}`.trim() || user.email,
        value: user.id,
      })),
    ],
    [usersQuery.data]
  );

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return scopedOrders.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) {
        return false;
      }
      if (responsibleFilter === 'unassigned' && order.responsibleId) {
        return false;
      }
      if (
        responsibleFilter !== 'all' &&
        responsibleFilter !== 'unassigned' &&
        order.responsibleId !== responsibleFilter
      ) {
        return false;
      }
      if (deliveryFilter !== 'all' && !order.toBeArranged && order.deliveryDate) {
        const delivery = new Date(`${order.deliveryDate}T12:00:00`);
        if (deliveryFilter === 'upcoming' && delivery < today) {
          return false;
        }
        if (deliveryFilter === 'overdue' && delivery >= today) {
          return false;
        }
      }
      if (deliveryFilter !== 'all' && order.toBeArranged) {
        return false;
      }
      if (query) {
        const haystack = [
          order.code,
          order.orderNumber,
          order.customerName,
          order.responsibleName,
          ...order.items.flatMap((item) => [item.productName, item.variantSku]),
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
    deliveryFilter,
    responsibleFilter,
    scopedOrders,
    search,
    statusFilter,
  ]);

  const pageOrders = filteredOrders.slice(
    pageIndex * pageSize,
    pageIndex * pageSize + pageSize
  );

  const resetPage = () => setPageIndex(0);

  const handleAssign = (user: { id: string; name: string } | null) => {
    if (!assignTarget) {
      return;
    }
    assignResponsible(assignTarget, user);
    toast.success(user ? `Responsable asignado: ${user.name}.` : 'Responsable removido.');
  };

  const printOrder = (order: PreparationOrder) => {
    const rows = order.items
      .map(
        (item) => `<tr>
          <td>${escapeHtml(item.productName)}</td>
          <td>${escapeHtml(item.variantSku)}</td>
          <td style="text-align:right">${item.authorizedQuantity}</td>
          <td style="text-align:right">$${item.unitPrice.toFixed(2)}</td>
          <td style="text-align:right">$${(item.authorizedQuantity * item.unitPrice).toFixed(2)}</td>
        </tr>`
      )
      .join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(
      order.code
    )}</title><style>
      body{font-family:system-ui,sans-serif;padding:32px;color:#111827}
      h1{font-size:20px;margin:0 0 4px}
      .muted{color:#6b7280;font-size:12px}
      .box{border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin:16px 0}
      table{width:100%;border-collapse:collapse;font-size:12px}
      th,td{padding:8px;border-bottom:1px solid #e5e7eb;text-align:left}
      th{background:#f9fafb;text-transform:uppercase;font-size:10px}
    </style></head><body>
      <h1>Orden de preparación ${escapeHtml(order.code)}</h1>
      <p class="muted">Pedido ${escapeHtml(order.orderNumber)} · ${escapeHtml(
      order.customerName
    )}</p>
      <div class="box">
        <p><strong>Responsable:</strong> ${escapeHtml(order.responsibleName ?? 'Sin asignar')}</p>
        <p><strong>Fecha de entrega:</strong> ${
          order.toBeArranged ? 'Por coordinar' : escapeHtml(formatDate(order.deliveryDate))
        }</p>
        <p><strong>Bodega:</strong> ${escapeHtml(order.warehouseCode ?? 'Sin asignar')}</p>
      </div>
      <table><thead><tr><th>Producto</th><th>SKU</th><th>Cantidad</th><th>Precio</th><th>Total</th></tr></thead>
      <tbody>${rows}</tbody></table>
      <p style="margin-top:16px"><strong>Total autorizado:</strong> $${order.authorizedValue.toFixed(
        2
      )}</p>
    </body></html>`;
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) {
      toast.error('El navegador bloqueó la ventana de impresión.');
      return;
    }
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
  };

  const summaryCards: Array<{
    id: PreparationStatus;
    label: string;
    count: number;
    icon: typeof Clock;
    className: string;
  }> = [
    {
      id: 'PENDING',
      label: 'Pendientes',
      count: summary.PENDING,
      icon: Clock,
      className: 'text-amber-600 dark:text-amber-300',
    },
    {
      id: 'ASSIGNED',
      label: 'Asignados',
      count: summary.ASSIGNED,
      icon: UserRound,
      className: 'text-indigo-600 dark:text-indigo-300',
    },
    {
      id: 'IN_PROGRESS',
      label: 'En preparación',
      count: summary.IN_PROGRESS,
      icon: Package,
      className: 'text-blue-600 dark:text-blue-300',
    },
    {
      id: 'IN_TRANSFER',
      label: 'En transferencia',
      count: summary.IN_TRANSFER,
      icon: ArrowLeftRight,
      className: 'text-violet-600 dark:text-violet-300',
    },
    {
      id: 'READY',
      label: 'Listas para despacho',
      count: summary.READY,
      icon: CheckCircle2,
      className: 'text-emerald-600 dark:text-emerald-300',
    },
  ];

  const summaryCardTone: Record<
    PreparationStatus,
    { iconBg: string; ring: string }
  > = {
    PENDING: {
      iconBg: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
      ring: 'border-amber-300 ring-2 ring-amber-100 dark:border-amber-500/50 dark:ring-amber-500/20',
    },
    ASSIGNED: {
      iconBg: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300',
      ring: 'border-indigo-300 ring-2 ring-indigo-100 dark:border-indigo-500/50 dark:ring-indigo-500/20',
    },
    IN_PROGRESS: {
      iconBg: 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300',
      ring: 'border-blue-300 ring-2 ring-blue-100 dark:border-blue-500/50 dark:ring-blue-500/20',
    },
    IN_TRANSFER: {
      iconBg: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
      ring: 'border-violet-300 ring-2 ring-violet-100 dark:border-violet-500/50 dark:ring-violet-500/20',
    },
    READY: {
      iconBg: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
      ring: 'border-emerald-300 ring-2 ring-emerald-100 dark:border-emerald-500/50 dark:ring-emerald-500/20',
    },
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
            Órdenes de preparación
          </h1>
          <p className="mt-1 text-base text-gray-500 dark:text-slate-400">
            Gestiona las órdenes de preparación asignadas a tu bodega.
          </p>
        </div>
        <div className="relative">
          <Warehouse className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <select
            value={warehouseFilter}
            onChange={(event) => {
              setWarehouseFilter(event.target.value);
              resetPage();
            }}
            className="h-10 appearance-none rounded-lg border border-gray-200 bg-white pl-9 pr-9 text-sm font-medium text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">Todas las bodegas</option>
            {warehouses.map((warehouse) => (
              <option key={warehouse.id} value={warehouse.id}>
                {warehouse.city ?? warehouse.name} — {warehouse.code}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          const active = statusFilter === card.id;
          const tone = summaryCardTone[card.id];
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => {
                setStatusFilter((current) => (current === card.id ? 'all' : card.id));
                resetPage();
              }}
              className={cn(
                'flex items-center justify-between rounded-xl border bg-white px-4 py-3.5 text-left transition-all hover:shadow-sm dark:bg-slate-900',
                active
                  ? tone.ring
                  : 'border-gray-200 dark:border-slate-700'
              )}
            >
              <div>
                <p className="text-sm font-medium text-gray-500 dark:text-slate-400">
                  {card.label}
                </p>
                <p className="mt-1 text-3xl font-semibold text-gray-900 dark:text-slate-100">
                  {numberFormatter.format(card.count)}
                </p>
              </div>
              <span
                className={cn(
                  'flex h-11 w-11 items-center justify-center rounded-lg',
                  tone.iconBg
                )}
              >
                <Icon className="h-5 w-5" />
              </span>
            </button>
          );
        })}
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
          <div className="relative min-w-0 flex-1 lg:min-w-[240px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                resetPage();
              }}
              placeholder="Buscar por N° de OP, pedido o cliente..."
              className="h-10 w-full rounded-lg border border-gray-200 bg-white pl-9 pr-3 text-sm text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            />
          </div>
          <div className="relative w-full lg:w-auto">
            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as 'all' | PreparationStatus);
                resetPage();
              }}
              aria-label="Estado"
              className="h-10 w-full appearance-none rounded-lg border border-gray-200 bg-white pl-3 pr-9 text-sm font-medium text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 lg:w-[180px]"
            >
              <option value="all">Todos los estados</option>
              <option value="PENDING">Pendiente</option>
              <option value="ASSIGNED">Asignado</option>
              <option value="IN_PROGRESS">En preparación</option>
              <option value="IN_TRANSFER">En transferencia</option>
              <option value="READY">Lista para despacho</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          </div>
          <div className="relative w-full lg:w-auto">
            <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <select
              value={deliveryFilter}
              onChange={(event) => {
                setDeliveryFilter(
                  event.target.value as 'all' | 'upcoming' | 'overdue'
                );
                resetPage();
              }}
              aria-label="Fecha de entrega"
              className="h-10 w-full appearance-none rounded-lg border border-gray-200 bg-white pl-9 pr-9 text-sm font-medium text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 lg:w-[230px]"
            >
              <option value="all">Fecha de entrega: Todas</option>
              <option value="upcoming">Fecha de entrega: Más próxima</option>
              <option value="overdue">Fecha de entrega: Vencidas</option>
            </select>
          </div>
          <div className="relative w-full lg:w-auto">
            <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <select
              value={responsibleFilter}
              onChange={(event) => {
                setResponsibleFilter(event.target.value);
                resetPage();
              }}
              aria-label="Responsable"
              className="h-10 w-full appearance-none rounded-lg border border-gray-200 bg-white pl-9 pr-9 text-sm font-medium text-gray-700 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 lg:w-[210px]"
            >
              {responsibleOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.value === 'all'
                    ? 'Responsable: Todos'
                    : option.label}
                </option>
              ))}
            </select>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => router.push('/operations/warehouse/movements')}
            className="h-10 gap-1.5 text-sm text-gray-500 hover:text-gray-700 dark:text-slate-400"
          >
            <History className="h-4 w-4" />
            Historial
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="overflow-x-auto">
        <table className="w-full min-w-[960px]">
          <thead className="border-b border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800/50">
            <tr>
              {[
                'Orden de preparación',
                'Cliente',
                'Responsable',
                'Fecha de entrega',
                'Estado',
                'Acciones',
              ].map((header) => (
                <th
                  key={header}
                  className={cn(
                    'px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400',
                    header === 'Estado' && 'min-w-[190px]',
                    header === 'Acciones' && 'text-right'
                  )}
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageOrders.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-14 text-center">
                  <Package className="mx-auto mb-2 h-7 w-7 text-gray-300 dark:text-slate-600" />
                  <p className="text-sm font-medium text-gray-700 dark:text-slate-200">
                    No hay órdenes de preparación
                  </p>
                  <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                    Aquí aparecen los pedidos listos para despacho o en preparación que ya tienen abonos registrados.
                  </p>
                </td>
              </tr>
            ) : (
              pageOrders.map((order) => {
                const meta = STATUS_META[order.status];
                const StatusIcon = meta.icon;
                const progress =
                  order.authorizedUnits > 0
                    ? (order.preparedUnits / order.authorizedUnits) * 100
                    : 0;
                const initials = order.responsibleName
                  ?.split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((part) => part.charAt(0))
                  .join('')
                  .toUpperCase();
                return (
                  <tr
                    key={order.id}
                    className="cursor-pointer border-b border-gray-100 transition-colors last:border-0 hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                    onClick={() =>
                      router.push(
                        `/operations/warehouse/picking/${encodeURIComponent(order.id)}`
                      )
                    }
                  >
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          router.push(
                            `/operations/warehouse/picking/${encodeURIComponent(order.id)}`
                          );
                        }}
                        className="text-left text-sm font-semibold text-blue-600 hover:underline dark:text-blue-400"
                      >
                        {order.code}
                      </button>
                      <p className="mt-0.5 text-xs font-medium text-gray-400 dark:text-slate-500">
                        {order.orderNumber}
                      </p>
                      {(order.paymentsCount ?? 0) > 0 && (
                        <span className="mt-1 inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                          {order.paymentsCount}{' '}
                          {order.paymentsCount === 1 ? 'abono' : 'abonos'} · $
                          {(order.paymentsTotal ?? 0).toFixed(2)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700 dark:text-slate-300">
                      {order.customerName}
                    </td>
                    <td className="px-4 py-3">
                      {order.responsibleName ? (
                        <div className="flex items-center gap-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                            {initials}
                          </span>
                          <span className="text-sm text-gray-700 dark:text-slate-300">
                            {order.responsibleName}
                          </span>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-sm text-gray-400 dark:text-slate-500">
                          <UserRound className="h-4 w-4" />
                          Sin asignar
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays className="h-4 w-4 text-gray-400" />
                        {order.toBeArranged
                          ? 'Por coordinar'
                          : formatDate(order.deliveryDate)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
                            meta.className
                          )}
                        >
                          <StatusIcon className="h-3.5 w-3.5" />
                          {meta.label}
                        </span>
                        <span className="text-xs font-medium text-gray-500 dark:text-slate-400">
                          {Math.round(progress)}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
                        <div
                          className={cn('h-full rounded-full', meta.progressClassName)}
                          style={{ width: `${Math.min(100, progress)}%` }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                        {order.preparedUnits}/{order.authorizedUnits} uds.
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            onClick={(event) => event.stopPropagation()}
                            aria-label={`Acciones de ${order.code}`}
                            className="rounded-md p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 dark:text-slate-500 dark:hover:bg-slate-800"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="end"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <DropdownMenuItem
                            onClick={() =>
                              router.push(
                                `/operations/warehouse/picking/${encodeURIComponent(order.id)}`
                              )
                            }
                          >
                            <Search className="mr-2 h-4 w-4" />
                            Ver orden
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setAssignTarget(order)}>
                            <UserRound className="mr-2 h-4 w-4" />
                            Asignar responsable
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => printOrder(order)}>
                            <Printer className="mr-2 h-4 w-4" />
                            Imprimir orden de preparación
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() =>
                              router.push(
                                `/operations/warehouse/movements?search=${encodeURIComponent(
                                  order.orderNumber
                                )}`
                              )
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
          total={filteredOrders.length}
          onPageChange={(page) => setPageIndex(page - 1)}
          onPageSizeChange={(size) => { setPageSize(size); setPageIndex(0); }}
          itemLabel="órdenes"
        />
      </div>

      <PreparationAssignDialog
        open={Boolean(assignTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setAssignTarget(null);
          }
        }}
        order={assignTarget}
        users={usersQuery.data ?? []}
        isLoading={usersQuery.isLoading}
        onSave={handleAssign}
      />
    </div>
  );
}
