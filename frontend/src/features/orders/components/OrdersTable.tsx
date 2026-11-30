// frontend/src/features/orders/components/OrdersTable.tsx

'use client';

import { ArrowRight } from 'lucide-react';
import type { OrderSummaryDto } from '../types/order-api.types';
import { formatOrderDateTime, formatOrderMoney } from '../utils/format';
import { OrderStatusBadge } from './OrderStatusBadge';

interface Props {
  orders: OrderSummaryDto[];
  isLoading?: boolean;
  onView: (order: OrderSummaryDto) => void;
}

export function OrdersTable({ orders, isLoading, onView }: Props) {
  return (
    <div className="overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <table className="w-full">
        <thead className="border-b border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800/50">
          <tr>
            <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Pedido
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Cliente
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Fecha
            </th>
            <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Total
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Estado
            </th>
            <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Acción
            </th>
          </tr>
        </thead>
        <tbody>
          {isLoading &&
            Array.from({ length: 5 }).map((_, index) => (
              <tr
                key={`loading-${index}`}
                className="border-b border-gray-100 dark:border-slate-800"
              >
                <td colSpan={6} className="px-4 py-3">
                  <div className="h-4 animate-pulse rounded bg-gray-100 dark:bg-slate-800" />
                </td>
              </tr>
            ))}

          {!isLoading && orders.length === 0 && (
            <tr>
              <td colSpan={6} className="px-4 py-12 text-center">
                <p className="text-sm text-gray-500 dark:text-slate-400">
                  No hay pedidos para los filtros seleccionados.
                </p>
              </td>
            </tr>
          )}

          {!isLoading &&
            orders.map((order) => (
              <tr
                key={order.id}
                className="cursor-pointer border-b border-gray-100 transition-colors hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                onClick={() => onView(order)}
              >
                <td className="px-4 py-3">
                  <span className="text-sm font-medium text-blue-600 dark:text-blue-400">
                    #{order.number}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-col">
                    <span className="text-sm text-gray-900 dark:text-slate-100">
                      {order.customerName}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-slate-400">
                      {order.customerTaxId || order.leadCode || '—'}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className="text-sm text-gray-700 dark:text-slate-300">
                    {formatOrderDateTime(order.createdAt)}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <span className="text-sm font-medium text-gray-900 dark:text-slate-100">
                    {formatOrderMoney(order.total)}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <OrderStatusBadge status={order.status} />
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={(event) => {
                      event.stopPropagation();
                      onView(order);
                    }}
                    className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                  >
                    Ver pedido
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
