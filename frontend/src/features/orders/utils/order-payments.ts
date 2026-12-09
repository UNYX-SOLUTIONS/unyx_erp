// frontend/src/features/orders/utils/order-payments.ts

import type {
  OrderPayment,
  OrderPaymentMethod,
  OrderPaymentStatus,
  PreparationAuthorization,
} from '../types/order-payments.types';

export const PAYMENT_METHOD_LABELS: Record<OrderPaymentMethod, string> = {
  TRANSFERENCIA: 'Transferencia bancaria',
  DEPOSITO: 'Depósito bancario',
  EFECTIVO: 'Efectivo',
  TARJETA: 'Tarjeta',
  CHEQUE: 'Cheque',
};

export const PAYMENT_STATUS_LABELS: Record<OrderPaymentStatus, string> = {
  REGISTERED: 'Registrado',
  PENDING_VALIDATION: 'Pendiente de validación',
  VALIDATED: 'Aprobado',
  REJECTED: 'Rechazado',
};

export function getPaymentsTotal(payments: OrderPayment[]): number {
  return Math.round(payments.reduce((sum, payment) => sum + payment.amount, 0) * 100) / 100;
}

export function getApprovedPaymentsTotal(payments: OrderPayment[]): number {
  return (
    Math.round(
      payments
        .filter((payment) => payment.status === 'VALIDATED')
        .reduce((sum, payment) => sum + payment.amount, 0) * 100
    ) / 100
  );
}

export function getPendingPaymentsTotal(payments: OrderPayment[]): number {
  return (
    Math.round(
      payments
        .filter((payment) => payment.status === 'PENDING_VALIDATION')
        .reduce((sum, payment) => sum + payment.amount, 0) * 100
    ) / 100
  );
}

export function getRejectedPaymentsCount(payments: OrderPayment[]): number {
  return payments.filter((payment) => payment.status === 'REJECTED').length;
}

export function getNextPaymentNumber(payments: OrderPayment[]): number {
  return payments.reduce((max, payment) => Math.max(max, payment.number), 0) + 1;
}

export function getAuthorizedQuantityByItem(
  authorizations: PreparationAuthorization[]
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const authorization of authorizations) {
    for (const item of authorization.items) {
      result[item.itemId] = (result[item.itemId] ?? 0) + item.authorizedQuantity;
    }
  }
  return result;
}

export function getAuthorizedTotals(authorizations: PreparationAuthorization[]): {
  units: number;
  value: number;
} {
  return authorizations.reduce(
    (totals, authorization) => ({
      units: totals.units + authorization.authorizedUnits,
      value: totals.value + authorization.authorizedValue,
    }),
    { units: 0, value: 0 }
  );
}

export function formatPaymentFileSize(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) {
    return '';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatPaymentDate(value: string): string {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat('es-EC', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
    .format(date)
    .replace('.', '');
}

export function todayInputDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
