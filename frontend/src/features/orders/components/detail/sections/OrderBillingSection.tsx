// frontend/src/features/orders/components/detail/sections/OrderBillingSection.tsx

'use client';

import { FileText } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type {
  NegotiationSectionStatus,
  OrderNegotiationValues,
} from '../../../types/order-negotiation.types';
import { BILLING_ID_TYPE_LABELS } from '../../../utils/order-negotiation';
import { FieldGrid, FieldLabel, fieldSelectClass } from '../OrderFormField';
import { OrderSection } from '../OrderSection';

interface Props {
  form: UseFormReturn<OrderNegotiationValues>;
  status: NegotiationSectionStatus;
  disabled: boolean;
  expanded: boolean;
  onToggle: () => void;
}

export function OrderBillingSection({
  form,
  status,
  disabled,
  expanded,
  onToggle,
}: Props) {
  const values = form.watch('billing');

  return (
    <OrderSection
      icon={<FileText className="h-4 w-4" />}
      title="Datos de facturación"
      summary={
        values.legalName
          ? `${values.legalName} · ${values.idNumber || 'Identificación pendiente'}`
          : 'RUC y dirección fiscal pendientes'
      }
      status={status}
      expanded={expanded}
      onToggle={onToggle}
    >
      <div className="space-y-3">
        <FieldGrid>
          <div className="space-y-1">
            <FieldLabel htmlFor="billing-id-type" required>
              Tipo de identificación
            </FieldLabel>
            <select
              id="billing-id-type"
              className={cn(fieldSelectClass, 'bg-white')}
              disabled={disabled}
              {...form.register('billing.idType')}
            >
              <option value="">Seleccionar tipo</option>
              {Object.entries(BILLING_ID_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <FieldLabel htmlFor="billing-id-number" required>
              Número de identificación o RUC
            </FieldLabel>
            <Input
              id="billing-id-number"
              value={values.idNumber}
              disabled={disabled}
              placeholder="Ej. 0991234567001"
              maxLength={20}
              {...form.register('billing.idNumber')}
            />
          </div>

          <div className="space-y-1">
            <FieldLabel htmlFor="billing-legal-name" required>
              Razón social
            </FieldLabel>
            <Input
              id="billing-legal-name"
              value={values.legalName}
              disabled={disabled}
              placeholder="Nombre o razón social"
              maxLength={200}
              {...form.register('billing.legalName')}
            />
          </div>

          <div className="space-y-1">
            <FieldLabel htmlFor="billing-email" required>
              Correo electrónico
            </FieldLabel>
            <Input
              id="billing-email"
              type="email"
              value={values.email}
              disabled={disabled}
              placeholder="facturacion@cliente.com"
              maxLength={200}
              {...form.register('billing.email')}
            />
          </div>

          <div className="space-y-1 sm:col-span-2">
            <FieldLabel htmlFor="billing-address" required>
              Dirección fiscal
            </FieldLabel>
            <Input
              id="billing-address"
              value={values.address}
              disabled={disabled}
              placeholder="Av. Principal y Calle Secundaria, Edificio / Oficina"
              maxLength={300}
              {...form.register('billing.address')}
            />
            <p className="text-[10px] text-gray-400 dark:text-slate-500">
              Requerida para emitir la factura electrónica autorizada.
            </p>
          </div>
        </FieldGrid>
      </div>
    </OrderSection>
  );
}
