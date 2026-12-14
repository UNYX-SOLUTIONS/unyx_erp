// frontend/src/features/warehouse/locations/components/LocationReactivateDialog.tsx

'use client';

import { useEffect, useState } from 'react';
import { Info, RefreshCw } from 'lucide-react';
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

interface Props {
  location: WarehouseLocationItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => void;
}

const DEFAULT_REASON =
  'Ubicación habilitada nuevamente para almacenamiento de productos.';

export function LocationReactivateDialog({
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

  const canConfirm = reason.trim().length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="flex-row items-start gap-3 space-y-0 text-left">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-blue-100 bg-blue-50 text-blue-600 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
            <RefreshCw className="h-4 w-4" />
          </span>
          <div>
            <DialogTitle className="text-base">Reactivar ubicación</DialogTitle>
            <DialogDescription className="text-xs">
              Ubicación {location.code}
            </DialogDescription>
          </div>
        </DialogHeader>

        <div className="space-y-4">
          <p className="text-xs text-gray-700 dark:text-slate-300">
            ¿Está seguro de reactivar esta ubicación?
          </p>

          <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-md border border-gray-200 bg-gray-50/60 px-3 py-2.5 text-[10px] dark:border-slate-700 dark:bg-slate-800/40">
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                Bodega
              </p>
              <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                {location.warehouseCity} — {location.warehouseCode}
              </p>
            </div>
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                Zona
              </p>
              <p className="mt-0.5 font-medium text-gray-800 dark:text-slate-200">
                {location.zone}
              </p>
            </div>
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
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
              <p className="text-[9px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                Estado actual
              </p>
              <span className="mt-0.5 inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-2 py-0.5 font-medium text-gray-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                <span className="h-1.5 w-1.5 rounded-full bg-gray-400" />
                Inactiva
              </span>
            </div>
          </div>

          <div>
            <p className="mb-1 text-[10px] font-medium text-gray-600 dark:text-slate-300">
              Motivo de reactivación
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

          <p className="flex items-start gap-2 rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            La ubicación volverá a estar disponible para operaciones de
            inventario. Se conservará toda su información e historial de
            actividad.
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={() => onConfirm(reason.trim())}
            disabled={!canConfirm}
            className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            Reactivar ubicación
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
