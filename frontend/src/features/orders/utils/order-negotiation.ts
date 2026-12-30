// frontend/src/features/orders/utils/order-negotiation.ts

import type { OrderDetailDto } from '../types/order-api.types';
import type {
  AdvanceType,
  BillingIdType,
  DeliveryInfo,
  EconomicInfo,
  NegotiationCompletion,
  OrderNegotiationValues,
  PaymentMethod,
  PaymentModality,
} from '../types/order-negotiation.types';

export const BILLING_ID_TYPE_LABELS: Record<BillingIdType, string> = {
  RUC: 'RUC',
  CEDULA: 'Cédula',
  PASAPORTE: 'Pasaporte',
  CONSUMIDOR_FINAL: 'Consumidor final',
};

export const DELIVERY_MODALITY_LABELS: Record<OrderNegotiationValues['delivery']['modality'], string> = {
  HOME_DELIVERY: 'Entrega a domicilio',
  STORE_PICKUP: 'Retiro en tienda',
  TO_BE_ARRANGED: 'Por coordinar con el cliente',
};

export const PAYMENT_MODALITY_LABELS: Record<PaymentModality, string> = {
  ANTICIPO_SALDO: 'Anticipo y saldo contra entrega',
  CONTADO: 'Contado',
  TARJETA_CREDITO: 'Tarjeta de crédito',
  CREDITO: 'Crédito',
  POR_DEFINIR: 'Por definir',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  TRANSFERENCIA: 'Transferencia bancaria',
  EFECTIVO: 'Efectivo',
  TARJETA: 'Tarjeta',
  CHEQUE: 'Cheque',
  POR_DEFINIR: 'Por definir',
};

export const ADVANCE_TYPE_LABELS: Record<AdvanceType, string> = {
  PERCENTAGE: 'Porcentaje',
  AMOUNT: 'Monto',
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function inferBillingIdType(taxId: string | null): BillingIdType | '' {
  if (!taxId) {
    return '';
  }
  const digits = taxId.replace(/\D/g, '');
  if (digits.length === 13) {
    return 'RUC';
  }
  if (digits.length === 10) {
    return 'CEDULA';
  }
  return '';
}

export function buildNegotiationDefaults(order: OrderDetailDto): OrderNegotiationValues {
  const customer = order.customer;
  const delivery = order.delivery;
  const primaryContact = order.contacts.find((contact) => contact.isMain) ?? order.contacts[0];
  const customerTaxId = customer.taxId ?? '';

  return {
    billing: {
      idType: inferBillingIdType(customer.taxId),
      idNumber: customerTaxId,
      legalName: customer.name,
      email: customer.email ?? '',
      address: delivery.address ?? '',
    },
    delivery: {
      modality: delivery.modality,
      city: delivery.city ?? '',
      address: delivery.address ?? '',
      sector: delivery.sector ?? '',
      contactName:
        delivery.contactName ?? customer.contactName ?? primaryContact?.name ?? customer.name,
      contactPhone:
        delivery.contactPhone ?? customer.contactPhone ?? primaryContact?.phone ?? customer.phone ?? '',
      preferredDate: delivery.preferredDate ? delivery.preferredDate.slice(0, 10) : '',
      preferredTimeFrom: delivery.preferredTimeFrom ?? '',
      preferredTimeTo: delivery.preferredTimeTo ?? '',
      notes: delivery.notes ?? '',
    },
    economic: {
      paymentModality: 'ANTICIPO_SALDO',
      paymentMethod: '',
      advanceType: 'PERCENTAGE',
      advanceValue: 50,
      notes: '',
    },
  };
}

export function getNegotiationCompletion(
  values: OrderNegotiationValues,
  options?: { requireDelivery?: boolean }
): NegotiationCompletion {
  const billingComplete =
    Boolean(values.billing.idType) &&
    Boolean(values.billing.idNumber.trim()) &&
    Boolean(values.billing.legalName.trim()) &&
    EMAIL_REGEX.test(values.billing.email.trim()) &&
    Boolean(values.billing.address.trim());

  const delivery = values.delivery;
  const requireDelivery = options?.requireDelivery ?? true;
  const deliveryComplete =
    !requireDelivery ||
    delivery.modality === 'TO_BE_ARRANGED' ||
    (delivery.modality === 'STORE_PICKUP'
      ? Boolean(delivery.contactName.trim()) &&
        Boolean(delivery.contactPhone.trim()) &&
        Boolean(delivery.preferredDate) &&
        Boolean(delivery.preferredTimeFrom) &&
        Boolean(delivery.preferredTimeTo)
      : Boolean(delivery.city.trim()) &&
        Boolean(delivery.address.trim()) &&
        Boolean(delivery.sector.trim()) &&
        Boolean(delivery.contactName.trim()) &&
        Boolean(delivery.contactPhone.trim()) &&
        Boolean(delivery.preferredDate) &&
        Boolean(delivery.preferredTimeFrom) &&
        Boolean(delivery.preferredTimeTo));

  const economic = values.economic;
  const advanceValue = Number(economic.advanceValue);
  const economicComplete =
    Boolean(economic.paymentModality) &&
    Number.isFinite(advanceValue) &&
    advanceValue >= 0 &&
    (economic.advanceType === 'PERCENTAGE'
      ? advanceValue <= 100
      : advanceValue <= 1_000_000_000);

  return {
    billing: billingComplete,
    delivery: deliveryComplete,
    economic: economicComplete,
    ready: billingComplete && deliveryComplete && economicComplete,
  };
}

export function getAdvanceBreakdown(total: number, economic: EconomicInfo): {
  advanceAmount: number;
  balanceAmount: number;
} {
  const value = Number(economic.advanceValue) || 0;
  const rawAmount =
    economic.advanceType === 'PERCENTAGE' ? (total * value) / 100 : value;
  const advanceAmount = Math.min(Math.max(rawAmount, 0), total);
  return {
    advanceAmount: Math.round(advanceAmount * 100) / 100,
    balanceAmount: Math.round((total - advanceAmount) * 100) / 100,
  };
}

export function formatDeliveryWindow(delivery: DeliveryInfo): string {
  if (!delivery.preferredTimeFrom || !delivery.preferredTimeTo) {
    return 'Por definir';
  }
  return `${delivery.preferredTimeFrom} - ${delivery.preferredTimeTo}`;
}

const STORAGE_PREFIX = 'unyx:order-negotiation:';

export function readNegotiationDraft(orderNumber: string): OrderNegotiationValues | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(`${STORAGE_PREFIX}${orderNumber}`);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<OrderNegotiationValues>;
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    return parsed as OrderNegotiationValues;
  } catch {
    return null;
  }
}

export function writeNegotiationDraft(
  orderNumber: string,
  values: OrderNegotiationValues
): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.setItem(`${STORAGE_PREFIX}${orderNumber}`, JSON.stringify(values));
  } catch {
    // El borrador local es best-effort; el flujo principal no depende de él.
  }
}

export function clearNegotiationDraft(orderNumber: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.removeItem(`${STORAGE_PREFIX}${orderNumber}`);
  } catch {
    // Noop.
  }
}

export function mergeNegotiationDraft(
  defaults: OrderNegotiationValues,
  draft: OrderNegotiationValues
): OrderNegotiationValues {
  return {
    billing: { ...defaults.billing, ...draft.billing },
    delivery: { ...defaults.delivery, ...draft.delivery },
    economic: { ...defaults.economic, ...draft.economic },
  };
}
