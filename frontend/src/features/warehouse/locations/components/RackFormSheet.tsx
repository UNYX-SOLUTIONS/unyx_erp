'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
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
import { cn } from '@/lib/utils';
import { useLocationStore } from '../stores/location-store';
import { useRackLayoutStore } from '../stores/rack-layout-store';
import {
  buildRackLocationCode,
  formatRackLabel,
  getRackTotalCapacity,
  getZonePrefix,
  normalizeRackCode,
  pad2,
  rackMetaKey,
  sortRackLevels,
  type RackLevelMeta,
  type RackMeta,
} from '../utils/rack-meta';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  warehouseCode: string;
  warehouseCity: string;
  zone: string;
  existingRackCodes: string[];
  initialRack?: RackMeta | null;
  onDraftCreated?: (meta: RackMeta) => void;
  onSaved?: (meta: RackMeta) => void;
}

const fieldClass =
  'h-10 w-full rounded-md border border-gray-200 bg-white px-3 text-sm text-gray-700 outline-none transition-colors focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';

const labelClass =
  'mb-1.5 block text-sm font-medium text-gray-700 dark:text-slate-200';

function nextRackCode(existingCodes: string[]): string {
  let max = 0;
  for (const code of existingCodes) {
    const numeric = Number(normalizeRackCode(code).replace(/\D/g, ''));
    if (Number.isFinite(numeric) && numeric > max) {
      max = numeric;
    }
  }
  return String(max + 1).padStart(2, '0');
}

function defaultCreateLevels(): RackLevelMeta[] {
  return [
    { level: '01', height: 1.2, maxWeight: 500, occupancyLimit: 100, slots: 1 },
    { level: '02', height: 1, maxWeight: 500, occupancyLimit: 100, slots: 1 },
    { level: '03', height: 0.8, maxWeight: 400, occupancyLimit: 100, slots: 1 },
    { level: '04', height: 0.6, maxWeight: 300, occupancyLimit: 100, slots: 1 },
  ];
}

export function RackFormSheet({
  open,
  onOpenChange,
  mode,
  warehouseCode,
  warehouseCity,
  zone,
  existingRackCodes,
  initialRack,
  onDraftCreated,
  onSaved,
}: Props) {
  const locations = useLocationStore((state) => state.locations);
  const upsertRack = useRackLayoutStore((state) => state.upsertRack);
  const initializedRef = useRef<string | null>(null);

  const [rackCode, setRackCode] = useState('01');
  const [name, setName] = useState('');
  const [observations, setObservations] = useState('');
  const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [width, setWidth] = useState(4);
  const [depth, setDepth] = useState(1.5);
  const [levels, setLevels] = useState<RackLevelMeta[]>(
    defaultCreateLevels()
  );

  useEffect(() => {
    if (!open) {
      initializedRef.current = null;
      return;
    }
    const key = `${mode}-${initialRack?.key ?? 'new'}`;
    if (initializedRef.current === key) {
      return;
    }
    initializedRef.current = key;
    if (mode === 'edit' && initialRack) {
      setRackCode(normalizeRackCode(initialRack.rack));
      setName(initialRack.name);
      setObservations(initialRack.observations);
      setStatus(initialRack.status);
      setWidth(initialRack.width);
      setDepth(initialRack.depth);
      setLevels(
        initialRack.levels.length > 0
          ? sortRackLevels(initialRack.levels, true).map((level) => ({
              ...level,
            }))
          : defaultCreateLevels()
      );
      return;
    }
    setRackCode(nextRackCode(existingRackCodes));
    setName('');
    setObservations('');
    setStatus('ACTIVE');
    setWidth(4);
    setDepth(1.5);
    setLevels(defaultCreateLevels());
  }, [existingRackCodes, initialRack, mode, open]);

  const prefix = useMemo(
    () => getZonePrefix(zone, locations, warehouseCode),
    [locations, warehouseCode, zone]
  );
  const normalizedRack = normalizeRackCode(rackCode);
  const duplicate =
    Boolean(normalizedRack) &&
    existingRackCodes.some(
      (code) => normalizeRackCode(code) === normalizedRack
    );
  const widthValid = width > 0 && width <= 12;
  const depthValid = depth > 0 && depth <= 6;
  const totalLevelsHeight = levels.reduce(
    (sum, level) => sum + Math.max(0, level.height),
    0
  );
  const totalSlots = levels.reduce(
    (sum, level) => sum + Math.max(1, level.slots),
    0
  );
  const totalCapacity = width * depth * totalLevelsHeight;
  const canSubmit =
    Boolean(normalizedRack) &&
    !duplicate &&
    widthValid &&
    depthValid &&
    levels.length > 0 &&
    levels.every(
      (level) =>
        level.height > 0 &&
        level.maxWeight >= 0 &&
        level.occupancyLimit > 0 &&
        level.occupancyLimit <= 100 &&
        level.slots >= 1
    );

  const updateLevel = (
    levelCode: string,
    patch: Partial<RackLevelMeta>
  ) => {
    setLevels((current) =>
      current.map((level) =>
        level.level === levelCode ? { ...level, ...patch } : level
      )
    );
  };

  const addLevel = () => {
    const maxLevel = levels.reduce((max, level) => {
      const numeric = Number(level.level);
      return Number.isFinite(numeric) && numeric > max ? numeric : max;
    }, 0);
    setLevels((current) => [
      ...current,
      {
        level: String(maxLevel + 1).padStart(2, '0'),
        height: 1,
        maxWeight: 500,
        occupancyLimit: 100,
        slots: 1,
      },
    ]);
  };

  const removeLevel = (levelCode: string) => {
    setLevels((current) =>
      current.filter((level) => level.level !== levelCode)
    );
  };

  const handleSubmit = () => {
    if (!canSubmit) {
      if (duplicate) {
        toast.error('Ya existe un rack con ese código en la zona.');
      }
      return;
    }
    const metaLevels = sortRackLevels(levels, true);
    if (mode === 'edit' && initialRack) {
      const meta: RackMeta = {
        ...initialRack,
        key: rackMetaKey(warehouseCode, zone, normalizedRack),
        warehouseCode,
        zone,
        rack: normalizedRack,
        name: name.trim(),
        observations: observations.trim(),
        status,
        width,
        depth,
        levels: metaLevels,
      };
      upsertRack(meta);
      onSaved?.(meta);
      toast.success('Rack actualizado correctamente.', {
        description: `Rack ${formatRackLabel(normalizedRack)} · ${meta.width} × ${meta.depth} m.`,
      });
      onOpenChange(false);
      return;
    }
    const meta: RackMeta = {
      key: rackMetaKey(warehouseCode, zone, normalizedRack),
      warehouseCode,
      zone,
      rack: normalizedRack,
      name: name.trim(),
      observations: observations.trim(),
      status,
      width,
      depth,
      levels: metaLevels,
      layout: { x: 50, y: 50, rotation: 0 },
    };
    onDraftCreated?.(meta);
    toast.success('Rack agregado al borrador de distribución.', {
      description: `Rack ${formatRackLabel(normalizedRack)} · ${totalSlots} ubicaciones. Guarda la distribución para registrarlo.`,
    });
    onOpenChange(false);
  };

  const visibleLevels = [...levels].reverse();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl"
      >
        <SheetHeader className="border-b border-gray-100 px-6 py-5 dark:border-slate-800">
          <SheetTitle className="text-xl">
            {mode === 'edit' ? 'Editar rack' : 'Agregar rack'}
          </SheetTitle>
          <SheetDescription className="text-sm">
            Bodega {warehouseCity} — {warehouseCode} / {zone}
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
          <section className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              1. Información general
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-md border border-gray-200 bg-gray-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/50">
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Bodega
                </p>
                <p className="mt-0.5 text-sm font-medium text-gray-800 dark:text-slate-200">
                  {warehouseCity} — {warehouseCode}
                </p>
              </div>
              <div className="rounded-md border border-gray-200 bg-gray-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/50">
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Zona
                </p>
                <p className="mt-0.5 text-sm font-medium text-gray-800 dark:text-slate-200">
                  {zone}
                </p>
              </div>
              <div>
                <label htmlFor="rack-code" className={labelClass}>
                  Código del rack
                  <span className="ml-0.5 text-red-500">*</span>
                </label>
                <Input
                  id="rack-code"
                  value={rackCode}
                  onChange={(event) =>
                    setRackCode(event.target.value.toUpperCase())
                  }
                  disabled={mode === 'edit'}
                  className="h-10 text-sm"
                  maxLength={10}
                />
                <p
                  className={cn(
                    'mt-1 text-xs',
                    duplicate
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-gray-500 dark:text-slate-400'
                  )}
                >
                  {duplicate
                    ? 'Ya existe un rack con ese código.'
                    : `Se mostrará como ${formatRackLabel(
                        normalizedRack || '01'
                      )}.`}
                </p>
              </div>
              <div>
                <label htmlFor="rack-status" className={labelClass}>
                  Estado
                </label>
                <select
                  id="rack-status"
                  value={status}
                  onChange={(event) =>
                    setStatus(event.target.value as 'ACTIVE' | 'INACTIVE')
                  }
                  className={fieldClass}
                >
                  <option value="ACTIVE">Operativo</option>
                  <option value="INACTIVE">Inactivo</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="rack-name" className={labelClass}>
                  Nombre descriptivo (opcional)
                </label>
                <Input
                  id="rack-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Ej. Rack de sillas apilables"
                  className="h-10 text-sm"
                  maxLength={120}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="rack-observations" className={labelClass}>
                  Observaciones (opcional)
                </label>
                <textarea
                  id="rack-observations"
                  value={observations}
                  onChange={(event) => setObservations(event.target.value)}
                  rows={2}
                  placeholder="Notas adicionales sobre el rack o restricciones de carga..."
                  className="w-full resize-none rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none transition-colors focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  maxLength={500}
                />
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              2. Dimensiones generales
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="rack-width" className={labelClass}>
                  Ancho del rack (m)
                  <span className="ml-0.5 text-red-500">*</span>
                </label>
                <Input
                  id="rack-width"
                  type="number"
                  min={0.5}
                  max={12}
                  step={0.1}
                  value={width}
                  onChange={(event) =>
                    setWidth(Number(event.target.value) || 0)
                  }
                  className="h-10 text-sm"
                />
              </div>
              <div>
                <label htmlFor="rack-depth" className={labelClass}>
                  Profundidad del rack (m)
                  <span className="ml-0.5 text-red-500">*</span>
                </label>
                <Input
                  id="rack-depth"
                  type="number"
                  min={0.5}
                  max={6}
                  step={0.1}
                  value={depth}
                  onChange={(event) =>
                    setDepth(Number(event.target.value) || 0)
                  }
                  className="h-10 text-sm"
                />
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                3. Editor frontal del rack
              </p>
              {mode === 'create' && (
                <button
                  type="button"
                  onClick={addLevel}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-gray-200 bg-white px-3 text-sm font-medium text-blue-600 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-400 dark:hover:bg-slate-800"
                >
                  <Plus className="h-4 w-4" />
                  Agregar nivel
                </button>
              )}
            </div>

            <div className="space-y-2 rounded-xl border border-gray-200 bg-slate-50/50 p-3 dark:border-slate-700 dark:bg-slate-800/30">
              {visibleLevels.map((level) => {
                const slotCount = Math.max(1, level.slots);
                return (
                  <div
                    key={level.level}
                    className="rounded-lg border border-gray-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="w-16 shrink-0 text-sm font-semibold text-blue-700 dark:text-blue-300">
                        Nivel {pad2(level.level)}
                      </span>
                      <label className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-slate-400">
                        Alt
                        <input
                          type="number"
                          min={0.1}
                          max={5}
                          step={0.05}
                          value={level.height}
                          onChange={(event) =>
                            updateLevel(level.level, {
                              height: Number(event.target.value) || 0,
                            })
                          }
                          className="h-9 w-20 rounded-md border border-gray-200 bg-white px-2 text-center text-sm text-gray-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        />
                        m
                      </label>
                      <label className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-slate-400">
                        Máx
                        <input
                          type="number"
                          min={0}
                          step={10}
                          value={level.maxWeight}
                          onChange={(event) =>
                            updateLevel(level.level, {
                              maxWeight: Number(event.target.value) || 0,
                            })
                          }
                          className="h-9 w-20 rounded-md border border-gray-200 bg-white px-2 text-center text-sm text-gray-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        />
                        kg
                      </label>
                      <span className="ml-auto flex items-center gap-1.5">
                        {mode === 'create' ? (
                          <span className="flex h-9 items-center overflow-hidden rounded-md border border-gray-200 dark:border-slate-700">
                            <button
                              type="button"
                              onClick={() =>
                                updateLevel(level.level, {
                                  slots: Math.max(1, slotCount - 1),
                                })
                              }
                              aria-label={`Disminuir posiciones del nivel ${level.level}`}
                              className="flex h-9 w-9 items-center justify-center text-gray-600 hover:bg-gray-50 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <span className="w-8 text-center text-sm font-semibold text-gray-800 dark:text-slate-200">
                              {slotCount}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateLevel(level.level, {
                                  slots: Math.min(4, slotCount + 1),
                                })
                              }
                              aria-label={`Aumentar posiciones del nivel ${level.level}`}
                              className="flex h-9 w-9 items-center justify-center text-gray-600 hover:bg-gray-50 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </span>
                        ) : (
                          <span className="rounded-md border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-500 dark:border-slate-700 dark:text-slate-400">
                            {slotCount}{' '}
                            {slotCount === 1 ? 'posición' : 'posiciones'}
                          </span>
                        )}
                        {mode === 'create' && levels.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeLevel(level.level)}
                            aria-label={`Eliminar nivel ${level.level}`}
                            className="flex h-9 w-9 items-center justify-center rounded-md text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </span>
                    </div>
                    <div
                      className="mt-2 grid gap-2"
                      style={{
                        gridTemplateColumns: `repeat(${slotCount}, minmax(0, 1fr))`,
                      }}
                    >
                      {Array.from({ length: slotCount }).map(
                        (_, slotIndex) => (
                          <div
                            key={slotIndex}
                            className="rounded-md border border-blue-100 bg-blue-50/50 px-2 py-2 text-center dark:border-blue-500/20 dark:bg-blue-500/5"
                          >
                            <p className="font-mono text-xs font-semibold text-gray-700 dark:text-slate-200">
                              {buildRackLocationCode(
                                prefix,
                                normalizedRack || '01',
                                level.level,
                                slotCount > 1 ? slotIndex : null,
                                slotCount
                              )}
                            </p>
                            <p className="mt-0.5 text-xs text-gray-400 dark:text-slate-500">
                              {slotCount > 1
                                ? 'Posición'
                                : 'Ubicación completa'}
                            </p>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
              4. Resumen automático
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-gray-200 bg-white px-3.5 py-3 dark:border-slate-700 dark:bg-slate-900">
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Ubicaciones
                </p>
                <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-slate-100">
                  {totalSlots}
                </p>
              </div>
              <div className="rounded-lg border border-gray-200 bg-white px-3.5 py-3 dark:border-slate-700 dark:bg-slate-900">
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Niveles
                </p>
                <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-slate-100">
                  {levels.length}
                </p>
              </div>
              <div className="rounded-lg border border-gray-200 bg-white px-3.5 py-3 dark:border-slate-700 dark:bg-slate-900">
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Capacidad total
                </p>
                <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-slate-100">
                  {Number(totalCapacity.toFixed(2))}{' '}
                  <span className="text-sm font-medium text-gray-400">
                    m³
                  </span>
                </p>
              </div>
              <div className="rounded-lg border border-gray-200 bg-white px-3.5 py-3 dark:border-slate-700 dark:bg-slate-900">
                <p className="text-xs text-gray-500 dark:text-slate-400">
                  Altura total
                </p>
                <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-slate-100">
                  {Number(totalLevelsHeight.toFixed(2))}{' '}
                  <span className="text-sm font-medium text-gray-400">
                    m
                  </span>
                </p>
              </div>
            </div>
            {mode === 'edit' && (
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Capacidad útil actual del rack:{' '}
                {Number(
                  getRackTotalCapacity({
                    ...(initialRack as RackMeta),
                    width,
                    depth,
                    levels,
                  }).toFixed(2)
                )}{' '}
                m³. Los niveles y ubicaciones existentes se conservan.
              </p>
            )}
          </section>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-gray-100 px-6 py-4 dark:border-slate-800">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="h-10 text-sm"
          >
            Cancelar
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!canSubmit}
            className="h-10 bg-blue-600 px-4 text-sm text-gray-50 hover:bg-blue-700 disabled:opacity-50 dark:text-slate-100"
          >
            {mode === 'edit' ? 'Guardar cambios' : 'Agregar rack'}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
