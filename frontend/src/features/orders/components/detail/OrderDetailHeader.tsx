// frontend/src/features/orders/components/detail/OrderDetailHeader.tsx

'use client';

import { Copy, MoreHorizontal, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import type { OrderDetailDto } from '../../types/order-api.types';
import type { OrderWorkflowStage } from '../../types/order.types';
import { formatOrderDate, formatOrderMoney } from '../../utils/format';
import { OrderWorkflowStatusBadge } from './OrderWorkflowStatusBadge';

interface Props {
  order: OrderDetailDto;
  stage?: OrderWorkflowStage;
}

export function OrderDetailHeader({ order, stage = order.status }: Props) {
  const summary = [
    { label: 'Cliente', value: order.customer.name },
    { label: 'Lead', value: order.lead.code ?? `#${order.lead.id}` },
    { label: 'Responsable', value: order.responsibleName ?? '—' },
    { label: 'Fecha de creación', value: formatOrderDate(order.createdAt) },
    { label: 'Canal', value: order.channel },
    { label: 'Total', value: formatOrderMoney(order.total) },
  ];

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(order.number);
      toast.success('Número de pedido copiado');
    } catch {
      toast.error('No se pudo copiar el número de pedido');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
            Pedido #{order.number}
          </h1>
          <OrderWorkflowStatusBadge stage={stage} />
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8 border-gray-200 bg-white text-gray-500 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60"
              aria-label="Acciones del pedido"
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => window.print()}>
              <Printer className="mr-2 h-4 w-4" />
              Imprimir pedido
            </DropdownMenuItem>
            <DropdownMenuItem onClick={handleCopyId}>
              <Copy className="mr-2 h-4 w-4" />
              Copiar número
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-gray-200 bg-gray-200 dark:border-slate-700 dark:bg-slate-700 sm:grid-cols-3 lg:grid-cols-6">
        {summary.map((item) => (
          <div key={item.label} className="bg-white p-3 dark:bg-slate-900">
            <p className="text-[10px] font-medium uppercase tracking-wide text-gray-400 dark:text-slate-500">
              {item.label}
            </p>
            <p
              className={cn(
                'mt-1 truncate text-sm font-medium',
                item.label === 'Lead'
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-gray-900 dark:text-slate-100'
              )}
              title={item.value}
            >
              {item.value}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
