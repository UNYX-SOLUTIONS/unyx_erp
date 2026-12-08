// frontend/src/features/orders/components/detail/OrderPaymentSheet.tsx

'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileText,
  Loader2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { OrderDetailDto } from '../../types/order-api.types';
import type {
  OrderPayment,
  OrderPaymentInput,
  OrderPaymentMethod,
} from '../../types/order-payments.types';
import {
  formatPaymentFileSize,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  todayInputDate,
} from '../../utils/order-payments';
import { formatOrderMoney } from '../../utils/format';
import { fieldSelectClass } from './OrderFormField';

interface Props {
  order: OrderDetailDto;
  payment: OrderPayment | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (input: OrderPaymentInput) => void;
  onDelete: (payment: OrderPayment) => void;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const PREVIEW_LIMIT = 2 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png']);

export function OrderPaymentSheet({
  order,
  payment,
  open,
  onOpenChange,
  onSave,
  onDelete,
}: Props) {
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayInputDate());
  const [method, setMethod] = useState<OrderPaymentMethod | ''>('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileSize, setFileSize] = useState<number | null>(null);
  const [fileType, setFileType] = useState<string | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [readingFile, setReadingFile] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    if (payment) {
      setAmount(String(payment.amount));
      setDate(payment.date);
      setMethod(payment.method);
      setReference(payment.reference);
      setNotes(payment.notes);
      setFileName(payment.fileName);
      setFileSize(payment.fileSize);
      setFileType(payment.fileType);
      setPreviewDataUrl(payment.previewDataUrl);
    } else {
      setAmount('');
      setDate(todayInputDate());
      setMethod('');
      setReference('');
      setNotes('');
      setFileName(null);
      setFileSize(null);
      setFileType(null);
      setPreviewDataUrl(null);
    }
    setDeleteOpen(false);
  }, [open, payment]);

  const amountNumber = Number(amount);
  const canSave =
    Number.isFinite(amountNumber) &&
    amountNumber > 0 &&
    Boolean(date) &&
    Boolean(method);

  const handleFile = (file: File | undefined) => {
    if (!file) {
      return;
    }
    if (!ALLOWED_TYPES.has(file.type)) {
      toast.error('El comprobante debe ser PDF, JPG o PNG.');
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      toast.error('El archivo supera el máximo de 10 MB.');
      return;
    }

    setFileName(file.name);
    setFileSize(file.size);
    setFileType(file.type);
    setPreviewDataUrl(null);

    if (file.type.startsWith('image/') && file.size <= PREVIEW_LIMIT) {
      setReadingFile(true);
      const reader = new FileReader();
      reader.onload = () => {
        setPreviewDataUrl(typeof reader.result === 'string' ? reader.result : null);
        setReadingFile(false);
      };
      reader.onerror = () => {
        setPreviewDataUrl(null);
        setReadingFile(false);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDownload = () => {
    if (!previewDataUrl || !fileName) {
      toast('Descarga de comprobante', {
        description: 'La descarga se habilitará al conectar el backend.',
      });
      return;
    }
    const link = document.createElement('a');
    link.href = previewDataUrl;
    link.download = fileName;
    link.click();
  };

  const handleSave = () => {
    if (!canSave) {
      toast.error('Completa el monto, la fecha y el método de pago.');
      return;
    }
    onSave({
      amount: Math.round(amountNumber * 100) / 100,
      date,
      method: method as OrderPaymentMethod,
      reference: reference.trim(),
      notes: notes.trim(),
      fileName,
      fileSize,
      fileType,
      previewDataUrl,
    });
  };

  const isEditing = Boolean(payment);

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="sm:max-w-md">
          <SheetHeader className="border-b border-gray-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <SheetTitle>
                {isEditing ? `Abono #${String(payment?.number).padStart(3, '0')}` : 'Registrar abono'}
              </SheetTitle>
              {payment && (
                <span className="rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5 text-[10px] font-medium text-gray-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                  {PAYMENT_STATUS_LABELS[payment.status]}
                </span>
              )}
            </div>
            <SheetDescription>
              {order.number} · {order.customer.name}
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                Comprobante de pago adjunto
              </p>

              {fileName ? (
                <div className="space-y-2 rounded-md border border-gray-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                  {previewDataUrl ? (
                    <div
                      role="img"
                      aria-label={fileName}
                      className="h-40 w-full rounded bg-gray-100 bg-contain bg-center bg-no-repeat dark:bg-slate-800"
                      style={{ backgroundImage: `url("${previewDataUrl}")` }}
                    />
                  ) : (
                    <div className="flex h-32 items-center justify-center rounded bg-gray-50 dark:bg-slate-800/60">
                      {readingFile ? (
                        <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
                      ) : (
                        <FileText className="h-8 w-8 text-gray-300 dark:text-slate-600" />
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-gray-500 dark:text-slate-400">
                    <span className="truncate">
                      {fileName} {fileSize ? `· ${formatPaymentFileSize(fileSize)}` : ''}
                    </span>
                    <span className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handleDownload}
                        className="inline-flex items-center gap-1 font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
                      >
                        <Download className="h-3 w-3" />
                        Descargar
                      </button>
                      <button
                        type="button"
                        onClick={() => inputRef.current?.click()}
                        className="font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
                      >
                        Reemplazar archivo
                      </button>
                    </span>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    handleFile(event.dataTransfer.files?.[0]);
                  }}
                  className="flex w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-300 bg-gray-50/60 px-4 py-8 text-center transition-colors hover:bg-gray-50 dark:border-slate-600 dark:bg-slate-800/30 dark:hover:bg-slate-800/50"
                >
                  <Upload className="h-5 w-5 text-gray-400 dark:text-slate-500" />
                  <span className="text-xs text-gray-600 dark:text-slate-300">
                    Arrastra un archivo o examina tu equipo
                  </span>
                  <span className="text-[10px] text-gray-400 dark:text-slate-500">
                    PDF, JPG o PNG (máx. 10 MB)
                  </span>
                </button>
              )}

              <input
                ref={inputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                className="hidden"
                onChange={(event) => {
                  handleFile(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
                  Monto del abono en USD <span className="text-red-500">*</span>
                </p>
                <Input
                  type="number"
                  min={0}
                  step={0.01}
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="0.00"
                />
              </div>
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
                  Fecha del pago <span className="text-red-500">*</span>
                </p>
                <Input
                  type="date"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
                Método de pago <span className="text-red-500">*</span>
              </p>
              <select
                value={method}
                onChange={(event) => setMethod(event.target.value as OrderPaymentMethod | '')}
                className={cn(fieldSelectClass, 'bg-white')}
              >
                <option value="">Seleccionar método...</option>
                {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
                Número de referencia o transacción
              </p>
              <Input
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                placeholder="Ej. TRF-000123"
                maxLength={100}
              />
            </div>

            <div className="space-y-1">
              <p className="text-[11px] font-medium text-gray-600 dark:text-slate-400">
                Observaciones
              </p>
              <Textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Notas adicionales sobre el pago..."
                rows={3}
                maxLength={1000}
              />
            </div>
          </div>

          <SheetFooter className="justify-between sm:justify-between">
            {isEditing && payment ? (
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="text-left text-[11px] font-medium text-red-600 hover:text-red-700 dark:text-red-400"
              >
                Eliminar abono
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={handleSave}
                disabled={!canSave}
                className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
              >
                {isEditing ? 'Guardar cambios' : 'Registrar abono'}
              </Button>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div>
                <DialogTitle>Eliminar abono</DialogTitle>
                <DialogDescription className="mt-1">
                  ¿Estás seguro de que deseas eliminar este abono?
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {payment && (
            <div className="flex items-center justify-between gap-3 rounded-md border border-gray-200 bg-gray-50/70 px-3 py-2.5 text-xs dark:border-slate-700 dark:bg-slate-800/40">
              <div>
                <p className="font-medium text-gray-900 dark:text-slate-100">
                  Abono #{String(payment.number).padStart(3, '0')}
                </p>
                <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
                  {payment.method ? PAYMENT_METHOD_LABELS[payment.method] : '—'} ·{' '}
                  {payment.fileName ?? 'Sin comprobante'}
                </p>
              </div>
              <span className="font-semibold text-gray-900 dark:text-slate-100">
                {formatOrderMoney(payment.amount)}
              </span>
            </div>
          )}

          <p className="text-[11px] text-gray-500 dark:text-slate-400">
            Se eliminará el abono del registro y se actualizará el saldo estimado del pedido.
          </p>

          <DialogFooter className="gap-2 sm:space-x-0">
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (payment) {
                  onDelete(payment);
                }
                setDeleteOpen(false);
              }}
            >
              Eliminar abono
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
