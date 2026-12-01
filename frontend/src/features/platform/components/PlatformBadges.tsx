import { Badge } from '@/components/ui/badge';
import type {
  CompanyStatus,
  PlatformAdminLevel,
} from '@/features/auth/types/auth-types';

const COMPANY_STATUS_LABELS: Record<CompanyStatus, string> = {
  TRIAL: 'Prueba',
  ACTIVE: 'Activa',
  SUSPENDED: 'Suspendida',
  CANCELLED: 'Cancelada',
};

const COMPANY_STATUS_VARIANTS: Record<
  CompanyStatus,
  'warning' | 'success' | 'destructive' | 'secondary'
> = {
  TRIAL: 'warning',
  ACTIVE: 'success',
  SUSPENDED: 'destructive',
  CANCELLED: 'secondary',
};

export const PLATFORM_LEVEL_LABELS: Record<PlatformAdminLevel, string> = {
  OWNER: 'Platform Owner',
  ADMIN: 'Platform Admin',
  SUPPORT: 'Soporte',
  BILLING: 'Billing',
};

export function CompanyStatusBadge({ status }: { status: CompanyStatus }) {
  return (
    <Badge variant={COMPANY_STATUS_VARIANTS[status]}>{COMPANY_STATUS_LABELS[status]}</Badge>
  );
}

export function PlatformLevelBadge({ level }: { level: PlatformAdminLevel }) {
  return <Badge variant="outline">{PLATFORM_LEVEL_LABELS[level]}</Badge>;
}
