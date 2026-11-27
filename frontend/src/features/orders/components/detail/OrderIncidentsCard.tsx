// frontend/src/features/orders/components/detail/OrderIncidentsCard.tsx

'use client';

import { Plus, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import type { OrderIncident } from '../../types/order.types';

interface Props {
  incidents: OrderIncident[];
}

export function OrderIncidentsCard({ incidents }: Props) {
  const hasIncidents = incidents.length > 0;

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-gray-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-50 text-gray-500 dark:bg-slate-800 dark:text-slate-400">
          <TriangleAlert className="h-4 w-4" />
        </span>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-600 dark:text-slate-300">
              Incidencias y novedades
            </span>
            {!hasIncidents && (
              <StatusBadge
                variant="approved"
                dot
                className="dark:border-green-500/30 dark:bg-green-500/15 dark:text-green-300"
              >
                Sin incidencias registradas
              </StatusBadge>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-gray-500 dark:text-slate-400">
            {hasIncidents
              ? `${incidents.length} novedad(es) registrada(s) para este pedido.`
              : 'No existen novedades operativas para este pedido.'}
          </p>
        </div>
      </div>

      <Button
        variant="outline"
        size="sm"
        onClick={() =>
          toast('Registrar incidencia', {
            description: 'El registro de incidencias se conectará al backend próximamente.',
          })
        }
        className="gap-1.5 border-gray-200 text-gray-700 dark:border-slate-700 dark:text-slate-300"
      >
        <Plus className="h-3.5 w-3.5" />
        Registrar incidencia
      </Button>
    </div>
  );
}
