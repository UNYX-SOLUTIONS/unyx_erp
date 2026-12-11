// frontend/src/features/warehouse/transfers/components/RegisterArrivalDialog.tsx

'use client';

import { useEffect, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { WarehouseTransfer } from '../types/transfer.types';

interface Props {
  transfer: WarehouseTransfer;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (payload: {
    arrivalDate: string;
    arrivalTime: string;
    notes: string;
  }) => void;
}

function todayInputDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function currentInputTime(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(
    2,
    '0'
  )}`;
}

const numberFormatter = new Intl.NumberFormat('es-EC');

export function RegisterArrivalDialog({
  transfer,
  open,
  onOpenChange,
  onConfirm,
}: Props) {
  const [arrivalDate, setArrivalDate] = useState(todayInputDate());
  const [arrivalTime, setArrivalTime] = useState(currentInputTime());
  const [notes, setNotes] = useState('');
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setArrivalDate(todayInputDate());
      setArrivalTime(currentInputTime());
      setNotes('');
    }
    wasOpenRef.current = open;
  }, [open]);

  const sentUnits = transfer.items.reduce((sum, item) => sum + item.sent, 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Registrar llegada</DialogTitle>
          <DialogDescription>
            Transferencia {transfer.code} · Confirme que los productos han llegado
            físicamente a la bodega de destino.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 rounded-md border border-gray-100 bg-gray-50/60 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                Origen
              </p>
              <p className="mt-1 font-medium text-gray-900 dark:text-slate-100">
                {transfer.source.city} — {transfer.source.code}
              </p>
              <p className="mt-1 text-[10px] text-gray-500 dark:text-slate-400">
                Productos: {numberFormatter.format(transfer.items.length)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                Destino
              </p>
              <p className="mt-1 font-medium text-gray-900 dark:text-slate-100">
                {transfer.destination.city} — {transfer.destination.code}
              </p>
              <p className="mt-1 text-[10px] text-gray-500 dark:text-slate-400">
                Unidades enviadas: {numberFormatter.format(sentUnits)}
              </p>
            </div>
            <div className="col-span-2 border-t border-gray-200 pt-3 dark:border-slate-700">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                Responsable de destino
              </p>
              <p className="mt-1 font-medium text-gray-900 dark:text-slate-100">
                {transfer.destination.responsible}
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
                Fecha de llegada <span className="text-red-500">*</span>
              </p>
              <Input
                type="date"
                value={arrivalDate}
                onChange={(event) => setArrivalDate(event.target.value)}
              />
            </div>
            <div className="space-y-1">
              <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
                Hora de llegada
              </p>
              <Input
                type="time"
                value={arrivalTime}
                onChange={(event) => setArrivalTime(event.target.value)}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
                Observaciones de llegada (opcional)
              </p>
              <Textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Ingrese novedades o comentarios sobre la llegada..."
                rows={3}
                maxLength={1000}
              />
            </div>
          </div>

          <p className="flex items-start gap-2 rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Registrar la llegada no confirma la recepción de los productos ni genera
            movimientos de ingreso de inventario.
          </p>
        </div>

        <DialogFooter className="gap-2 sm:space-x-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={() => {
              onConfirm({ arrivalDate, arrivalTime, notes: notes.trim() });
            }}
            className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            Confirmar llegada
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
