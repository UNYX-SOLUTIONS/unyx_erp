// frontend/src/features/logistics/components/control-center/DispatchStatusBadge.tsx

'use client';

import { cn } from '@/lib/utils';
import type { DispatchStatus } from '../../types/logistics.types';
import { DISPATCH_STATUS_META } from '../../utils/logistics-format';

export function DispatchStatusBadge({
  status,
  className,
}: {
  status: DispatchStatus;
  className?: string;
}) {
  const meta = DISPATCH_STATUS_META[status];
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium leading-none',
        meta.badgeClass,
        className
      )}
    >
      {meta.label}
    </span>
  );
}
