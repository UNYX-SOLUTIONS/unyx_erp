// frontend/src/features/warehouse/preparation/components/PreparationIncidentSheet.tsx

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, Info, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ProductThumbnail } from '@/components/ui/product-thumbnail';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import type {
  PreparationOrder,
  PreparationOrderItem,
} from '../types/preparation.types';
import type { PickingLocationBreakdownRow } from '../utils/preparation-activity';

const INCIDENT_TYPES = [
  'Unidades no encontradas',
  'Producto dañado',
  'Producto incorrecto',
  'Stock insuficiente en ubicación',
  'Embalaje defectuoso',
  'Otro',
] as const;

export interface SubmitIncidentPayload {
  incidentType: string;
  locationId: string;
  locationCode: string;
  affectedUnits: number;
  description: string;
  evidenceNames: string[];
}

interface AttachedEvidence {
  id: string;
  name: string;
  previewUrl: string;
}

interface PreparationIncidentSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: PreparationOrder;
  warehouseDisplay: string;
  item: PreparationOrderItem | null;
  breakdownRows: PickingLocationBreakdownRow[];
  submitting: boolean;
  onSubmit: (payload: SubmitIncidentPayload) => Promise<boolean>;
}

export function PreparationIncidentSheet({
  open,
  onOpenChange,
  order,
  warehouseDisplay,
  item,
  breakdownRows,
  submitting,
  onSubmit,
}: PreparationIncidentSheetProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [incidentType, setIncidentType] = useState<string>(INCIDENT_TYPES[0]);
  const [locationId, setLocationId] = useState<string>('');
  const [affectedUnits, setAffectedUnits] = useState<string>('1');
  const [description, setDescription] = useState<string>('');
  const [evidence, setEvidence] = useState<AttachedEvidence[]>([]);

  useEffect(() => {
    if (!open || !item) {
      return;
    }
    const defaultRow =
      breakdownRows.find((row) => row.pending > 0) ?? breakdownRows[0] ?? null;
    const defaultMax = defaultRow
      ? defaultRow.pending > 0
        ? defaultRow.pending
        : Math.max(1, defaultRow.assigned)
      : Math.max(1, item.authorizedQuantity);

    setIncidentType(INCIDENT_TYPES[0]);
    setLocationId(defaultRow?.locationId ?? '');
    setAffectedUnits(String(Math.min(defaultMax, Math.max(1, defaultRow?.pending || 1))));
    setDescription('');
    setEvidence((prev) => {
      for (const entry of prev) {
        URL.revokeObjectURL(entry.previewUrl);
      }
      return [];
    });
  }, [breakdownRows, item, open]);

  useEffect(() => {
    return () => {
      for (const entry of evidence) {
        URL.revokeObjectURL(entry.previewUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedRow = useMemo(
    () =>
      breakdownRows.find((row) => row.locationId === locationId) ??
      breakdownRows[0] ??
      null,
    [breakdownRows, locationId]
  );

  const pendingForProduct = useMemo(() => {
    if (!item) return 0;
    return Math.max(0, item.authorizedQuantity - (item.preparedQuantity ?? 0));
  }, [item]);

  const maxUnits = useMemo(() => {
    if (!selectedRow) {
      return Math.max(1, pendingForProduct || item?.authorizedQuantity || 1);
    }
    return selectedRow.pending > 0
      ? selectedRow.pending
      : Math.max(1, selectedRow.assigned);
  }, [item?.authorizedQuantity, pendingForProduct, selectedRow]);

  const helperText =
    selectedRow && selectedRow.pending > 0
      ? `Máximo: ${maxUnits} ${
          maxUnits === 1 ? 'unidad pendiente' : 'unidades pendientes'
        } en esta ubicación`
      : `Máximo: ${maxUnits} ${
          maxUnits === 1 ? 'unidad asignada' : 'unidades asignadas'
        } en esta ubicación`;

  const parsedUnits = Math.trunc(Number(affectedUnits));
  const isValid =
    Boolean(item) &&
    Boolean(incidentType.trim()) &&
    Boolean(selectedRow) &&
    Number.isFinite(parsedUnits) &&
    parsedUnits >= 1 &&
    parsedUnits <= maxUnits &&
    description.trim().length > 0;

  const handleFilesSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;

    const added: AttachedEvidence[] = files.map((file) => ({
      id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      previewUrl: URL.createObjectURL(file),
    }));
    setEvidence((prev) => [...prev, ...added]);
  };

  const removeEvidence = (id: string) => {
    setEvidence((prev) => {
      const target = prev.find((entry) => entry.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((entry) => entry.id !== id);
    });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isValid || !selectedRow || submitting) return;
    const ok = await onSubmit({
      incidentType,
      locationId: selectedRow.locationId,
      locationCode: selectedRow.code,
      affectedUnits: parsedUnits,
      description: description.trim(),
      evidenceNames: evidence.map((entry) => entry.name),
    });
    if (ok) {
      onOpenChange(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        showClose={false}
        aria-describedby={undefined}
        className="flex w-full flex-col gap-0 p-0 sm:max-w-[520px]"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-gray-100 px-6 py-4 dark:border-slate-800">
          <div>
            <SheetTitle className="text-base font-semibold text-gray-900 dark:text-slate-100">
              Reportar incidencia
            </SheetTitle>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
              Orden {order.code} · {warehouseDisplay}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Cerrar"
            className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        {item && (
          <form
            id="picking-incident-form"
            onSubmit={(event) => void handleSubmit(event)}
            className="flex-1 space-y-5 overflow-y-auto px-6 py-5"
          >
            {/* Product Summary Card */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50/60 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/50">
              <div className="flex min-w-0 items-center gap-3">
                <ProductThumbnail
                  src={item.imageUrl}
                  alt={item.productName}
                  size="sm"
                  className="rounded-lg border border-gray-200 bg-white dark:border-slate-700"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold uppercase tracking-wide text-gray-900 dark:text-slate-100">
                    {item.productName}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-gray-500 dark:text-slate-400">
                    {item.variantSku || 'Sin SKU'}
                  </p>
                </div>
              </div>
              <p className="shrink-0 text-right text-xs text-gray-500 dark:text-slate-400">
                Unidades por recoger:{' '}
                <span className="font-semibold text-gray-900 dark:text-slate-100">
                  {pendingForProduct} uds.
                </span>
              </p>
            </div>

            {/* Incident Type */}
            <div className="space-y-1.5">
              <Label htmlFor="incident-type" className="text-xs font-medium text-gray-700 dark:text-slate-300">
                Tipo de incidencia <span className="text-rose-500">*</span>
              </Label>
              <Select value={incidentType} onValueChange={setIncidentType}>
                <SelectTrigger id="incident-type" className="h-10 rounded-lg text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INCIDENT_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Affected Location + Affected Units */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="incident-location" className="text-xs font-medium text-gray-700 dark:text-slate-300">
                  Ubicación afectada <span className="text-rose-500">*</span>
                </Label>
                <Select
                  value={selectedRow?.locationId ?? ''}
                  onValueChange={(nextId) => {
                    setLocationId(nextId);
                    const nextRow = breakdownRows.find((r) => r.locationId === nextId);
                    if (nextRow) {
                      const nextMax =
                        nextRow.pending > 0
                          ? nextRow.pending
                          : Math.max(1, nextRow.assigned);
                      setAffectedUnits((current) => {
                        const parsed = Math.trunc(Number(current));
                        if (!Number.isFinite(parsed) || parsed < 1) return '1';
                        return String(Math.min(parsed, nextMax));
                      });
                    }
                  }}
                >
                  <SelectTrigger
                    id="incident-location"
                    className="h-10 rounded-lg font-mono text-xs"
                  >
                    <SelectValue placeholder="Selecciona ubicación" />
                  </SelectTrigger>
                  <SelectContent>
                    {breakdownRows.map((row) => (
                      <SelectItem key={row.locationId} value={row.locationId}>
                        <span className="font-mono">{row.code}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="incident-units" className="text-xs font-medium text-gray-700 dark:text-slate-300">
                  Unidades afectadas <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="incident-units"
                  type="number"
                  min={1}
                  max={maxUnits}
                  value={affectedUnits}
                  onChange={(event) => setAffectedUnits(event.target.value)}
                  className="h-10 rounded-lg text-sm"
                />
                <p className="text-[11px] leading-snug text-gray-400 dark:text-slate-500">
                  {helperText}
                </p>
              </div>
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <Label htmlFor="incident-description" className="text-xs font-medium text-gray-700 dark:text-slate-300">
                Descripción de la incidencia <span className="text-rose-500">*</span>
              </Label>
              <Textarea
                id="incident-description"
                rows={4}
                placeholder="No se encontraron las dos unidades pendientes en la ubicación asignada"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className="resize-none rounded-lg text-sm"
              />
            </div>

            {/* Photographic Evidence */}
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-gray-700 dark:text-slate-300">
                Evidencia fotográfica (opcional)
              </Label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleFilesSelected}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-gray-300 bg-gray-50/50 px-4 py-6 text-xs font-medium text-gray-500 transition-colors hover:border-blue-400 hover:bg-blue-50/40 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800/30 dark:text-slate-400 dark:hover:border-blue-500 dark:hover:text-blue-400"
              >
                <ImagePlus className="h-5 w-5 text-gray-400 dark:text-slate-500" />
                <span>Adjuntar fotografías</span>
              </button>

              {evidence.length > 0 && (
                <div className="grid grid-cols-3 gap-2 pt-2">
                  {evidence.map((entry) => (
                    <div
                      key={entry.id}
                      className="group relative overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={entry.previewUrl}
                        alt={entry.name}
                        className="h-20 w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removeEvidence(entry.id)}
                        aria-label={`Quitar ${entry.name}`}
                        className="absolute right-1 top-1 rounded-full bg-gray-900/70 p-0.5 text-white hover:bg-gray-900"
                      >
                        <X className="h-3 w-3" />
                      </button>
                      <p className="truncate px-1.5 py-1 text-[10px] text-gray-500 dark:text-slate-400">
                        {entry.name}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Info Notice */}
            <div className="flex items-start gap-2.5 rounded-xl border border-gray-200 bg-gray-50/70 px-4 py-3 text-xs text-gray-500 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-gray-400 dark:text-slate-500" />
              <p>
                El registro de esta incidencia no modifica automáticamente el inventario ni
                las unidades reservadas
              </p>
            </div>
          </form>
        )}

        {/* Fixed Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-gray-100 bg-white px-6 py-3.5 dark:border-slate-800 dark:bg-slate-900">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
            className="h-9 rounded-lg px-4 text-xs font-medium"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form="picking-incident-form"
            disabled={!isValid || submitting}
            className="h-9 gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Registrar incidencia
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
