// frontend/src/features/orders/components/wizard/LeadSearchStep.tsx

'use client';

import { Loader2, Search, UserRound, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useLeadSearch } from '../../hooks/useOrders';
import { getOrderErrorMessage } from '../../utils/errors';
import type { KommoLeadSearchItem } from '../../types/order-api.types';
import { formatOrderDateTime, formatOrderMoney } from '../../utils/format';

interface Props {
  query: string;
  onQueryChange: (value: string) => void;
  selectedLead: KommoLeadSearchItem | null;
  onSelect: (lead: KommoLeadSearchItem) => void;
  onClear: () => void;
}

export function LeadSearchStep({ query, onQueryChange, selectedLead, onSelect, onClear }: Props) {
  const leadsQuery = useLeadSearch(query);

  if (selectedLead) {
    return (
      <section className="rounded-lg border border-gray-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
              Lead seleccionado
            </p>
            <h2 className="mt-1 text-base font-semibold text-gray-900 dark:text-slate-100">
              {selectedLead.name || selectedLead.code}
            </h2>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
              {selectedLead.code}
              {selectedLead.price !== null ? ` · ${formatOrderMoney(selectedLead.price)}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-500/10"
          >
            <X className="h-3.5 w-3.5" />
            Cambiar
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded-lg border border-gray-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
          Buscar Lead de Kommo
        </p>
        <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
          Busca por nombre, empresa, teléfono o email, o continúa sin Lead para ingresar los datos del contacto manualmente.
        </p>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-slate-500" />
        <Input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Buscar Lead en Kommo..."
          className="pl-9"
          autoFocus
          autoComplete="off"
        />
      </div>

      {query.trim().length < 2 && (
        <p className="text-xs text-gray-400 dark:text-slate-500">
          Escribe al menos 2 caracteres para buscar.
        </p>
      )}

      {query.trim().length >= 2 && leadsQuery.isLoading && (
        <div className="flex items-center gap-2 py-4 text-sm text-gray-500 dark:text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          Buscando leads...
        </div>
      )}

      {query.trim().length >= 2 && leadsQuery.isError && (
        <div className="space-y-2 rounded-md border border-red-100 bg-red-50 px-3 py-2 dark:border-red-500/30 dark:bg-red-500/10">
          <p className="text-xs text-red-700 dark:text-red-300">
            {getOrderErrorMessage(leadsQuery.error, 'No se pudieron buscar los leads.')}
          </p>
          <Button variant="outline" size="sm" onClick={() => void leadsQuery.refetch()}>
            Reintentar
          </Button>
        </div>
      )}

      {query.trim().length >= 2 && leadsQuery.isSuccess && leadsQuery.data.length === 0 && (
        <p className="py-4 text-sm text-gray-500 dark:text-slate-400">
          No se encontraron leads con esa búsqueda.
        </p>
      )}

      {query.trim().length >= 2 && leadsQuery.data && leadsQuery.data.length > 0 && (
        <ul className="max-h-80 overflow-auto rounded-md border border-gray-100 dark:border-slate-800">
          {leadsQuery.data.map((lead) => (
            <li key={lead.id} className="border-b border-gray-100 last:border-b-0 dark:border-slate-800">
              <button
                type="button"
                onClick={() => onSelect(lead)}
                className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-gray-50 dark:hover:bg-slate-800/60"
              >
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300">
                  <UserRound className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-gray-900 dark:text-slate-100">
                    {lead.name || lead.code}
                  </span>
                  <span className="mt-0.5 block text-xs text-gray-500 dark:text-slate-400">
                    {lead.code}
                    {lead.price !== null ? ` · ${formatOrderMoney(lead.price)}` : ''}
                    {lead.updatedAt ? ` · ${formatOrderDateTime(lead.updatedAt)}` : ''}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
