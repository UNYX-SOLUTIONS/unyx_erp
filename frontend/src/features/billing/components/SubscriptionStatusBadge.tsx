import { Badge } from '@/components/ui/badge';
import type { SubscriptionStatus } from '../types/billing-types';

const STATUS_LABELS: Record<SubscriptionStatus, string> = {
  TRIALING: 'Prueba',
  ACTIVE: 'Activa',
  PAST_DUE: 'Pago pendiente',
  PAUSED: 'Pausada',
  CANCELED: 'Cancelada',
};

const STATUS_VARIANTS: Record<
  SubscriptionStatus,
  'warning' | 'success' | 'destructive' | 'secondary'
> = {
  TRIALING: 'warning',
  ACTIVE: 'success',
  PAST_DUE: 'destructive',
  PAUSED: 'secondary',
  CANCELED: 'secondary',
};

export function SubscriptionStatusBadge({ status }: { status: SubscriptionStatus }) {
  return <Badge variant={STATUS_VARIANTS[status]}>{STATUS_LABELS[status]}</Badge>;
}
