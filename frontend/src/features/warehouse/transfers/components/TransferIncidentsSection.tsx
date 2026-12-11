// frontend/src/features/warehouse/transfers/components/TransferIncidentsSection.tsx

'use client';

import { AlertTriangle, CheckCircle2, Clock, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { WarehouseTransfer } from '../types/transfer.types';
import {
  TRANSFER_INCIDENT_RESOLUTION_LABEL,
  TRANSFER_INCIDENT_TYPE_LABEL,
  formatUnits,
  pendingIncidentsCount,
} from '../utils/transfer-incidents';

interface Props {
  transfer: WarehouseTransfer;
  onManage: (incidentId?: string) => void;
}

export function TransferIncidentsSection({ transfer, onManage }: Props) {
  if (transfer.incidents.length === 0) {
    return null;
  }

  const pending = pendingIncidentsCount(transfer);
  const allResolved = pending === 0;

  return (
    <section className="overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 dark:border-slate-800">
        <div>
          <h2 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
            Incidencias de recepción
          </h2>
          {pending > 0 && (
            <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
              {pending} incidencia{pending === 1 ? '' : 's'} pendiente
              {pending === 1 ? '' : 's'} de resolución
            </p>
          )}
        </div>
        {pending > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onManage()}
            className="gap-1.5 border-amber-200 text-amber-700 hover:bg-amber-50 dark:border-amber-500/30 dark:text-amber-300 dark:hover:bg-amber-500/10"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Gestionar diferencias
          </Button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-xs">
          <thead className="bg-gray-50 text-[9px] uppercase tracking-wider text-gray-500 dark:bg-slate-800/60 dark:text-slate-400">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Incidencia</th>
              <th className="px-4 py-2 text-left font-medium">Producto</th>
              <th className="px-4 py-2 text-right font-medium">
                Cantidad afectada
              </th>
              <th className="px-4 py-2 text-left font-medium">Resolución</th>
              <th className="px-4 py-2 text-left font-medium">Estado</th>
              <th className="w-12 px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {transfer.incidents.map((incident) => {
              const pendingIncident = incident.status === 'PENDING';
              return (
                <tr
                  key={incident.id}
                  className="border-t border-gray-100 dark:border-slate-800"
                >
                  <td className="px-4 py-3 text-gray-700 dark:text-slate-300">
                    {incident.id} — {TRANSFER_INCIDENT_TYPE_LABEL[incident.type]}
                  </td>
                  <td className="px-4 py-3 text-gray-700 dark:text-slate-300">
                    {incident.productName}
                  </td>
                  <td className="px-4 py-3 text-right text-gray-700 dark:text-slate-300">
                    {formatUnits(incident.affected)}
                  </td>
                  <td className="px-4 py-3 text-gray-500 dark:text-slate-400">
                    {incident.resolution
                      ? TRANSFER_INCIDENT_RESOLUTION_LABEL[
                          incident.resolution.type
                        ]
                      : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium',
                        pendingIncident
                          ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                      )}
                    >
                      {pendingIncident ? (
                        <Clock className="h-3 w-3" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3" />
                      )}
                      {pendingIncident ? 'Pendiente de resolución' : 'Resuelta'}
                    </span>
                  </td>
                  <td className="px-2 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onManage(incident.id)}
                      aria-label={`Ver incidencia ${incident.id}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {allResolved && (
        <div className="flex items-center gap-1.5 border-t border-emerald-100 bg-emerald-50/60 px-4 py-2 text-[10px] font-medium text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Todas las incidencias de recepción han sido resueltas
        </div>
      )}
    </section>
  );
}
