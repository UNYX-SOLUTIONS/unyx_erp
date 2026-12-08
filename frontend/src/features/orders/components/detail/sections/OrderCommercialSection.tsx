// frontend/src/features/orders/components/detail/sections/OrderCommercialSection.tsx

'use client';

import { Building2 } from 'lucide-react';
import type { OrderDetailDto } from '../../../types/order-api.types';
import type { NegotiationSectionStatus } from '../../../types/order-negotiation.types';
import { OrderSection } from '../OrderSection';

interface Props {
  order: OrderDetailDto;
  expanded: boolean;
  onToggle: () => void;
}

export function OrderCommercialSection({ order, expanded, onToggle }: Props) {
  const primaryContact = order.contacts.find((contact) => contact.isMain) ?? order.contacts[0];
  const status: NegotiationSectionStatus = 'completed';

  const rows = [
    { label: 'Cliente', value: order.customer.name },
    { label: 'Lead', value: order.lead.code ?? `#${order.lead.id}` },
    { label: 'Contacto principal', value: primaryContact?.name ?? order.customer.contactName ?? '—' },
    { label: 'Responsable', value: order.responsibleName ?? '—' },
    { label: 'Canal', value: order.channel },
    { label: 'Contactos', value: `${order.contacts.length}` },
  ];

  return (
    <OrderSection
      icon={<Building2 className="h-4 w-4" />}
      title="Información comercial"
      summary={`${order.customer.name} · ${order.lead.code ?? `Lead ${order.lead.id}`}`}
      status={status}
      expanded={expanded}
      onToggle={onToggle}
    >
      <dl className="grid gap-x-6 gap-y-3 text-xs sm:grid-cols-2">
        {rows.map((row) => (
          <div key={row.label}>
            <dt className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-slate-500">
              {row.label}
            </dt>
            <dd className="mt-0.5 text-gray-800 dark:text-slate-200">{row.value}</dd>
          </div>
        ))}
      </dl>
    </OrderSection>
  );
}
