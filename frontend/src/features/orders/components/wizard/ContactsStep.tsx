// frontend/src/features/orders/components/wizard/ContactsStep.tsx

'use client';

import { Loader2, Mail, Phone, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type {
  KommoLeadContact,
  KommoLeadSearchItem,
} from '../../types/order-api.types';
import { getOrderErrorMessage } from '../../utils/errors';

interface Props {
  lead: KommoLeadSearchItem;
  contacts: KommoLeadContact[];
  selectedContacts: KommoLeadContact[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  onToggle: (contact: KommoLeadContact) => void;
  onRetry: () => void;
}

export function ContactsStep({
  lead,
  contacts,
  selectedContacts,
  isLoading,
  isError,
  error,
  onToggle,
  onRetry,
}: Props) {
  const selectedIds = new Set(selectedContacts.map((contact) => contact.id));

  return (
    <section className="space-y-4 rounded-lg border border-gray-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
          Contactos del Lead
        </p>
        <h2 className="mt-1 text-sm font-medium text-gray-900 dark:text-slate-100">
          {lead.name || lead.code}
        </h2>
        <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
          Selecciona uno o más contactos para asociarlos al pedido.
        </p>
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 py-6 text-sm text-gray-500 dark:text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          Cargando contactos de Kommo...
        </div>
      )}

      {isError && !isLoading && (
        <div className="space-y-2 rounded-md border border-red-100 bg-red-50 px-3 py-2 dark:border-red-500/30 dark:bg-red-500/10">
          <p className="text-xs text-red-700 dark:text-red-300">
            {getOrderErrorMessage(error, 'No se pudieron cargar los contactos.')}
          </p>
          <Button variant="outline" size="sm" onClick={onRetry}>
            Reintentar
          </Button>
        </div>
      )}

      {!isLoading && !isError && contacts.length === 0 && (
        <p className="rounded-md border border-amber-100 bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          Este Lead no tiene contactos asociados. Se usará el nombre del Lead como cliente.
        </p>
      )}

      {!isLoading && !isError && contacts.length > 0 && (
        <ul className="space-y-2">
          {contacts.map((contact) => {
            const isSelected = selectedIds.has(contact.id);
            return (
              <li key={contact.id}>
                <button
                  type="button"
                  onClick={() => onToggle(contact)}
                  className={cn(
                    'flex w-full items-start gap-3 rounded-md border p-3 text-left transition-colors',
                    isSelected
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-500/15'
                      : 'border-gray-200 bg-white hover:border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600'
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border-2',
                      isSelected
                        ? 'border-blue-600 bg-blue-600'
                        : 'border-gray-300 bg-white dark:border-slate-600 dark:bg-slate-900'
                    )}
                  >
                    {isSelected && <span className="h-1.5 w-1.5 rounded-sm bg-white" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span
                        className={cn(
                          'text-sm font-medium',
                          isSelected
                            ? 'text-blue-700 dark:text-blue-300'
                            : 'text-gray-900 dark:text-slate-100'
                        )}
                      >
                        {contact.name}
                      </span>
                      {contact.isMain && (
                        <span className="rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[9px] font-medium text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
                          Principal
                        </span>
                      )}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-slate-400">
                      {contact.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3 w-3" />
                          {contact.phone}
                        </span>
                      )}
                      {contact.email && (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3 w-3" />
                          {contact.email}
                        </span>
                      )}
                      {!contact.phone && !contact.email && (
                        <span className="inline-flex items-center gap-1">
                          <UserRound className="h-3 w-3" />
                          Sin datos de contacto
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
