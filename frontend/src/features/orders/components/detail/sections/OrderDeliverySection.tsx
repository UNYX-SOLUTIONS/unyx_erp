// frontend/src/features/orders/components/detail/sections/OrderDeliverySection.tsx

'use client';

import { Truck } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type {
  NegotiationSectionStatus,
  OrderNegotiationValues,
} from '../../../types/order-negotiation.types';
import { DELIVERY_MODALITY_LABELS } from '../../../utils/order-negotiation';
import { FieldGrid, FieldLabel, fieldSelectClass } from '../OrderFormField';
import { OrderSection } from '../OrderSection';

interface Props {
  form: UseFormReturn<OrderNegotiationValues>;
  status: NegotiationSectionStatus;
  disabled: boolean;
  expanded: boolean;
  onToggle: () => void;
}

const DELIVERY_WINDOWS = [
  { value: '', label: 'Por definir' },
  { value: '08:00|12:00', label: '08:00 - 12:00' },
  { value: '12:00|16:00', label: '12:00 - 16:00' },
  { value: '16:00|20:00', label: '16:00 - 20:00' },
];

export function OrderDeliverySection({
  form,
  status,
  disabled,
  expanded,
  onToggle,
}: Props) {
  const delivery = form.watch('delivery');
  const toBeArranged = delivery.modality === 'TO_BE_ARRANGED';
  const fieldsDisabled = disabled || toBeArranged;
  const windowValue =
    delivery.preferredTimeFrom && delivery.preferredTimeTo
      ? `${delivery.preferredTimeFrom}|${delivery.preferredTimeTo}`
      : '';

  const summary =
    delivery.modality === 'TO_BE_ARRANGED'
      ? 'Por coordinar con el cliente'
      : [delivery.city, delivery.address].filter(Boolean).join(' · ') || 'Dirección pendiente';

  const handleWindowChange = (value: string) => {
    const [from = '', to = ''] = value.split('|');
    form.setValue('delivery.preferredTimeFrom', from, {
      shouldDirty: true,
      shouldValidate: true,
    });
    form.setValue('delivery.preferredTimeTo', to, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  return (
    <OrderSection
      icon={<Truck className="h-4 w-4" />}
      title="Condiciones de entrega"
      summary={summary}
      status={status}
      expanded={expanded}
      onToggle={onToggle}
    >
      <div className="space-y-3">
        <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={toBeArranged}
            disabled={disabled}
            onChange={(event) =>
              form.setValue(
                'delivery.modality',
                event.target.checked ? 'TO_BE_ARRANGED' : 'HOME_DELIVERY',
                { shouldDirty: true, shouldValidate: true }
              )
            }
            className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 dark:border-slate-600 dark:bg-slate-900"
          />
          Por coordinar con el cliente
        </label>

        <FieldGrid>
          <div className="space-y-1">
            <FieldLabel htmlFor="delivery-modality" required>
              Modalidad de entrega
            </FieldLabel>
            <select
              id="delivery-modality"
              className={cn(fieldSelectClass, 'bg-white')}
              disabled={disabled}
              {...form.register('delivery.modality')}
            >
              <option value="">Seleccionar modalidad</option>
              {Object.entries(DELIVERY_MODALITY_LABELS)
                .filter(([value]) => value !== 'TO_BE_ARRANGED')
                .map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              <option value="TO_BE_ARRANGED">Por coordinar con el cliente</option>
            </select>
          </div>

          <div className="space-y-1">
            <FieldLabel htmlFor="delivery-city" required={!toBeArranged}>
              Ciudad
            </FieldLabel>
            <Input
              id="delivery-city"
              value={delivery.city}
              disabled={fieldsDisabled}
              placeholder="Ej. Guayaquil / Quito"
              maxLength={120}
              {...form.register('delivery.city')}
            />
          </div>

          <div className="space-y-1">
            <FieldLabel htmlFor="delivery-address" required={!toBeArranged}>
              Dirección
            </FieldLabel>
            <Input
              id="delivery-address"
              value={delivery.address}
              disabled={fieldsDisabled}
              placeholder="Calle principal, intersección y número"
              maxLength={300}
              {...form.register('delivery.address')}
            />
          </div>

          <div className="space-y-1">
            <FieldLabel htmlFor="delivery-sector" required={!toBeArranged}>
              Sector o referencia
            </FieldLabel>
            <Input
              id="delivery-sector"
              value={delivery.sector}
              disabled={fieldsDisabled}
              placeholder="Ej. Parque Empresarial, puerta 2"
              maxLength={200}
              {...form.register('delivery.sector')}
            />
          </div>

          <div className="space-y-1">
            <FieldLabel htmlFor="delivery-contact" required={!toBeArranged}>
              Contacto receptor
            </FieldLabel>
            <Input
              id="delivery-contact"
              value={delivery.contactName}
              disabled={fieldsDisabled}
              placeholder="Nombre de quien recibe"
              maxLength={200}
              {...form.register('delivery.contactName')}
            />
          </div>

          <div className="space-y-1">
            <FieldLabel htmlFor="delivery-phone" required={!toBeArranged}>
              Teléfono del receptor
            </FieldLabel>
            <Input
              id="delivery-phone"
              value={delivery.contactPhone}
              disabled={fieldsDisabled}
              placeholder="099 000 0000"
              maxLength={30}
              {...form.register('delivery.contactPhone')}
            />
          </div>

          <div className="space-y-1">
            <FieldLabel htmlFor="delivery-date" required={!toBeArranged}>
              Fecha preferida
            </FieldLabel>
            <Input
              id="delivery-date"
              type="date"
              value={delivery.preferredDate}
              disabled={fieldsDisabled}
              {...form.register('delivery.preferredDate')}
            />
          </div>

          <div className="space-y-1">
            <FieldLabel htmlFor="delivery-window" required={!toBeArranged}>
              Jornada de entrega
            </FieldLabel>
            <select
              id="delivery-window"
              className={cn(fieldSelectClass, 'bg-white')}
              value={windowValue}
              disabled={fieldsDisabled}
              onChange={(event) => handleWindowChange(event.target.value)}
            >
              {DELIVERY_WINDOWS.map((window) => (
                <option key={window.value || 'pending'} value={window.value}>
                  {window.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1 sm:col-span-2">
            <FieldLabel htmlFor="delivery-notes">Observaciones</FieldLabel>
            <Textarea
              id="delivery-notes"
              value={delivery.notes}
              disabled={fieldsDisabled}
              placeholder="Indicaciones adicionales para logística o acceso"
              maxLength={1000}
              rows={2}
              {...form.register('delivery.notes')}
            />
          </div>
        </FieldGrid>
      </div>
    </OrderSection>
  );
}
