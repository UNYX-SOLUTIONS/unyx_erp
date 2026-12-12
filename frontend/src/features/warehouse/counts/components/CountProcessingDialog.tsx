// frontend/src/features/warehouse/counts/components/CountProcessingDialog.tsx

'use client';

import { useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  Link2,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { useCountStore } from '../stores/count-store';
import type { InventoryCount } from '../types/inventory-count.types';
import { signedUnits } from '../utils/count-resolution';

interface Props {
  count: InventoryCount;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CountProcessingDialog({
  count,
  open,
  onOpenChange,
}: Props) {
  const advanceAdjustmentSync = useCountStore(
    (state) => state.advanceAdjustmentSync
  );
  const retryAdjustmentSync = useCountStore(
    (state) => state.retryAdjustmentSync
  );

  const syncStatus = count.approval?.syncStatus ?? null;
  const isProcessing = syncStatus === 'PROCESSING';
  const isError = syncStatus === 'ERROR';

  useEffect(() => {
    if (!open) {
      return;
    }
    if (syncStatus === 'COMPLETED') {
      const timer = setTimeout(() => onOpenChange(false), 700);
      return () => clearTimeout(timer);
    }
    if (syncStatus === 'PROCESSING') {
      const timer = setTimeout(
        () => advanceAdjustmentSync(count.code),
        900
      );
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [
    advanceAdjustmentSync,
    count.adjustments,
    count.code,
    onOpenChange,
    open,
    syncStatus,
  ]);

  const total = count.adjustments.length;
  const synced = count.adjustments.filter(
    (adjustment) => adjustment.status === 'SYNCED'
  ).length;
  const progress = total > 0 ? Math.round((synced / total) * 100) : 0;
  const failed = count.adjustments.find(
    (adjustment) => adjustment.status === 'ERROR'
  );
  const firstPending = count.adjustments.find(
    (adjustment) => adjustment.status === 'PENDING'
  );
  const conciliated = count.locations.flatMap((location) =>
    location.records
      .filter((record) => record.resolution?.type === 'RECONCILE')
      .map((record) => ({ record, location }))
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader className="flex-row items-start gap-3 space-y-0 text-left">
          <span
            className={cn(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-md border',
              isError
                ? 'border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
                : 'border-blue-100 bg-blue-50 text-blue-600 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300'
            )}
          >
            {isError ? (
              <AlertTriangle className="h-4 w-4" />
            ) : (
              <ClipboardList className="h-4 w-4" />
            )}
          </span>
          <div>
            <DialogTitle className="text-base">
              {isError
                ? 'Sincronización incompleta'
                : 'Procesando ajustes de inventario'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Conteo #{count.code}
            </DialogDescription>
          </div>
        </DialogHeader>

        <div className="max-h-[68vh] space-y-4 overflow-y-auto pr-1">
          <p className="text-xs text-gray-700 dark:text-slate-300">
            {isError
              ? 'El conteo ha sido aprobado, pero uno de los ajustes no pudo sincronizarse con Contifico.'
              : 'Estamos ejecutando los ajustes aprobados y sincronizando las existencias con Contifico.'}
          </p>

          <div>
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-gray-600 dark:text-slate-300">
                Progreso de ejecución: {synced} de {total} ajustes
              </span>
              <span className="font-semibold text-blue-700 dark:text-blue-300">
                {progress}%
              </span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-slate-800">
              <div
                className={cn(
                  'h-2 rounded-full transition-all',
                  isError
                    ? 'bg-amber-500'
                    : 'bg-blue-600 dark:bg-blue-500'
                )}
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          <div className="space-y-2">
            {count.adjustments.map((adjustment) => {
              const isCurrent =
                isProcessing && adjustment.id === firstPending?.id;
              return (
                <div
                  key={adjustment.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-gray-200 px-3 py-2 text-[10px] dark:border-slate-700"
                >
                  <div>
                    <p className="font-medium text-gray-800 dark:text-slate-200">
                      {adjustment.productName} · {adjustment.sku}
                    </p>
                    <p
                      className={cn(
                        'mt-0.5',
                        adjustment.quantity < 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-emerald-600 dark:text-emerald-300'
                      )}
                    >
                      Ajuste{' '}
                      {adjustment.quantity < 0 ? 'negativo' : 'positivo'} ·{' '}
                      {signedUnits(adjustment.quantity)} unidades
                    </p>
                  </div>
                  {adjustment.status === 'SYNCED' ? (
                    <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Sincronizado
                    </span>
                  ) : adjustment.status === 'ERROR' ? (
                    <span className="inline-flex items-center gap-1 font-medium text-red-600 dark:text-red-400">
                      <AlertTriangle className="h-3 w-3" />
                      Error de sincronización
                    </span>
                  ) : isCurrent ? (
                    <span className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-blue-300">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Sincronizando...
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-gray-500 dark:text-slate-400">
                      <Clock className="h-3 w-3" />
                      Pendiente
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {isError && failed && (
            <div className="space-y-2 rounded-md border border-red-200 bg-red-50/60 px-3 py-2.5 text-[10px] text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
              <div>
                <p className="font-semibold">
                  No se recibió confirmación de Contifico.
                </p>
                <p className="mt-0.5">
                  Tiempo de espera de respuesta agotado.
                </p>
              </div>
              <p className="flex flex-wrap gap-x-4 gap-y-1 border-t border-red-200 pt-2 dark:border-red-500/30">
                <span>
                  Registro en ERP:{' '}
                  <strong className="font-semibold">Confirmado</strong>
                </span>
                <span>
                  Registro en Contifico:{' '}
                  <strong className="font-semibold">Por verificar</strong>
                </span>
                <span>
                  Intentos realizados:{' '}
                  <strong className="font-semibold">
                    {(count.approval?.retryCount ?? 0) + 1}
                  </strong>
                </span>
              </p>
            </div>
          )}

          {conciliated.map(({ record, location }) => (
            <div
              key={`${record.id}-conciliation`}
              className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-[10px] text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
            >
              <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div>
                <p className="font-semibold">
                  Movimiento {record.resolution?.movementReference} conciliado
                </p>
                <p className="mt-0.5">
                  {record.name} — {record.sku} · Ubicación{' '}
                  {location.code}. No requiere ejecución adicional.
                </p>
              </div>
            </div>
          ))}

          <p
            className={cn(
              'flex items-start gap-2 rounded-md border px-3 py-2 text-[10px]',
              isError
                ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
                : 'border-blue-100 bg-blue-50/50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300'
            )}
          >
            <AlertTriangle
              className={cn(
                'mt-0.5 h-3.5 w-3.5 shrink-0',
                !isError && 'hidden'
              )}
            />
            <span>
              {isError
                ? 'Los ajustes exitosos no se ejecutarán nuevamente. El sistema verificará el movimiento pendiente antes de reintentar su sincronización.'
                : 'El conteo ha sido aprobado. Las operaciones se están procesando. No es necesario volver a aprobar el conteo.'}
            </span>
          </p>
        </div>

        <DialogFooter>
          {isError ? (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cerrar
              </Button>
              <Button
                onClick={() => retryAdjustmentSync(count.code)}
                className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reintentar sincronización
              </Button>
            </>
          ) : (
            <Button
              disabled
              className="gap-1.5 bg-blue-600 text-gray-50 dark:text-slate-100"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {syncStatus === 'COMPLETED'
                ? 'Sincronización completada'
                : 'Procesando ajustes...'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
