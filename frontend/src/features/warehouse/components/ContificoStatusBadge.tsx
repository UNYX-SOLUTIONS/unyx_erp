'use client';

import { useQuery } from '@tanstack/react-query';
import { cn } from '@/lib/utils';
import { warehouseOpsApi } from '@/features/warehouse/api/warehouse-ops-api';

interface ContificoStatusBadgeProps {
  className?: string;
  showCount?: boolean;
}

export function ContificoStatusBadge({
  className,
  showCount = true,
}: ContificoStatusBadgeProps) {
  const query = useQuery({
    queryKey: ['warehouse', 'contifico-status'],
    queryFn: warehouseOpsApi.getContificoStatus,
    staleTime: 60_000,
    retry: false,
  });

  if (query.isLoading) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-[11px] font-medium text-gray-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
          className
        )}
      >
        <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-gray-400" />
        Verificando Contífico...
      </span>
    );
  }

  const data = query.data;
  if (query.isError || !data) {
    return (
      <span
        title="No se pudo verificar el estado de Contífico"
        className={cn(
          'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
          className
        )}
      >
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
        Contífico sin conexión
      </span>
    );
  }

  if (!data.configured) {
    return (
      <span
        title={data.message}
        className={cn(
          'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-[11px] font-medium text-gray-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
          className
        )}
      >
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-gray-400" />
        Contífico no configurado
      </span>
    );
  }

  if (!data.connected) {
    return (
      <span
        title={data.message}
        className={cn(
          'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
          className
        )}
      >
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
        Contífico sin conexión
      </span>
    );
  }

  return (
    <span
      title={`${data.message} (${data.warehousesCount} bodegas)`}
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
        className
      )}
    >
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
      {showCount
        ? `Conectado con Contífico (${data.warehousesCount} bodegas)`
        : 'Conectado con Contífico'}
    </span>
  );
}
