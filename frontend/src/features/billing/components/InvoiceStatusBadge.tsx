import { Badge } from '@/components/ui/badge';
import type { SubscriptionInvoiceStatus } from '../types/billing-types';

export const INVOICE_STATUS_LABELS: Record<SubscriptionInvoiceStatus, string> = {
  OPEN: 'Pendiente',
  PAID: 'Pagada',
  VOID: 'Anulada',
  OVERDUE: 'Vencida',
};

const INVOICE_STATUS_VARIANTS: Record<
  SubscriptionInvoiceStatus,
  'warning' | 'success' | 'secondary' | 'destructive'
> = {
  OPEN: 'warning',
  PAID: 'success',
  VOID: 'secondary',
  OVERDUE: 'destructive',
};

export function InvoiceStatusBadge({ status }: { status: SubscriptionInvoiceStatus }) {
  return (
    <Badge variant={INVOICE_STATUS_VARIANTS[status]}>
      {INVOICE_STATUS_LABELS[status]}
    </Badge>
  );
}
