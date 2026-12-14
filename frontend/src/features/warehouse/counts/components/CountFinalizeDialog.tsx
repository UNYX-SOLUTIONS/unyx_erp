// frontend/src/features/warehouse/counts/components/CountFinalizeDialog.tsx

'use client';

import { Check, ClipboardCheck, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { InventoryCount } from '../types/inventory-count.types';

interface Props {
  count: InventoryCount;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

const numberFormatter = new Intl.NumberFormat('es-EC');

export function CountFinalizeDialog({
  count,
  open,
  onOpenChange,
  onConfirm,
}: Props) {
  const records = count.locations.flatMap((location) => location.records);
  const totalLocations = count.locations.length;
  const completedLocations = count.locations.filter(
    (location) =>
      location.records.length > 0 &&
      location.records.every((record) => record.counted !== null)
  ).length;
  const findings = records.filter((record) => record.isFinding).length;
  const progress =
    count.estimatedRecords > 0
      ? Math.min(
          100,
          Math.round(
            (count.countedRecords / count.estimatedRecords) * 100
          )
        )
      : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="flex-row items-start gap-3 space-y-0 text-left">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-blue-100 bg-blue-50 text-blue-600 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
            <ClipboardCheck className="h-4 w-4" />
          </span>
          <div>
            <DialogTitle className="text-base">
              Finalizar conteo físico
            </DialogTitle>
            <DialogDescription className="text-xs">
              Conteo {count.code}
            </DialogDescription>
          </div>
        </DialogHeader>

        <p className="text-xs text-gray-700 dark:text-slate-300">
          ¿Está seguro de finalizar el conteo físico y enviarlo a revisión?
        </p>

        <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-md border border-gray-200 bg-gray-50/60 px-3 py-2.5 text-[10px] dark:border-slate-700 dark:bg-slate-800/40">
          <div>
            <p className="text-gray-400 dark:text-slate-500">Bodega</p>
            <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
              {count.warehouse.city} — {count.warehouse.code}
            </p>
          </div>
          <div>
            <p className="text-gray-400 dark:text-slate-500">Responsable</p>
            <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
              {count.responsible}
            </p>
          </div>
          <div>
            <p className="text-gray-400 dark:text-slate-500">
              Ubicaciones completadas
            </p>
            <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
              {completedLocations} de {totalLocations}
            </p>
          </div>
          <div>
            <p className="text-gray-400 dark:text-slate-500">
              Registros contados
            </p>
            <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
              {numberFormatter.format(count.countedRecords)} de{' '}
              {numberFormatter.format(count.estimatedRecords)}
            </p>
          </div>
          <div>
            <p className="text-gray-400 dark:text-slate-500">
              Hallazgos registrados
            </p>
            <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
              {findings}
            </p>
          </div>
          <div>
            <p className="text-gray-400 dark:text-slate-500">Progreso</p>
            <p className="mt-0.5 font-medium text-emerald-600 dark:text-emerald-300">
              {progress}%
            </p>
          </div>
        </div>

        <div>
          <p className="text-[11px] font-medium text-gray-700 dark:text-slate-300">
            Al finalizar el conteo:
          </p>
          <ul className="mt-1.5 space-y-1.5">
            {[
              'Se guardarán las cantidades físicas registradas.',
              'El conteo cambiará al estado En revisión.',
              'Se habilitará la comparación con las existencias esperadas.',
              'Se bloqueará la edición directa de las cantidades contadas.',
            ].map((item) => (
              <li
                key={item}
                className="flex items-start gap-2 text-[10px] text-gray-600 dark:text-slate-300"
              >
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="flex items-start gap-2 rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          No se realizarán ajustes de inventario hasta que las diferencias sean
          revisadas y aprobadas por un usuario autorizado.
        </p>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={onConfirm}
            className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            Enviar a revisión
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
