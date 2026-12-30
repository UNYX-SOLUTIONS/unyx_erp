'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import {
  Boxes,
  Check,
  Loader2,
  Package,
  Pencil,
  Plus,
  Trash2,
  X,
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
import { cn, getApiErrorMessage } from '@/lib/utils';
import { useBoxTypesStore } from '../stores/box-types-store';
import type {
  BoxType,
  BoxTypeInput,
  BoxTypeKind,
} from '../types/warehouse-location.types';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const KIND_OPTIONS: Array<{ value: BoxTypeKind; label: string; hint: string }> = [
  { value: 'BOX', label: 'Caja', hint: 'Embalaje de cartón' },
  { value: 'STACK', label: 'Grupo apilado', hint: 'Unidades apiladas sin caja' },
  { value: 'UNIT', label: 'Unidad sin embalaje', hint: 'Producto individual' },
];

const KIND_LABELS: Record<BoxTypeKind, string> = {
  BOX: 'Caja',
  STACK: 'Grupo apilado',
  UNIT: 'Unidad',
};

const KIND_BADGE: Record<BoxTypeKind, string> = {
  BOX: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
  STACK: 'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-300',
  UNIT: 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

const PRESET_COLORS = [
  '#d6a36a',
  '#c78d4f',
  '#a97f52',
  '#8da2c0',
  '#7c9a92',
  '#b58ac2',
  '#d97a7a',
  '#6b8fc9',
];

const fieldClass =
  'h-10 w-full rounded-md border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none transition-colors focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';

const labelClass =
  'mb-1.5 block text-sm font-medium text-gray-700 dark:text-slate-200';

interface FormState {
  name: string;
  code: string;
  kind: BoxTypeKind;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  unitsCapacity: string;
  maxWeightKg: string;
  color: string;
  description: string;
  isActive: boolean;
}

const EMPTY_FORM: FormState = {
  name: '',
  code: '',
  kind: 'BOX',
  lengthCm: '100',
  widthCm: '60',
  heightCm: '100',
  unitsCapacity: '4',
  maxWeightKg: '',
  color: '#d6a36a',
  description: '',
  isActive: true,
};

function formFromBoxType(boxType: BoxType): FormState {
  return {
    name: boxType.name,
    code: boxType.code,
    kind: boxType.kind,
    lengthCm: String(boxType.lengthCm),
    widthCm: String(boxType.widthCm),
    heightCm: String(boxType.heightCm),
    unitsCapacity: String(boxType.unitsCapacity),
    maxWeightKg: boxType.maxWeightKg !== null ? String(boxType.maxWeightKg) : '',
    color: boxType.color ?? '#d6a36a',
    description: boxType.description,
    isActive: boxType.isActive,
  };
}

export function BoxTypePreview({
  kind,
  color,
  size = 'md',
  className,
}: {
  kind: BoxTypeKind;
  color?: string | null;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const gradientId = useId().replace(/:/g, '');
  const baseColor =
    color ?? (kind === 'STACK' ? '#a97f52' : kind === 'UNIT' ? '#8da2c0' : '#d6a36a');
  const dimensions = size === 'sm' ? 'h-14 w-16' : 'h-28 w-32';
  return (
    <svg
      viewBox="0 0 110 92"
      className={cn(dimensions, 'shrink-0 overflow-visible', className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.08" />
        </linearGradient>
      </defs>
      <ellipse cx="55" cy="82" rx="38" ry="7" fill="#0f172a" opacity="0.09" />
      <polygon points="55,10 96,31 55,52 14,31" fill={baseColor} />
      <polygon points="55,10 96,31 55,52 14,31" fill={`url(#${gradientId})`} />
      <polygon points="14,31 55,52 55,80 14,58" fill="#000000" opacity="0.16" />
      <polygon points="55,52 96,31 96,58 55,80" fill="#000000" opacity="0.3" />
      <polyline
        points="14,31 55,52 96,31"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.35"
        strokeWidth="1.4"
      />
      <polyline
        points="55,52 55,80"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.28"
        strokeWidth="1.2"
      />
      <polygon points="55,10 66,15.6 55,21.3 44,15.6" fill="#f5e9d7" opacity="0.85" />
      <polyline
        points="44,15.6 55,21.3 66,15.6 66,27 55,32.7 44,27 44,15.6"
        fill="none"
        stroke="#f5e9d7"
        strokeOpacity="0.85"
        strokeWidth="1.4"
      />
      {kind === 'STACK' && (
        <>
          <polyline
            points="14,42 55,63 96,42"
            fill="none"
            stroke="#ffffff"
            strokeOpacity="0.35"
            strokeWidth="1.3"
          />
          <polyline
            points="14,50 55,71 96,50"
            fill="none"
            stroke="#ffffff"
            strokeOpacity="0.25"
            strokeWidth="1.2"
          />
        </>
      )}
      {kind === 'UNIT' && (
        <polyline
          points="30,22 30,46 55,60 80,46 80,22"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.3"
          strokeWidth="1.2"
          strokeDasharray="3 3"
        />
      )}
    </svg>
  );
}

export function BoxTypesSheet({ open, onOpenChange }: Props) {
  const items = useBoxTypesStore((state) => state.items);
  const isLoading = useBoxTypesStore((state) => state.isLoading);
  const loaded = useBoxTypesStore((state) => state.loaded);
  const fetchBoxTypes = useBoxTypesStore((state) => state.fetchBoxTypes);
  const createBoxType = useBoxTypesStore((state) => state.createBoxType);
  const updateBoxType = useBoxTypesStore((state) => state.updateBoxType);
  const deleteBoxType = useBoxTypesStore((state) => state.deleteBoxType);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BoxType | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setFormOpen(false);
      setEditing(null);
      setConfirmingDeleteId(null);
      return;
    }
    void fetchBoxTypes().catch((error) => {
      toast.error(
        getApiErrorMessage(error, 'No se pudieron cargar los tipos de cajas.')
      );
    });
  }, [fetchBoxTypes, open]);

  const activeCount = useMemo(
    () => items.filter((item) => item.isActive).length,
    [items]
  );
  const maxUnitsCapacity = useMemo(
    () => items.reduce((max, item) => Math.max(max, item.unitsCapacity), 0),
    [items]
  );

  const previewVolume = useMemo(() => {
    const l = Number(form.lengthCm) || 0;
    const w = Number(form.widthCm) || 0;
    const h = Number(form.heightCm) || 0;
    return Number(((l * w * h) / 1_000_000).toFixed(4));
  }, [form.heightCm, form.lengthCm, form.widthCm]);

  const formValid =
    form.name.trim().length > 0 &&
    Number(form.lengthCm) > 0 &&
    Number(form.widthCm) > 0 &&
    Number(form.heightCm) > 0 &&
    Number(form.unitsCapacity) >= 1;

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditing(null);
    setFormOpen(false);
  };

  const startCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const startEdit = (boxType: BoxType) => {
    setEditing(boxType);
    setForm(formFromBoxType(boxType));
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (!formValid || saving) return;
    setSaving(true);
    try {
      const payload: BoxTypeInput = {
        name: form.name.trim(),
        kind: form.kind,
        lengthCm: Math.max(1, Math.round(Number(form.lengthCm))),
        widthCm: Math.max(1, Math.round(Number(form.widthCm))),
        heightCm: Math.max(1, Math.round(Number(form.heightCm))),
        unitsCapacity: Math.max(1, Math.round(Number(form.unitsCapacity))),
        maxWeightKg: form.maxWeightKg.trim()
          ? Math.max(0, Number(form.maxWeightKg))
          : null,
        color: form.color,
        description: form.description.trim(),
        isActive: form.isActive,
        ...(form.code.trim() ? { code: form.code.trim().toUpperCase() } : {}),
      };
      if (editing) {
        await updateBoxType(editing.id, payload);
        toast.success('Tipo de caja actualizado correctamente.');
      } else {
        await createBoxType(payload);
        toast.success('Tipo de caja creado correctamente.');
      }
      resetForm();
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, 'No se pudo guardar el tipo de caja.')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (boxType: BoxType) => {
    if (deletingId) return;
    setDeletingId(boxType.id);
    try {
      await deleteBoxType(boxType.id);
      toast.success(`Tipo de caja ${boxType.name} eliminado.`);
      setConfirmingDeleteId(null);
      if (editing?.id === boxType.id) resetForm();
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, 'No se pudo eliminar el tipo de caja.')
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl"
      >
        <SheetHeader className="border-b border-gray-100 px-6 py-5 dark:border-slate-800">
          <div className="flex items-center gap-3 pr-8">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
              <Boxes className="h-5 w-5" />
            </span>
            <div>
              <SheetTitle className="text-xl">Tipos de cajas</SheetTitle>
              <SheetDescription className="text-sm">
                Configura las cajas, grupos apilados y unidades que se usan para
                almacenar mercadería en las ubicaciones.
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-gray-200 bg-white px-3.5 py-3 dark:border-slate-700 dark:bg-slate-900">
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Tipos registrados
              </p>
              <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-slate-100">
                {items.length}
              </p>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white px-3.5 py-3 dark:border-slate-700 dark:bg-slate-900">
              <p className="text-xs text-gray-500 dark:text-slate-400">Activos</p>
              <p className="mt-1 text-xl font-semibold text-emerald-600 dark:text-emerald-400">
                {activeCount}
              </p>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white px-3.5 py-3 dark:border-slate-700 dark:bg-slate-900">
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Máx. unidades
              </p>
              <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-slate-100">
                {maxUnitsCapacity}
              </p>
            </div>
          </div>

          {formOpen && (
            <section className="space-y-4 rounded-xl border border-blue-200 bg-blue-50/40 p-4 dark:border-blue-500/30 dark:bg-blue-500/5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                    {editing ? `Editar ${editing.name}` : 'Nuevo tipo de caja'}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                    Define las dimensiones reales y cuántas unidades caben en cada
                    empaque.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={resetForm}
                  className="h-8 w-8 p-0 text-gray-500"
                  aria-label="Cerrar formulario"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <div className="flex items-center gap-4 rounded-lg border border-gray-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                <BoxTypePreview kind={form.kind} color={form.color} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-gray-900 dark:text-slate-100">
                      {form.name.trim() || 'Vista previa'}
                    </p>
                    <span
                      className={cn(
                        'rounded-full border px-2 py-0.5 text-[11px] font-medium',
                        KIND_BADGE[form.kind]
                      )}
                    >
                      {KIND_LABELS[form.kind]}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                    {form.lengthCm || 0} × {form.widthCm || 0} ×{' '}
                    {form.heightCm || 0} cm · {previewVolume} m³
                  </p>
                  <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                    Capacidad: {form.unitsCapacity || 0}{' '}
                    {Number(form.unitsCapacity) === 1 ? 'unidad' : 'unidades'}
                    {form.maxWeightKg.trim()
                      ? ` · Peso máx. ${form.maxWeightKg} kg`
                      : ''}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="box-type-name" className={labelClass}>
                    Nombre <span className="text-red-500">*</span>
                  </label>
                  <Input
                    id="box-type-name"
                    value={form.name}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        name: event.target.value,
                      }))
                    }
                    placeholder="Ej. Caja estándar de sillas"
                    className="h-10 text-sm"
                    maxLength={80}
                  />
                </div>
                <div>
                  <label htmlFor="box-type-code" className={labelClass}>
                    Código
                  </label>
                  <Input
                    id="box-type-code"
                    value={form.code}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        code: event.target.value.toUpperCase(),
                      }))
                    }
                    disabled={Boolean(editing)}
                    placeholder="Automático"
                    className="h-10 font-mono text-sm"
                    maxLength={20}
                  />
                </div>
                <div>
                  <label htmlFor="box-type-kind" className={labelClass}>
                    Tipo de empaque
                  </label>
                  <select
                    id="box-type-kind"
                    value={form.kind}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        kind: event.target.value as BoxTypeKind,
                      }))
                    }
                    className={fieldClass}
                  >
                    {KIND_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="box-type-length" className={labelClass}>
                    Largo (cm) <span className="text-red-500">*</span>
                  </label>
                  <Input
                    id="box-type-length"
                    type="number"
                    min={1}
                    max={500}
                    value={form.lengthCm}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        lengthCm: event.target.value,
                      }))
                    }
                    className="h-10 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="box-type-width" className={labelClass}>
                    Ancho (cm) <span className="text-red-500">*</span>
                  </label>
                  <Input
                    id="box-type-width"
                    type="number"
                    min={1}
                    max={500}
                    value={form.widthCm}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        widthCm: event.target.value,
                      }))
                    }
                    className="h-10 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="box-type-height" className={labelClass}>
                    Alto (cm) <span className="text-red-500">*</span>
                  </label>
                  <Input
                    id="box-type-height"
                    type="number"
                    min={1}
                    max={500}
                    value={form.heightCm}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        heightCm: event.target.value,
                      }))
                    }
                    className="h-10 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="box-type-capacity" className={labelClass}>
                    Unidades por empaque
                  </label>
                  <Input
                    id="box-type-capacity"
                    type="number"
                    min={1}
                    max={1000}
                    value={form.unitsCapacity}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        unitsCapacity: event.target.value,
                      }))
                    }
                    className="h-10 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="box-type-weight" className={labelClass}>
                    Peso máximo (kg)
                  </label>
                  <Input
                    id="box-type-weight"
                    type="number"
                    min={0}
                    step={5}
                    value={form.maxWeightKg}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        maxWeightKg: event.target.value,
                      }))
                    }
                    placeholder="Opcional"
                    className="h-10 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="box-type-description" className={labelClass}>
                    Descripción
                  </label>
                  <Textarea
                    id="box-type-description"
                    value={form.description}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                    rows={2}
                    placeholder="Uso recomendado o restricciones del empaque..."
                    className="text-sm"
                    maxLength={300}
                  />
                </div>
                <div className="sm:col-span-2">
                  <p className={labelClass}>Color de referencia</p>
                  <div className="flex flex-wrap items-center gap-2">
                    {PRESET_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() =>
                          setForm((current) => ({ ...current, color }))
                        }
                        className={cn(
                          'h-8 w-8 rounded-full border-2 transition-transform hover:scale-105',
                          form.color.toLowerCase() === color.toLowerCase()
                            ? 'border-blue-500 ring-2 ring-blue-200 dark:ring-blue-500/40'
                            : 'border-white shadow-sm dark:border-slate-700'
                        )}
                        style={{ backgroundColor: color }}
                        aria-label={`Color ${color}`}
                      />
                    ))}
                    <label className="ml-1 inline-flex cursor-pointer items-center gap-2 text-xs text-gray-500 dark:text-slate-400">
                      <input
                        type="color"
                        value={form.color}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            color: event.target.value,
                          }))
                        }
                        className="h-8 w-10 cursor-pointer rounded border border-gray-200 bg-transparent p-0.5 dark:border-slate-700"
                      />
                      Personalizado
                    </label>
                  </div>
                </div>
                <label className="sm:col-span-2 inline-flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        isActive: event.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-gray-300 text-blue-600"
                  />
                  Disponible para empaquetar mercadería
                </label>
              </div>

              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={resetForm}
                  className="h-9 text-sm"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={!formValid || saving}
                  className="h-9 bg-blue-600 px-4 text-sm text-gray-50 hover:bg-blue-700 dark:text-slate-100"
                >
                  {saving ? (
                    <>
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                      Guardando...
                    </>
                  ) : editing ? (
                    'Guardar cambios'
                  ) : (
                    'Crear tipo de caja'
                  )}
                </Button>
              </div>
            </section>
          )}

          {!formOpen && (
            <Button
              type="button"
              onClick={startCreate}
              className="h-10 w-full gap-2 border border-dashed border-gray-300 bg-white text-sm text-gray-700 hover:border-blue-400 hover:bg-blue-50/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-blue-500/50 dark:hover:bg-blue-500/10"
              variant="ghost"
            >
              <Plus className="h-4 w-4" />
              Nuevo tipo de caja
            </Button>
          )}

          {isLoading && !loaded ? (
            <div className="flex items-center justify-center py-10 text-sm text-gray-500 dark:text-slate-400">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Cargando tipos de cajas...
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 px-6 py-12 text-center dark:border-slate-700">
              <Package className="h-8 w-8 text-gray-400" />
              <p className="mt-3 text-sm font-medium text-gray-700 dark:text-slate-200">
                Aún no hay tipos de cajas
              </p>
              <p className="mt-1 max-w-sm text-xs text-gray-500 dark:text-slate-400">
                Crea tu primer empaque para empezar a registrar cajas y grupos
                apilados en las ubicaciones.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((boxType) => {
                const isDeleting = deletingId === boxType.id;
                const confirming = confirmingDeleteId === boxType.id;
                return (
                  <article
                    key={boxType.id}
                    className={cn(
                      'rounded-xl border bg-white p-4 transition-colors dark:bg-slate-900',
                      boxType.isActive
                        ? 'border-gray-200 dark:border-slate-700'
                        : 'border-gray-200 bg-gray-50/70 opacity-80 dark:border-slate-800 dark:bg-slate-900/50'
                    )}
                  >
                    <div className="flex items-start gap-4">
                      <div className="flex h-16 w-20 shrink-0 items-center justify-center rounded-lg border border-gray-100 bg-gray-50/70 dark:border-slate-800 dark:bg-slate-800/40">
                        <BoxTypePreview
                          kind={boxType.kind}
                          color={boxType.color}
                          size="sm"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-gray-900 dark:text-slate-100">
                            {boxType.name}
                          </p>
                          <span
                            className={cn(
                              'rounded-full border px-2 py-0.5 text-[11px] font-medium',
                              KIND_BADGE[boxType.kind]
                            )}
                          >
                            {KIND_LABELS[boxType.kind]}
                          </span>
                          {!boxType.isActive && (
                            <span className="rounded-full border border-gray-200 bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                              Inactivo
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-slate-400">
                          <span className="font-mono font-medium text-gray-600 dark:text-slate-300">
                            {boxType.code}
                          </span>
                          <span>
                            {boxType.lengthCm} × {boxType.widthCm} ×{' '}
                            {boxType.heightCm} cm
                          </span>
                          <span>{boxType.volumeM3} m³</span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{
                                backgroundColor: boxType.color ?? '#d6a36a',
                              }}
                            />
                            {boxType.unitsCapacity}{' '}
                            {boxType.unitsCapacity === 1
                              ? 'unidad'
                              : 'unidades'}{' '}
                            por empaque
                          </span>
                          {boxType.maxWeightKg !== null && (
                            <span>Peso máx. {boxType.maxWeightKg} kg</span>
                          )}
                          {boxType.packagesCount > 0 && (
                            <span className="inline-flex items-center gap-1 text-gray-400 dark:text-slate-500">
                              <Package className="h-3 w-3" />
                              En uso: {boxType.packagesCount}
                            </span>
                          )}
                        </div>
                        {boxType.description.trim() && (
                          <p className="mt-2 line-clamp-2 text-xs text-gray-500 dark:text-slate-400">
                            {boxType.description}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {confirming ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleDelete(boxType)}
                              disabled={isDeleting}
                              className="flex h-8 w-8 items-center justify-center rounded-md border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
                              aria-label="Confirmar eliminación"
                            >
                              {isDeleting ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Check className="h-4 w-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmingDeleteId(null)}
                              disabled={isDeleting}
                              className="flex h-8 w-8 items-center justify-center rounded-md border border-gray-200 text-gray-500 hover:bg-gray-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                              aria-label="Cancelar eliminación"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => startEdit(boxType)}
                              className="flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400"
                              aria-label={`Editar ${boxType.name}`}
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmingDeleteId(boxType.id)}
                              disabled={boxType.packagesCount > 0 || isDeleting}
                              title={
                                boxType.packagesCount > 0
                                  ? 'No se puede eliminar: está en uso en ubicaciones.'
                                  : 'Eliminar tipo de caja'
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-400 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                              aria-label={`Eliminar ${boxType.name}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
