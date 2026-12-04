// frontend/src/features/orders/pages/OrdersListPage.tsx

'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeftIcon, ArrowRightIcon, CheckCircle2, Plus, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useDebounce } from '@/hooks/useDebounce';
import { usePermission } from '@/hooks/usePermission';
import { OrderStatusTabs } from '@/features/orders/components/OrderStatusTabs';
import { OrdersFilters } from '@/features/orders/components/OrdersFilter';
import { OrdersTable } from '@/features/orders/components/OrdersTable';
import { NewOrderPanel } from '@/features/orders/components/wizard/NewOrderPanel';
import { useNewOrderPanelStore } from '@/features/orders/stores/new-order-panel.store';
import { useOrders } from '@/features/orders/hooks/useOrders';
import { getOrderErrorMessage } from '@/features/orders/utils/errors';
import { ORDER_TAB_STATUSES, type OrderTabFilter } from '@/features/orders/types/order.types';
import type { OrderSummaryDto } from '@/features/orders/types/order-api.types';

const PAGE_SIZE = 10;

function getFromDate(filter: string): string | undefined {
  if (filter === 'all') {
    return undefined;
  }

  const now = new Date();
  if (filter === 'today') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return start.toISOString();
  }

  const days = filter === '7d' ? 7 : 30;
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
}

export function OrdersListPage() {
  const router = useRouter();
  const { can } = usePermission();
  const openPanel = useNewOrderPanelStore((state) => state.open);
  const canCreateOrder = can('orders.create');
  const [activeTab, setActiveTab] = useState<OrderTabFilter>('ALL');
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('30d');
  const [page, setPage] = useState(1);

  const debouncedSearch = useDebounce(search.trim(), 350);
  const from = useMemo(() => getFromDate(dateFilter), [dateFilter]);
  const statusFilter = ORDER_TAB_STATUSES[activeTab]?.join(',');
  const isArchivedView = activeTab === 'ARCHIVED';

  const ordersQuery = useOrders({
    page,
    limit: PAGE_SIZE,
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    ...(from ? { from } : {}),
    ...(isArchivedView ? { archived: true } : {}),
  });

  const items = ordersQuery.data?.items ?? [];
  const meta = ordersQuery.data?.meta;
  const total = meta?.total ?? 0;
  const totalPages = Math.max(1, meta?.totalPages ?? 1);

  const handleView = (order: OrderSummaryDto) => {
    router.push(`/operations/orders/${encodeURIComponent(order.number)}`);
  };

  const handleCreated = () => {
    setActiveTab('ALL');
    setSearch('');
    setDateFilter('30d');
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
            Mis pedidos
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
            Crea, consulta y da seguimiento en tiempo real a tus pedidos comerciales.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-slate-400">
            <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />
            Conectado con Kommo
          </div>
          {canCreateOrder && (
            <Button
              onClick={openPanel}
              className="gap-2 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              <Plus className="h-4 w-4" />
              Nuevo pedido
            </Button>
          )}
        </div>
      </div>

      <OrderStatusTabs
        active={activeTab}
        onChange={(tab) => {
          setActiveTab(tab);
          setPage(1);
          if (tab === 'ARCHIVED') {
            setDateFilter('all');
          }
        }}
      />

      <OrdersFilters
        search={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        dateFilter={dateFilter}
        onDateChange={(value) => {
          setDateFilter(value);
          setPage(1);
        }}
      />

      {ordersQuery.isError ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-gray-200 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm text-gray-600 dark:text-slate-300">
            {getOrderErrorMessage(ordersQuery.error, 'No se pudieron cargar los pedidos.')}
          </p>
          <Button variant="outline" onClick={() => void ordersQuery.refetch()} className="gap-2">
            <RotateCw className="h-4 w-4" />
            Reintentar
          </Button>
        </div>
      ) : (
        <OrdersTable
          orders={items}
          isLoading={ordersQuery.isLoading}
          onView={handleView}
          emptyMessage={
            isArchivedView
              ? 'No hay pedidos archivados.'
              : 'No hay pedidos para los filtros seleccionados.'
          }
        />
      )}

      {!ordersQuery.isError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
          <span className="text-sm text-gray-500 dark:text-slate-400">
            Mostrando {items.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}-
            {Math.min(page * PAGE_SIZE, total)} de {total} {total === 1 ? 'pedido' : 'pedidos'}
          </span>
          <div className="flex items-center gap-2">
            <button
              disabled={page === 1 || ordersQuery.isFetching}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              className="flex items-center gap-1 rounded-md border border-gray-200 px-3 py-1.5 text-sm text-gray-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800/60"
            >
              <ArrowLeftIcon className="h-4 w-4" />
              Anterior
            </button>
            <span className="px-2 text-sm text-gray-500 dark:text-slate-400">
              Página {page} de {totalPages}
            </span>
            <button
              disabled={page >= totalPages || ordersQuery.isFetching}
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              className="flex items-center gap-1 rounded-md border border-gray-200 px-3 py-1.5 text-sm text-gray-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800/60"
            >
              Siguiente
              <ArrowRightIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <NewOrderPanel onCreated={handleCreated} />
    </div>
  );
}
