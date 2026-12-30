'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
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
import { cn, getApiErrorMessage } from '@/lib/utils';
import { useLocationStore } from '../stores/location-store';
import { useRackLayoutStore } from '../stores/rack-layout-store';
import {
  buildRackLocationCode,
  formatRackLabel,
  getRackTotalCapacity,
  getZonePrefix,
  normalizeRackCode,
  rackMetaKey,
  sortRackLevels,
  type RackLevelMeta,
  type RackMeta,
} from '../utils/rack-meta';
import { RackFrontalEditor } from './RackFrontalEditor';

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
  const addLocation = useLocationStore((state) => state.addLocation);
  const saveLayout = useRackLayoutStore((state) => state.saveLayout);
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
  const [lockedLevelCodes, setLockedLevelCodes] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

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
      const sorted =
        initialRack.levels.length > 0
          ? sortRackLevels(initialRack.levels, true).map((level) => ({
              ...level,
            }))
          : defaultCreateLevels();
      setRackCode(normalizeRackCode(initialRack.rack));
      setName(initialRack.name);
      setObservations(initialRack.observations);
      setStatus(initialRack.status);
      setWidth(initialRack.width);
      setDepth(initialRack.depth);
      setLevels(sorted);
      setLockedLevelCodes(sorted.map((level) => level.level));
      return;
    }
    setRackCode(nextRackCode(existingRackCodes));
    setName('');
    setObservations('');
    setStatus('ACTIVE');
    setWidth(4);
    setDepth(1.5);
    setLevels(defaultCreateLevels());
    setLockedLevelCodes([]);
  }, [existingRackCodes, initialRack, mode, open]);

  const lockedLevelsSet = useMemo(
    () => new Set(lockedLevelCodes),
    [lockedLevelCodes]
  );

  const existingCodesInWarehouse = useMemo(
    () =>
      new Set(
        locations
          .filter((loc) => loc.warehouseCode === warehouseCode)
          .map((loc) => loc.code.toUpperCase())
      ),
    [locations, warehouseCode]
  );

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

  const handleSubmit = async () => {
    if (!canSubmit || saving) {
      if (duplicate) {
        toast.error('Ya existe un rack con ese código en la zona.');
      }
      return;
    }
    const metaLevels = sortRackLevels(levels, true);
    if (mode === 'edit' && initialRack) {
      const addedLevels = metaLevels.filter(
        (level) => !lockedLevelsSet.has(level.level)
      );
      setSaving(true);
      try {
        let createdLocations = 0;
        const knownCodes = new Set(existingCodesInWarehouse);
        for (const level of addedLevels) {
          const slotCount = Math.max(1, Math.trunc(level.slots));
          for (let slotIndex = 0; slotIndex < slotCount; slotIndex += 1) {
            const code = buildRackLocationCode(
              prefix,
              normalizedRack,
              level.level,
              slotCount > 1 ? slotIndex : null,
              slotCount
            );
            if (knownCodes.has(code.toUpperCase())) {
              continue;
            }
            const slotName =
              slotCount > 1
                ? `Nivel ${level.level} · Posición ${String.fromCharCode(65 + slotIndex)}`
                : `Nivel ${level.level}`;
            await addLocation({
              warehouseCode,
              warehouseCity,
              type: 'RACK',
              zone,
              rack: normalizedRack,
              level: level.level,
              code,
              name: slotName,
              observations: observations.trim(),
              widthM: Number((width / slotCount).toFixed(2)),
              depthM: depth,
              heightM: level.height,
              maxWeightKg: level.maxWeight,
              occupancyLimitPct: level.occupancyLimit,
            });
            knownCodes.add(code.toUpperCase());
            createdLocations += 1;
          }
        }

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
        await saveLayout(warehouseCode, [meta]);
        onSaved?.(meta);
        toast.success('Rack actualizado correctamente.', {
          description:
            createdLocations > 0
              ? `Rack ${formatRackLabel(normalizedRack)} · Se agregaron ${createdLocations} ${createdLocations === 1 ? 'ubicación nueva' : 'ubicaciones nuevas'}.`
              : `Rack ${formatRackLabel(normalizedRack)} · ${meta.width} × ${meta.depth} m.`,
        });
        onOpenChange(false);
      } catch (error) {
        toast.error(
          getApiErrorMessage(error, 'No se pudieron guardar los nuevos niveles del rack.')
        );
      } finally {
        setSaving(false);
      }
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

          <RackFrontalEditor
            title="3. Editor frontal del rack"
            prefix={prefix}
            rackCode={normalizedRack || '01'}
            rackWidth={width}
            levels={levels}
            lockedLevels={mode === 'edit' ? lockedLevelsSet : undefined}
            existingLocationCodes={existingCodesInWarehouse}
            onAddLevel={addLevel}
            onUpdateLevel={updateLevel}
            onRemoveLevel={removeLevel}
          />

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
            onClick={() => void handleSubmit()}
            disabled={!canSubmit || saving}
            className="h-10 bg-blue-600 px-4 text-sm text-gray-50 hover:bg-blue-700 disabled:opacity-50 dark:text-slate-100"
          >
            {saving
              ? 'Guardando...'
              : mode === 'edit'
                ? 'Guardar cambios'
                : 'Agregar rack'}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
