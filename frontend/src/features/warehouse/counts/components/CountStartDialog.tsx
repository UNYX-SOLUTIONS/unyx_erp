// frontend/src/features/warehouse/counts/components/CountStartDialog.tsx

'use client';

import { AlertTriangle, Check, ClipboardList } from 'lucide-react';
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

export function CountStartDialog({
  count,
  open,
  onOpenChange,
  onConfirm,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="flex-row items-start gap-3 space-y-0 text-left">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-blue-100 bg-blue-50 text-blue-600 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
            <ClipboardList className="h-4 w-4" />
          </span>
          <div>
            <DialogTitle className="text-base">
              Iniciar conteo de inventario
            </DialogTitle>
            <DialogDescription className="text-xs">
              Conteo {count.code}
            </DialogDescription>
          </div>
        </DialogHeader>

        <p className="text-xs text-gray-700 dark:text-slate-300">
          ¿Está seguro de iniciar el conteo físico de las ubicaciones
          seleccionadas?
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
            <p className="text-gray-400 dark:text-slate-500">Ubicaciones</p>
            <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
              {count.estimatedLocations} ubicaciones
            </p>
          </div>
          <div>
            <p className="text-gray-400 dark:text-slate-500">
              Registros estimados
            </p>
            <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
              {numberFormatter.format(count.estimatedRecords)} registros
            </p>
          </div>
        </div>

        <div>
          <p className="text-[11px] font-medium text-gray-700 dark:text-slate-300">
            Al iniciar el conteo:
          </p>
          <ul className="mt-1.5 space-y-1.5">
            {[
              'Se actualizarán los registros de inventario que deben verificarse.',
              'Se habilitará el registro de cantidades físicas.',
              'Las cantidades esperadas permanecerán ocultas durante el conteo.',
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

        <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Los movimientos físicos de las ubicaciones seleccionadas estarán
            temporalmente restringidos durante el conteo.
          </span>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={onConfirm}
            className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            Iniciar conteo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
