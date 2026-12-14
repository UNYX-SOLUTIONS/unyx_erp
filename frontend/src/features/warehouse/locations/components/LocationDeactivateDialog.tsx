// frontend/src/features/warehouse/locations/components/LocationDeactivateDialog.tsx

'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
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
import { Textarea } from '@/components/ui/textarea';
import type { WarehouseLocationItem } from '../types/warehouse-location.types';
import { getLocationTotals } from '../utils/location-inventory';

interface Props {
  location: WarehouseLocationItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => void;
}

const DEFAULT_REASON =
  'Ubicación fuera de uso por reorganización de la bodega.';

const numberFormatter = new Intl.NumberFormat('es-EC');

export function LocationDeactivateDialog({
  location,
  open,
  onOpenChange,
  onConfirm,
}: Props) {
  const [reason, setReason] = useState(DEFAULT_REASON);

  useEffect(() => {
    if (open) {
      setReason(DEFAULT_REASON);
    }
  }, [open]);

  const totals = getLocationTotals(location);
  const canConfirm = reason.trim().length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="flex-row items-start gap-3 space-y-0 text-left">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4" />
          </span>
          <div>
            <DialogTitle className="text-base">Desactivar ubicación</DialogTitle>
            <DialogDescription className="text-xs">
              Ubicación {location.code}
            </DialogDescription>
          </div>
        </DialogHeader>

        <div className="max-h-[68vh] space-y-4 overflow-y-auto pr-1">
          <p className="text-xs text-gray-700 dark:text-slate-300">
            ¿Está seguro de desactivar esta ubicación?
          </p>

          <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-md border border-gray-200 bg-gray-50/60 px-3 py-2.5 text-[10px] dark:border-slate-700 dark:bg-slate-800/40">
            <div>
              <p className="text-gray-400 dark:text-slate-500">Bodega</p>
              <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                {location.warehouseCity} — {location.warehouseCode}
              </p>
            </div>
            <div>
              <p className="text-gray-400 dark:text-slate-500">Zona</p>
              <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                {location.zone}
              </p>
            </div>
            <div>
              <p className="text-gray-400 dark:text-slate-500">
                Tipo de ubicación
              </p>
              <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                {location.type === 'RACK'
                  ? 'Rack'
                  : location.type === 'FLOOR'
                    ? 'Almacenamiento en piso'
                    : location.type === 'DISPATCH'
                      ? 'Despacho'
                      : 'No disponibles'}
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
          </div>

          <ul className="space-y-1.5">
            <li className="flex items-center gap-2 text-[10px] text-gray-600 dark:text-slate-300">
              {totals.physical === 0 ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              ) : (
                <XCircle className="h-3.5 w-3.5 shrink-0 text-red-500" />
              )}
              {totals.physical === 0
                ? 'Sin existencias físicas.'
                : `La ubicación contiene ${numberFormatter.format(
                    totals.physical
                  )} unidades físicas.`}
            </li>
            <li className="flex items-center gap-2 text-[10px] text-gray-600 dark:text-slate-300">
              {totals.reserved === 0 ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              ) : (
                <XCircle className="h-3.5 w-3.5 shrink-0 text-red-500" />
              )}
              {totals.reserved === 0
                ? 'Sin unidades reservadas.'
                : `Existen ${numberFormatter.format(
                    totals.reserved
                  )} unidades reservadas.`}
            </li>
            <li className="flex items-center gap-2 text-[10px] text-gray-600 dark:text-slate-300">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              Sin operaciones pendientes.
            </li>
          </ul>

          <div>
            <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
              Motivo de desactivación
              <span className="ml-0.5 text-red-500">*</span>
            </p>
            <Textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={2}
              className="text-xs"
              maxLength={500}
            />
          </div>

          <p className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            La ubicación dejará de estar disponible para nuevas operaciones de
            inventario. Su información e historial se conservarán y podrá
            reactivarse posteriormente.
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={() => onConfirm(reason.trim())}
            disabled={!canConfirm}
            className="bg-red-600 text-white hover:bg-red-700"
          >
            Desactivar ubicación
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
