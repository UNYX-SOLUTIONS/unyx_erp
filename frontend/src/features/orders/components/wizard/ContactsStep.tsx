// frontend/src/features/orders/components/wizard/ContactsStep.tsx

'use client';

import { useState } from 'react';
import { Check, ChevronDown, Loader2, Lock, Mail, Phone, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type {
  KommoLeadContact,
  KommoLeadSearchItem,
  SelectedOrderContact,
} from '../../types/order-api.types';
import { getOrderErrorMessage } from '../../utils/errors';

interface Props {
  lead: KommoLeadSearchItem | null;
  contacts: KommoLeadContact[];
  selectedContacts: SelectedOrderContact[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  onToggle: (contact: KommoLeadContact) => void;
  onUpdate: (
    contactId: number,
    patch: Partial<Pick<SelectedOrderContact, 'firstName' | 'lastName' | 'email' | 'phone' | 'company'>>
  ) => void;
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
  onUpdate,
  onRetry,
}: Props) {
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});
  const selectedMap = new Map(selectedContacts.map((contact) => [contact.id, contact]));

  if (!lead) {
    const manualContact = selectedContacts[0];
    if (!manualContact) {
      return null;
    }

    return (
      <section className="space-y-4 rounded-lg border border-gray-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
            Sin Lead de Kommo
          </p>
          <h2 className="mt-1 text-md font-medium text-gray-900 dark:text-slate-100">
            Contacto del pedido
          </h2>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-slate-400">
            Ingresa los datos del cliente para asociarlos directamente al pedido.
          </p>
        </div>

        <div className="grid gap-3 rounded-lg border border-blue-200 bg-blue-50/30 p-4 dark:border-blue-500/30 dark:bg-blue-500/5 sm:grid-cols-2">
          <div className="space-y-1">
            <label
              htmlFor="manual-contact-firstName"
              className="text-[11px] font-medium text-gray-600 dark:text-slate-400"
            >
              Nombres *
            </label>
            <Input
              id="manual-contact-firstName"
              value={manualContact.firstName}
              onChange={(event) =>
                onUpdate(manualContact.id, { firstName: event.target.value })
              }
              placeholder="Ej. María"
              className="bg-white dark:bg-slate-900"
              maxLength={120}
              autoFocus
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="manual-contact-lastName"
              className="text-[11px] font-medium text-gray-600 dark:text-slate-400"
            >
              Apellidos
            </label>
            <Input
              id="manual-contact-lastName"
              value={manualContact.lastName}
              onChange={(event) =>
                onUpdate(manualContact.id, { lastName: event.target.value })
              }
              placeholder="Ej. López"
              className="bg-white dark:bg-slate-900"
              maxLength={120}
            />
          </div>

          <div className="space-y-1 sm:col-span-2">
            <label
              htmlFor="manual-contact-email"
              className="text-[11px] font-medium text-gray-600 dark:text-slate-400"
            >
              Correo electrónico
            </label>
            <Input
              id="manual-contact-email"
              type="email"
              value={manualContact.email ?? ''}
              onChange={(event) =>
                onUpdate(manualContact.id, { email: event.target.value || null })
              }
              placeholder="cliente@correo.com"
              className="bg-white dark:bg-slate-900"
              maxLength={200}
            />
          </div>

          <div className="space-y-1 sm:col-span-2">
            <label
              htmlFor="manual-contact-phone"
              className="text-[11px] font-medium text-gray-600 dark:text-slate-400"
            >
              Teléfono
            </label>
            <Input
              id="manual-contact-phone"
              type="tel"
              value={manualContact.phone ?? ''}
              onChange={(event) =>
                onUpdate(manualContact.id, { phone: event.target.value || null })
              }
              placeholder="Ej. 0991234567"
              className="bg-white dark:bg-slate-900"
              maxLength={30}
            />
          </div>

          <div className="space-y-1 sm:col-span-2">
            <label
              htmlFor="manual-contact-company"
              className="text-[11px] font-medium text-gray-600 dark:text-slate-400"
            >
              Empresa (opcional)
            </label>
            <Input
              id="manual-contact-company"
              value={manualContact.company ?? ''}
              onChange={(event) =>
                onUpdate(manualContact.id, { company: event.target.value || null })
              }
              placeholder="Empresa del contacto"
              className="bg-white dark:bg-slate-900"
              maxLength={200}
            />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-4 rounded-lg border border-gray-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
          Contactos del Lead
        </p>
        <h2 className="mt-1 text-md font-medium text-gray-900 dark:text-slate-100">
          {lead.name || lead.code}
        </h2>
        <p className="mt-0.5 text-sm text-gray-500 dark:text-slate-400">
          Selecciona uno o más contactos para asociarlos al pedido y verifica su información.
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
            const selected = selectedMap.get(contact.id);
            const isSelected = Boolean(selected);
            const isExpanded = expandedIds[contact.id] ?? false;
            const selectContact = () => {
              setExpandedIds((current) => ({ ...current, [contact.id]: !isSelected }));
              onToggle(contact);
            };

            return (
              <li key={contact.id}>
                <article
                  className={cn(
                    'overflow-hidden rounded-lg border transition-colors',
                    isSelected
                      ? 'border-blue-600 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-500/10'
                      : 'border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                  )}
                >
                  <div className="flex items-start gap-3 p-3">
                    <button
                      type="button"
                      onClick={selectContact}
                      aria-pressed={isSelected}
                      aria-label={`Seleccionar ${contact.name}`}
                      className={cn(
                        'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border-2 transition-colors',
                        isSelected
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-gray-300 bg-white dark:border-slate-600 dark:bg-slate-900'
                      )}
                    >
                      {isSelected && <Check className="h-3 w-3" />}
                    </button>

                    <button
                      type="button"
                      onClick={selectContact}
                      className="min-w-0 flex-1 text-left"
                    >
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
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedIds((current) => ({
                          ...current,
                          [contact.id]: !isExpanded,
                        }))
                      }
                      aria-label={isExpanded ? 'Contraer contacto' : 'Expandir contacto'}
                      aria-expanded={isExpanded}
                      className="mt-0.5 rounded p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                    >
                      <ChevronDown
                        className={cn('h-4 w-4 transition-transform', isExpanded && 'rotate-180')}
                      />
                    </button>
                  </div>

                  {!isSelected && isExpanded && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 px-3 py-2.5 dark:border-slate-700">
                      <p className="text-[11px] text-gray-500 dark:text-slate-400">
                        Selecciona este contacto para editarlo y asociarlo al pedido.
                      </p>
                      <Button variant="outline" size="sm" onClick={selectContact}>
                        Seleccionar contacto
                      </Button>
                    </div>
                  )}

                  {isSelected && selected && isExpanded && (
                    <div className="grid gap-3 border-t border-blue-100 px-3 pb-4 pt-3 dark:border-blue-500/20 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label
                          htmlFor={`contact-${contact.id}-firstName`}
                          className="text-[11px] font-medium text-gray-600 dark:text-slate-400"
                        >
                          Nombres
                        </label>
                        <Input
                          id={`contact-${contact.id}-firstName`}
                          value={selected.firstName}
                          onChange={(event) =>
                            onUpdate(contact.id, { firstName: event.target.value })
                          }
                          className="bg-white dark:bg-slate-900"
                          maxLength={120}
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`contact-${contact.id}-lastName`}
                          className="text-[11px] font-medium text-gray-600 dark:text-slate-400"
                        >
                          Apellidos
                        </label>
                        <Input
                          id={`contact-${contact.id}-lastName`}
                          value={selected.lastName}
                          onChange={(event) =>
                            onUpdate(contact.id, { lastName: event.target.value })
                          }
                          className="bg-white dark:bg-slate-900"
                          maxLength={120}
                        />
                      </div>

                      <div className="space-y-1 sm:col-span-2">
                        <label
                          htmlFor={`contact-${contact.id}-email`}
                          className="text-[11px] font-medium text-gray-600 dark:text-slate-400"
                        >
                          Correo electrónico
                        </label>
                        <Input
                          id={`contact-${contact.id}-email`}
                          type="email"
                          value={selected.email ?? ''}
                          onChange={(event) =>
                            onUpdate(contact.id, { email: event.target.value || null })
                          }
                          placeholder="cliente@correo.com"
                          className="bg-white dark:bg-slate-900"
                          maxLength={200}
                        />
                      </div>

                      <div className="space-y-1 sm:col-span-2">
                        <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
                          Teléfono de Kommo
                        </p>
                        <div className="flex h-9 items-center gap-2 rounded-md border border-gray-200 bg-gray-50 px-3 text-sm text-gray-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400">
                          <Lock className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">
                            {selected.phone ?? 'No registrado'}
                          </span>
                          <span className="ml-auto shrink-0 text-[10px] uppercase tracking-wide text-gray-400 dark:text-slate-500">
                            Solo lectura
                          </span>
                        </div>

                        <p className="text-[10px] text-gray-400 dark:text-slate-500">
                          El teléfono está vinculado al contacto de Kommo y no puede modificarse
                          desde aquí.
                        </p>
                      </div>

                      <div className="space-y-1 sm:col-span-2">
                        <label
                          htmlFor={`contact-${contact.id}-company`}
                          className="text-[11px] font-medium text-gray-600 dark:text-slate-400"
                        >
                          Empresa (opcional)
                        </label>
                        <Input
                          id={`contact-${contact.id}-company`}
                          value={selected.company ?? ''}
                          onChange={(event) =>
                            onUpdate(contact.id, { company: event.target.value || null })
                          }
                          placeholder="Empresa del contacto"
                          className="bg-white dark:bg-slate-900"
                          maxLength={200}
                        />
                      </div>
                    </div>
                  )}
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
