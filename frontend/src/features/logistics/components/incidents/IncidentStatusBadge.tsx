'use client';

import { cn } from '@/lib/utils';
import type { IncidentStatus } from '../../types/incidents.types';
import { INCIDENT_STATUS_META } from '../../utils/incidents';

export function IncidentStatusBadge({
  status,
  className,
}: {
  status: IncidentStatus;
  className?: string;
}) {
  const meta = INCIDENT_STATUS_META[status];
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium leading-none',
        meta.badgeClass,
        className
      )}
    >
      {meta.label}
    </span>
  );
}
