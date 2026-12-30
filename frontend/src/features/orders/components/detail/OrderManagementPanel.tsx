// frontend/src/features/orders/components/detail/OrderManagementPanel.tsx

'use client';

import { useEffect, useState } from 'react';
import { PackageCheck } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import type { OrderDetailDto } from '../../types/order-api.types';
import type {
  OrderPayment,
  PreparationAuthorization,
  ReservedWorkflowStage,
} from '../../types/order-payments.types';
import type {
  NegotiationCompletion,
  NegotiationSectionStatus,
  OrderNegotiationValues,
} from '../../types/order-negotiation.types';
import { OrderPaymentsCard } from './OrderPaymentsCard';
import { OrderPreparationCard } from './OrderPreparationCard';
import { OrderSection } from './OrderSection';
import { OrderBillingSection } from './sections/OrderBillingSection';
import { OrderCommercialSection } from './sections/OrderCommercialSection';
import { OrderDeliverySection } from './sections/OrderDeliverySection';
import { OrderEconomicSection } from './sections/OrderEconomicSection';

interface Props {
  order: OrderDetailDto;
  form: UseFormReturn<OrderNegotiationValues>;
  completion: NegotiationCompletion;
  canEdit: boolean;
  workflowStage?: ReservedWorkflowStage;
  payments?: OrderPayment[];
  authorizations?: PreparationAuthorization[];
  onRegisterPayment?: () => void;
  onEditPayment?: (payment: OrderPayment) => void;
}

type SectionKey = 'commercial' | 'billing' | 'delivery' | 'economic' | 'inventory';

const DEFAULT_EXPANDED: Record<SectionKey, boolean> = {
  commercial: true,
  billing: true,
  delivery: true,
  economic: true,
  inventory: false,
};

const COLLAPSED: Record<SectionKey, boolean> = {
  commercial: false,
  billing: false,
  delivery: false,
  economic: false,
  inventory: false,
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

export function OrderManagementPanel({
  order,
  form,
  completion,
  canEdit,
  workflowStage,
  payments = [],
  authorizations = [],
  onRegisterPayment,
  onEditPayment,
}: Props) {
  const [expanded, setExpanded] = useState<Record<SectionKey, boolean>>(
    canEdit ? DEFAULT_EXPANDED : COLLAPSED
  );
  const deliveryModality = form.watch('delivery.modality');
  const deliveryComplete = completion.delivery && deliveryModality !== 'TO_BE_ARRANGED';
  const reservedUnits = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const isQuotationStage = order.status === 'NEGOTIATION';
  const effectiveReservedStage =
    workflowStage ?? (order.status === 'RESERVED' ? 'RESERVED' : undefined);
  const isPreparationStage = effectiveReservedStage === 'PREPARATION';
  const showPreparationCard =
    isPreparationStage ||
    (!canEdit &&
      (order.status === 'PICKING' || order.status === 'DISPATCHED') &&
      ((order.tracking?.pickingOrdersCount ?? 0) > 0 || authorizations.length > 0));
  const showReservation =
    !canEdit &&
    (effectiveReservedStage === 'RESERVED' ||
      effectiveReservedStage === 'PAYMENT_PROCESSING' ||
      effectiveReservedStage === 'PREPARATION');
  const showPaymentsCard =
    showReservation ||
    (!canEdit &&
      (order.status === 'PICKING' ||
        order.status === 'DISPATCHED' ||
        payments.length > 0));
  const showPaymentValidation = effectiveReservedStage === 'PAYMENT_PROCESSING';

  useEffect(() => {
    if (!canEdit) {
      setExpanded(COLLAPSED);
    }
  }, [canEdit, workflowStage]);

  const toggle = (section: SectionKey) => {
    setExpanded((current) => ({ ...current, [section]: !current[section] }));
  };

  const expandAll = () =>
    setExpanded({
      commercial: true,
      billing: true,
      delivery: true,
      economic: true,
      inventory: true,
    });

  const collapseAll = () => setExpanded(COLLAPSED);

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
        {showPreparationCard && (
          <OrderPreparationCard order={order} authorizations={authorizations} />
        )}

        {showPaymentsCard && (
          <OrderPaymentsCard
            order={order}
            payments={payments}
            variant={
              isPreparationStage
                ? 'preparation'
                : showPaymentValidation
                  ? 'validation'
                  : 'registered'
            }
            onRegister={onRegisterPayment ?? (() => undefined)}
            onEdit={onEditPayment ?? (() => undefined)}
          />
        )}

        {!canEdit && (
          <h3 className="pt-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
            {showReservation ? 'Información completada' : 'Información del pedido'}
          </h3>
        )}

        {showReservation && (
          <OrderSection
            icon={<PackageCheck className="h-4 w-4" />}
            title="Reserva de inventario"
            summary={`${reservedUnits} unidades reservadas`}
            status="completed"
            expanded={expanded.inventory}
            onToggle={() => toggle('inventory')}
          >
            <p className="text-xs text-gray-600 dark:text-slate-400">
              Se reservaron {reservedUnits} unidades para este pedido. La reserva quedó
              registrada en el historial del pedido.
            </p>
          </OrderSection>
        )}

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

        {!isQuotationStage && (
          <OrderDeliverySection
            form={form}
            status={sectionStatus(deliveryComplete, expanded.delivery)}
            disabled={!canEdit}
            expanded={expanded.delivery}
            onToggle={() => toggle('delivery')}
          />
        )}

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
