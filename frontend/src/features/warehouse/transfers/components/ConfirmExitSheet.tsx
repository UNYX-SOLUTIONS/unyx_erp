// frontend/src/features/warehouse/transfers/components/ConfirmExitSheet.tsx

'use client';

import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Info,
  Package,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import type {
  TransferGuide,
  TransferTransporter,
  WarehouseTransfer,
} from '../types/transfer.types';

interface Props {
  transfer: WarehouseTransfer;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (payload: {
    transporter: TransferTransporter;
    guide: TransferGuide;
    shipDate: string;
    estimatedArrivalDate: string;
    notes: string;
  }) => void;
}

const TRANSPORTERS = [
  { name: 'Luis Ramírez', idNumber: '1718293045' },
  { name: 'Carlos Vera', idNumber: '0912345678' },
  { name: 'Luis Torres', idNumber: '1712345678' },
  { name: 'Andrea Rivera', idNumber: '0923456789' },
];

const numberFormatter = new Intl.NumberFormat('es-EC');

function todayInputDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDays(value: string, days: number): string {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

export function ConfirmExitSheet({ transfer, open, onOpenChange, onConfirm }: Props) {
  const [transporterName, setTransporterName] = useState('');
  const [transporterId, setTransporterId] = useState('');
  const [plate, setPlate] = useState('');
  const [shipDate, setShipDate] = useState(todayInputDate());
  const [estimatedArrivalDate, setEstimatedArrivalDate] = useState(addDays(todayInputDate(), 1));
  const [notes, setNotes] = useState('');
  const [guide, setGuide] = useState<TransferGuide | null>(transfer.guide);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const transporter = transfer.transporter;
      setTransporterName(transporter?.name ?? '');
      setTransporterId(transporter?.idNumber ?? '');
      setPlate(transporter?.plate ?? '');
      setShipDate(transfer.shipDate ?? todayInputDate());
      setEstimatedArrivalDate(
        transfer.estimatedArrivalDate ?? addDays(transfer.shipDate ?? todayInputDate(), 1)
      );
      setNotes(transfer.notes ?? '');
      setGuide(transfer.guide);
    }
    wasOpenRef.current = open;
  }, [open, transfer]);

  const totalUnits = transfer.items.reduce((sum, item) => sum + item.requested, 0);
  const canConfirm =
    Boolean(transporterName) &&
    Boolean(transporterId) &&
    Boolean(plate.trim()) &&
    guide?.status === 'AUTHORIZED';

  const selectTransporter = (name: string) => {
    setTransporterName(name);
    const option = TRANSPORTERS.find((item) => item.name === name);
    setTransporterId(option?.idNumber ?? '');
  };

  const generateGuide = () => {
    const numericCode = transfer.code.replace(/\D/g, '');
    const number = `001-001-${String(Number(numericCode)).padStart(9, '0')}`;
    setGuide({
      number,
      date: shipDate,
      status: 'AUTHORIZED',
    });
    toast.success('Guía de remisión autorizada.');
  };

  const handleConfirm = () => {
    if (!canConfirm || !guide) {
      return;
    }
    onConfirm({
      transporter: {
        name: transporterName,
        idNumber: transporterId,
        plate: plate.trim().toUpperCase(),
      },
      guide,
      shipDate,
      estimatedArrivalDate,
      notes: notes.trim(),
    });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-lg">
        <SheetHeader className="border-b border-gray-100 dark:border-slate-800">
          <SheetTitle>Confirmar salida de bodega</SheetTitle>
          <SheetDescription>
            Transferencia {transfer.code} · {transfer.orderNumber ?? 'Interna'}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <div className="rounded-md border border-gray-100 bg-gray-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                Resumen de la transferencia
              </p>
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Todos los productos preparados
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-4 text-xs">
              <div>
                <p className="text-gray-400 dark:text-slate-500">Origen</p>
                <p className="mt-0.5 font-medium text-gray-900 dark:text-slate-100">
                  {transfer.source.city} — {transfer.source.code}
                </p>
              </div>
              <div>
                <p className="text-gray-400 dark:text-slate-500">Destino</p>
                <p className="mt-0.5 font-medium text-gray-900 dark:text-slate-100">
                  {transfer.destination.city} — {transfer.destination.code}
                </p>
              </div>
              <div>
                <p className="text-gray-400 dark:text-slate-500">Productos</p>
                <p className="mt-0.5 font-medium text-gray-900 dark:text-slate-100">
                  {numberFormatter.format(transfer.items.length)}
                </p>
              </div>
              <div>
                <p className="text-gray-400 dark:text-slate-500">
                  Unidades preparadas
                </p>
                <p className="mt-0.5 font-medium text-gray-900 dark:text-slate-100">
                  {numberFormatter.format(totalUnits)} de{' '}
                  {numberFormatter.format(totalUnits)}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              Información de traslado
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
                  Fecha de salida <span className="text-red-500">*</span>
                </p>
                <Input
                  type="date"
                  value={shipDate}
                  onChange={(event) => setShipDate(event.target.value)}
                />
              </div>
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
                  Fecha estimada de llegada <span className="text-red-500">*</span>
                </p>
                <Input
                  type="date"
                  value={estimatedArrivalDate}
                  onChange={(event) => setEstimatedArrivalDate(event.target.value)}
                />
              </div>
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
                  Transportista <span className="text-red-500">*</span>
                </p>
                <select
                  value={transporterName}
                  onChange={(event) => selectTransporter(event.target.value)}
                  className="h-9 w-full rounded-md border border-gray-200 bg-white px-2.5 text-xs text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="">Buscar o seleccionar transportista</option>
                  {TRANSPORTERS.map((transporter) => (
                    <option key={transporter.name} value={transporter.name}>
                      {transporter.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
                  Identificación del transportista
                </p>
                <div className="flex h-9 items-center rounded-md border border-gray-200 bg-gray-50 px-2.5 text-xs text-gray-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400">
                  {transporterId || 'Se completará al seleccionar'}
                </div>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
                  Placa del vehículo <span className="text-red-500">*</span>
                </p>
                <Input
                  value={plate}
                  onChange={(event) => setPlate(event.target.value.toUpperCase())}
                  placeholder="Ej. PBA-1234"
                  maxLength={10}
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
                  Observaciones del traslado (opcional)
                </p>
                <Textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Agregar notas o instrucciones de envío..."
                  rows={3}
                  maxLength={1000}
                />
              </div>
            </div>
          </div>

          <div className="space-y-2 rounded-md border border-gray-200 p-3 dark:border-slate-700">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                Guía de remisión
              </p>
              {guide?.status === 'AUTHORIZED' ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  Autorizada
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] text-gray-400 dark:text-slate-500">
                  <Clock className="h-3 w-3" />
                  Pendiente de emisión
                </span>
              )}
            </div>

            {guide ? (
              <div className="rounded-md border border-gray-100 bg-gray-50/60 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-gray-900 dark:text-slate-100">
                      {guide.number}
                    </p>
                    <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                      Emitida: {guide.date}
                    </p>
                  </div>
                  <span className="flex items-center gap-2 text-gray-400">
                    <button
                      type="button"
                      onClick={() => toast('Vista previa de guía', { description: guide.number })}
                      aria-label="Ver guía"
                      className="rounded p-1 hover:bg-gray-100 dark:hover:bg-slate-800"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toast('Descarga de guía', { description: guide.number })}
                      aria-label="Descargar guía"
                      className="rounded p-1 hover:bg-gray-100 dark:hover:bg-slate-800"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                  </span>
                </div>
                <p className="mt-2 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                  Documento validado correctamente
                </p>
              </div>
            ) : (
              <div className="space-y-2 text-[10px] text-gray-500 dark:text-slate-400">
                <p>
                  La guía de remisión deberá emitirse y validarse antes de confirmar la
                  salida de los productos.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={generateGuide}
                  className="gap-1.5"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Generar guía de remisión
                </Button>
              </div>
            )}
          </div>

          <p className="flex items-start gap-2 rounded-md border border-blue-100 bg-blue-50/50 px-3 py-2 text-[10px] text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Al confirmar la salida, la transferencia pasará al estado En tránsito. Las
            unidades permanecerán pendientes de recepción en la bodega de destino.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-gray-100 px-6 py-3 dark:border-slate-800">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={!canConfirm}
            className="gap-1.5 bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            <Package className="h-4 w-4" />
            Confirmar salida
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
