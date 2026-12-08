// frontend/src/features/orders/components/detail/OrderManagementPanel.tsx

'use client';

import { useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import type { OrderDetailDto } from '../../types/order-api.types';
import type {
  NegotiationCompletion,
  NegotiationSectionStatus,
  OrderNegotiationValues,
} from '../../types/order-negotiation.types';
import { OrderBillingSection } from './sections/OrderBillingSection';
import { OrderCommercialSection } from './sections/OrderCommercialSection';
import { OrderDeliverySection } from './sections/OrderDeliverySection';
import { OrderEconomicSection } from './sections/OrderEconomicSection';

interface Props {
  order: OrderDetailDto;
  form: UseFormReturn<OrderNegotiationValues>;
  completion: NegotiationCompletion;
  canEdit: boolean;
}

type SectionKey = 'commercial' | 'billing' | 'delivery' | 'economic';

const DEFAULT_EXPANDED: Record<SectionKey, boolean> = {
  commercial: true,
  billing: true,
  delivery: true,
  economic: true,
};

function sectionStatus(
  complete: boolean,
  expanded: boolean
): NegotiationSectionStatus {
  if (complete) {
    return 'completed';
  }
  return expanded ? 'active' : 'pending';
}

export function OrderManagementPanel({ order, form, completion, canEdit }: Props) {
  const [expanded, setExpanded] = useState<Record<SectionKey, boolean>>(DEFAULT_EXPANDED);
  const deliveryModality = form.watch('delivery.modality');
  const deliveryComplete = completion.delivery && deliveryModality !== 'TO_BE_ARRANGED';

  const toggle = (section: SectionKey) => {
    setExpanded((current) => ({ ...current, [section]: !current[section] }));
  };

  const expandAll = () =>
    setExpanded({
      commercial: true,
      billing: true,
      delivery: true,
      economic: true,
    });

  const collapseAll = () =>
    setExpanded({
      commercial: false,
      billing: false,
      delivery: false,
      economic: false,
    });

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-slate-100">
          Gestión del pedido
        </h2>
        <div className="flex items-center gap-2 text-[11px]">
          <button
            type="button"
            onClick={expandAll}
            className="font-medium text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
          >
            Expandir todo
          </button>
          <span className="text-gray-300 dark:text-slate-600">|</span>
          <button
            type="button"
            onClick={collapseAll}
            className="font-medium text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
          >
            Colapsar todo
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <OrderCommercialSection
          order={order}
          expanded={expanded.commercial}
          onToggle={() => toggle('commercial')}
        />

        <OrderBillingSection
          form={form}
          status={sectionStatus(completion.billing, expanded.billing)}
          disabled={!canEdit}
          expanded={expanded.billing}
          onToggle={() => toggle('billing')}
        />

        <OrderDeliverySection
          form={form}
          status={sectionStatus(deliveryComplete, expanded.delivery)}
          disabled={!canEdit}
          expanded={expanded.delivery}
          onToggle={() => toggle('delivery')}
        />

        <OrderEconomicSection
          form={form}
          orderTotal={order.total}
          status={sectionStatus(completion.economic, expanded.economic)}
          disabled={!canEdit}
          expanded={expanded.economic}
          onToggle={() => toggle('economic')}
        />
      </div>
    </section>
  );
}
