// frontend/src/features/orders/utils/format.ts

import { formatCurrency } from '@/lib/formatters';

export function formatOrderMoney(value: number): string {
  return value < 0 ? `-${formatCurrency(Math.abs(value))}` : formatCurrency(value);
}
