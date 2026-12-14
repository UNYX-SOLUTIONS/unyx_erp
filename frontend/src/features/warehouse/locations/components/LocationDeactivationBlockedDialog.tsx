// frontend/src/features/warehouse/locations/components/LocationDeactivationBlockedDialog.tsx

'use client';

import {
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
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
import type { WarehouseLocationItem } from '../types/warehouse-location.types';
import { getLocationTotals } from '../utils/location-inventory';

interface Props {
  location: WarehouseLocationItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onViewStock: () => void;
}

const numberFormatter = new Intl.NumberFormat('es-EC');

export function LocationDeactivationBlockedDialog({
  location,
  open,
  onOpenChange,
  onViewStock,
}: Props) {
  const totals = getLocationTotals(location);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="flex-row items-start gap-3 space-y-0 text-left">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4" />
          </span>
          <div>
            <DialogTitle className="text-base">
              No se puede desactivar la ubicación
            </DialogTitle>
            <DialogDescription className="text-xs">
              Ubicación {location.code}
            </DialogDescription>
          </div>
        </DialogHeader>

        <div className="space-y-4">
          <p className="text-xs text-gray-700 dark:text-slate-300">
            La ubicación contiene existencias asociadas que impiden su
            desactivación.
          </p>

          <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-md border border-gray-200 bg-gray-50/60 px-3 py-2.5 text-[10px] dark:border-slate-700 dark:bg-slate-800/40">
            <div>
              <p className="text-gray-400 dark:text-slate-500">Bodega</p>
              <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                {location.warehouseCity} — {location.warehouseCode}
              </p>
            </div>
            <div>
              <p className="text-gray-400 dark:text-slate-500">
                Estado actual
              </p>
              <span className="mt-0.5 inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Activa
              </span>
            </div>
            <div>
              <p className="text-gray-400 dark:text-slate-500">
                Unidades físicas
              </p>
              <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                {numberFormatter.format(totals.physical)}
              </p>
            </div>
            <div>
              <p className="text-gray-400 dark:text-slate-500">
                Unidades reservadas
              </p>
              <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                {numberFormatter.format(totals.reserved)}
              </p>
            </div>
            <div>
              <p className="text-gray-400 dark:text-slate-500">
                Unidades no disponibles
              </p>
              <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                {numberFormatter.format(totals.unavailable)}
              </p>
            </div>
            <div>
              <p className="text-gray-400 dark:text-slate-500">
                Unidades disponibles
              </p>
              <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                {numberFormatter.format(totals.available)}
              </p>
            </div>
          </div>

          <ul className="space-y-1.5">
            <li className="flex items-center gap-2 text-[10px] text-gray-600 dark:text-slate-300">
              {totals.physical > 0 ? (
                <XCircle className="h-3.5 w-3.5 shrink-0 text-red-500" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              )}
              {totals.physical > 0
                ? `La ubicación contiene ${numberFormatter.format(
                    totals.physical
                  )} unidades físicas.`
                : 'Sin existencias físicas.'}
            </li>
            <li className="flex items-center gap-2 text-[10px] text-gray-600 dark:text-slate-300">
              {totals.reserved > 0 ? (
                <XCircle className="h-3.5 w-3.5 shrink-0 text-red-500" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              )}
              {totals.reserved > 0
                ? `Existen ${numberFormatter.format(
                    totals.reserved
                  )} unidades reservadas.`
                : 'Sin unidades reservadas.'}
            </li>
            <li className="flex items-center gap-2 text-[10px] text-gray-600 dark:text-slate-300">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              Sin operaciones pendientes.
            </li>
          </ul>

          <p className="flex items-start gap-2 rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Para desactivar esta ubicación, primero deberá gestionar las
            reservas y trasladar todas las existencias a otra ubicación activa
            de la misma bodega.
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
          <Button
            onClick={onViewStock}
            className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            Ver existencias
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
