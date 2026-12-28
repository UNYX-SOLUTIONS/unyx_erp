// frontend/src/features/logistics/components/control-center/SignatureCaptureDialog.tsx

'use client';

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { Dispatch } from '../../types/logistics.types';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dispatch: Dispatch;
  deliveredUnits: number;
  totalUnits: number;
  initialSignature?: string | null;
  onSave: (dataUrl: string) => void;
}

export function SignatureCaptureDialog({
  open,
  onOpenChange,
  dispatch,
  deliveredUnits,
  totalUnits,
  initialSignature,
  onSave,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef({ x: 0, y: 0 });
  const [hasDrawn, setHasDrawn] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    const frame = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      const context = canvas.getContext('2d');
      if (!context) {
        return;
      }
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, rect.width, rect.height);
      context.lineWidth = 2;
      context.lineCap = 'round';
      context.lineJoin = 'round';
      context.strokeStyle = '#111827';
      setHasDrawn(false);

      if (initialSignature) {
        const image = new Image();
        image.onload = () => {
          const scale = Math.min(
            rect.width / image.width,
            rect.height / image.height
          );
          const width = image.width * scale;
          const height = image.height * scale;
          context.drawImage(
            image,
            (rect.width - width) / 2,
            (rect.height - height) / 2,
            width,
            height
          );
          setHasDrawn(true);
        };
        image.src = initialSignature;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [initialSignature, open]);

  const pointFromEvent = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  };

  const handlePointerDown = (
    event: ReactPointerEvent<HTMLCanvasElement>
  ) => {
    event.preventDefault();
    const canvas = event.currentTarget;
    const context = canvas.getContext('2d');
    if (!context) {
      return;
    }
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Ignore pointer capture failures.
    }
    const point = pointFromEvent(event);
    drawingRef.current = true;
    lastPointRef.current = point;
    context.beginPath();
    context.moveTo(point.x, point.y);
    context.lineTo(point.x + 0.01, point.y + 0.01);
    context.stroke();
    setHasDrawn(true);
  };

  const handlePointerMove = (
    event: ReactPointerEvent<HTMLCanvasElement>
  ) => {
    if (!drawingRef.current) {
      return;
    }
    const context = event.currentTarget.getContext('2d');
    if (!context) {
      return;
    }
    const point = pointFromEvent(event);
    context.beginPath();
    context.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    context.lineTo(point.x, point.y);
    context.stroke();
    lastPointRef.current = point;
  };

  const handlePointerUp = (
    event: ReactPointerEvent<HTMLCanvasElement>
  ) => {
    drawingRef.current = false;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore pointer capture failures.
    }
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const context = canvas.getContext('2d');
    if (!context) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, rect.width, rect.height);
    context.lineWidth = 2;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = '#111827';
    setHasDrawn(false);
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasDrawn) {
      return;
    }
    onSave(canvas.toDataURL('image/png'));
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-base">Firma del receptor</DialogTitle>
          <DialogDescription className="text-xs">
            {dispatch.code} · {dispatch.orderNumber}
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-gray-900 dark:text-slate-100">
              {dispatch.clientName}
            </p>
            <p className="mt-0.5 text-[10px] text-gray-500 dark:text-slate-400">
              Al firmar, confirma la recepción de las cantidades indicadas
            </p>
          </div>
          <p className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-300">
            <CheckCircle2 className="h-3 w-3" />
            {deliveredUnits} de {totalUnits} unidades entregadas
          </p>
        </div>

        <div className="relative h-44 overflow-hidden rounded-md border border-gray-200 bg-white dark:border-slate-700">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            className="absolute inset-0 h-full w-full touch-none cursor-crosshair"
          />
          {!hasDrawn && (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-gray-400">
              Firme aquí
            </span>
          )}
          <span className="pointer-events-none absolute bottom-9 left-8 right-8 border-t border-dashed border-gray-300" />
          <span className="pointer-events-none absolute bottom-3 left-0 right-0 text-center text-[9px] text-gray-400">
            Firma del receptor
          </span>
        </div>

        <button
          type="button"
          onClick={clearSignature}
          disabled={!hasDrawn}
          className="inline-flex w-fit items-center gap-1 text-[10px] font-medium text-gray-600 hover:underline disabled:opacity-40 dark:text-slate-300"
        >
          <RotateCcw className="h-3 w-3" />
          Limpiar firma
        </button>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={handleSave}
            disabled={!hasDrawn}
            className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            Guardar firma
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
