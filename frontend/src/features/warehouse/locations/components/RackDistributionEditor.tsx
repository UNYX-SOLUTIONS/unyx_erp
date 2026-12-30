'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn, getApiErrorMessage } from '@/lib/utils';
import { useLocationStore } from '../stores/location-store';
import { useRackLayoutStore } from '../stores/rack-layout-store';
import type { RackGroup } from '../utils/location-view';
import {
  buildRackLocationCode,
  FLOOR_DEPTH_M,
  FLOOR_WIDTH_M,
  findFreeLayoutPosition,
  formatRackLabel,
  getRackLevelMeta,
  getZonePrefix,
  sortRackLevels,
  type RackLayoutPosition,
  type RackMeta,
} from '../utils/rack-meta';
import { RackFormSheet } from './RackFormSheet';

interface Props {
  racks: RackGroup[];
  metas: Record<string, RackMeta>;
  warehouseCode: string;
  warehouseCity: string;
  zone: string;
  onClose: () => void;
  onSaved: () => void;
}

interface EditorEntry {
  meta: RackMeta;
  isDraft: boolean;
}

interface DragState {
  key: string;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
  halfW: number;
  halfH: number;
}

function clampSnap(
  valuePct: number,
  floorMeters: number,
  halfSizePct: number
): number {
  const min = halfSizePct;
  const max = 100 - halfSizePct;
  if (min > max) {
    return 50;
  }
  const meters = (valuePct / 100) * floorMeters;
  const snapped = Math.round(meters * 2) / 2;
  const snappedPct = (snapped / floorMeters) * 100;
  return Math.min(max, Math.max(min, snappedPct));
}

export function RackDistributionEditor({
  racks,
  metas,
  warehouseCode,
  warehouseCity,
  zone,
  onClose,
  onSaved,
}: Props) {
  const locations = useLocationStore((state) => state.locations);
  const addLocation = useLocationStore((state) => state.addLocation);
  const fetchLocations = useLocationStore((state) => state.fetchLocations);
  const saveLayout = useRackLayoutStore((state) => state.saveLayout);

  const floorRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const initializedKeyRef = useRef<string | null>(null);

  const [layouts, setLayouts] = useState<
    Record<string, RackLayoutPosition>
  >({});
  const [drafts, setDrafts] = useState<RackMeta[]>([]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const initKey = `${warehouseCode}::${zone}`;
    if (initializedKeyRef.current === initKey) {
      return;
    }
    initializedKeyRef.current = initKey;
    const nextLayouts: Record<string, RackLayoutPosition> = {};
    for (const rack of racks) {
      const meta = metas[rack.key];
      if (meta) {
        nextLayouts[rack.key] = { ...meta.layout };
      }
    }
    setLayouts(nextLayouts);
    setDrafts([]);
    setSelectedKey(null);
    dragRef.current = null;
    setDraggingKey(null);
  }, [metas, racks, warehouseCode, zone]);

  const entries: EditorEntry[] = useMemo(() => {
    const existing: EditorEntry[] = racks
      .map((rack) => {
        const meta = metas[rack.key];
        if (!meta) {
          return null;
        }
        const layout = layouts[rack.key] ?? meta.layout;
        return { meta: { ...meta, layout }, isDraft: false };
      })
      .filter((entry): entry is EditorEntry => entry !== null);
    const draftEntries: EditorEntry[] = drafts.map((meta) => ({
      meta,
      isDraft: true,
    }));
    return [...existing, ...draftEntries];
  }, [drafts, layouts, metas, racks]);

  const selectedEntry =
    entries.find((entry) => entry.meta.key === selectedKey) ?? null;

  const updateEntryLayout = (
    key: string,
    patch: Partial<RackLayoutPosition>
  ) => {
    const isDraft = drafts.some((draft) => draft.key === key);
    if (isDraft) {
      setDrafts((current) =>
        current.map((draft) =>
          draft.key === key
            ? { ...draft, layout: { ...draft.layout, ...patch } }
            : draft
        )
      );
      return;
    }
    setLayouts((current) => {
      const base =
        current[key] ??
        metas[key]?.layout ?? { x: 50, y: 50, rotation: 0 };
      return { ...current, [key]: { ...base, ...patch } };
    });
  };

  const handleDraftCreated = (meta: RackMeta) => {
    const existingMetas = entries.map((entry) => entry.meta);
    const position = findFreeLayoutPosition(
      existingMetas,
      meta.width,
      meta.depth
    );
    const draft: RackMeta = { ...meta, layout: position };
    setDrafts((current) => [...current, draft]);
    setSelectedKey(draft.key);
  };

  const rotateSelected = () => {
    if (!selectedEntry) {
      return;
    }
    const { meta } = selectedEntry;
    const nextRotation = (meta.layout.rotation + 90) % 360;
    const rotated = nextRotation % 180 !== 0;
    const dispW = rotated ? meta.depth : meta.width;
    const dispD = rotated ? meta.width : meta.depth;
    const halfW = ((dispW / FLOOR_WIDTH_M) * 100) / 2;
    const halfH = ((dispD / FLOOR_DEPTH_M) * 100) / 2;
    updateEntryLayout(meta.key, {
      rotation: nextRotation,
      x: clampSnap(meta.layout.x, FLOOR_WIDTH_M, halfW),
      y: clampSnap(meta.layout.y, FLOOR_DEPTH_M, halfH),
    });
  };

  const removeSelectedDraft = () => {
    if (!selectedEntry || !selectedEntry.isDraft) {
      return;
    }
    const key = selectedEntry.meta.key;
    setDrafts((current) =>
      current.filter((draft) => draft.key !== key)
    );
    setSelectedKey(null);
  };

  const handlePointerDown = (
    event: ReactPointerEvent<HTMLDivElement>,
    entry: EditorEntry
  ) => {
    if (event.button !== 0) {
      return;
    }
    event.stopPropagation();
    setSelectedKey(entry.meta.key);
    const floor = floorRef.current;
    if (!floor) {
      return;
    }
    const rotated = entry.meta.layout.rotation % 180 !== 0;
    const dispW = rotated ? entry.meta.depth : entry.meta.width;
    const dispD = rotated ? entry.meta.width : entry.meta.depth;
    dragRef.current = {
      key: entry.meta.key,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: entry.meta.layout.x,
      startY: entry.meta.layout.y,
      halfW: ((dispW / FLOOR_WIDTH_M) * 100) / 2,
      halfH: ((dispD / FLOOR_DEPTH_M) * 100) / 2,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingKey(entry.meta.key);
  };

  const handlePointerMove = (
    event: ReactPointerEvent<HTMLDivElement>,
    key: string
  ) => {
    const drag = dragRef.current;
    const floor = floorRef.current;
    if (!drag || !floor || drag.key !== key) {
      return;
    }
    const rect = floor.getBoundingClientRect();
    const deltaX = ((event.clientX - drag.startClientX) / rect.width) * 100;
    const deltaY = ((event.clientY - drag.startClientY) / rect.height) * 100;
    updateEntryLayout(key, {
      x: clampSnap(drag.startX + deltaX, FLOOR_WIDTH_M, drag.halfW),
      y: clampSnap(drag.startY + deltaY, FLOOR_DEPTH_M, drag.halfH),
    });
  };

  const handlePointerUp = (
    event: ReactPointerEvent<HTMLDivElement>,
    key: string
  ) => {
    if (dragRef.current?.key !== key) {
      return;
    }
    dragRef.current = null;
    setDraggingKey(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleSave = async () => {
    if (saving) {
      return;
    }
    setSaving(true);
    try {
      const prefix = getZonePrefix(zone, locations, warehouseCode);
      const existingCodes = new Set(
        locations.map(
          (location) => `${location.warehouseCode}::${location.code.toUpperCase()}`
        )
      );
      let createdCount = 0;
      const savedMetas: RackMeta[] = [];

      for (const entry of entries) {
        const meta: RackMeta = {
          ...entry.meta,
          warehouseCode,
          zone,
        };
        if (entry.isDraft) {
          const levels = sortRackLevels(meta.levels, true);
          for (const level of levels) {
            const slotCount = Math.max(1, level.slots);
            for (let slotIndex = 0; slotIndex < slotCount; slotIndex += 1) {
              const code = buildRackLocationCode(
                prefix,
                meta.rack,
                level.level,
                slotCount > 1 ? slotIndex : null,
                slotCount
              );
              if (existingCodes.has(`${warehouseCode}::${code.toUpperCase()}`)) {
                continue;
              }
              const name =
                slotCount > 1
                  ? `Nivel ${level.level} · Posición ${String.fromCharCode(
                      65 + slotIndex
                    )}`
                  : `Nivel ${level.level}`;
              const levelConfig = getRackLevelMeta(meta, level.level);
              await addLocation({
                warehouseCode,
                warehouseCity,
                type: 'RACK',
                zone,
                rack: meta.rack,
                level: level.level,
                code,
                name,
                observations: meta.observations,
                widthM: Number((meta.width / slotCount).toFixed(2)),
                depthM: meta.depth,
                heightM: levelConfig.height,
                maxWeightKg: levelConfig.maxWeight,
                occupancyLimitPct: levelConfig.occupancyLimit,
              });
              existingCodes.add(`${warehouseCode}::${code.toUpperCase()}`);
              createdCount += 1;
            }
          }
        }
        savedMetas.push(meta);
      }

      await saveLayout(warehouseCode, savedMetas);
      toast.success('Distribución guardada correctamente.', {
        description: `${savedMetas.length} ${
          savedMetas.length === 1 ? 'rack' : 'racks'
        } en ${zone}${
          createdCount > 0
            ? ` y ${createdCount} ubicaciones nuevas`
            : ''
        }.`,
      });
      onSaved();
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, 'No se pudo guardar la distribución.')
      );
      void fetchLocations(true).catch(() => undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-slate-100">
            Editar distribución
          </h2>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-slate-400">
            Bodega: {warehouseCity} — {warehouseCode} · Zona: {zone}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => setAddOpen(true)}
          className="h-10 gap-2 text-sm"
        >
          <Plus className="h-4 w-4" />
          Agregar rack
        </Button>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500 dark:text-slate-400">
          <span>
            Arrastra los racks para reubicarlos dentro de la zona. Haz clic
            para seleccionar y rotar.
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-blue-500" />
            Seleccionado
          </span>
        </div>

        <div className="relative overflow-hidden rounded-lg border-2 border-dashed border-gray-300 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/40 sm:p-5">
          <div
            ref={floorRef}
            onPointerDown={() => setSelectedKey(null)}
            className="relative mx-auto aspect-[24/14] w-full max-w-[980px] cursor-default rounded-lg border border-gray-200 bg-white shadow-inner dark:border-slate-700 dark:bg-slate-900"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.12) 1px, transparent 1px)',
              backgroundSize: '4.1667% 7.1429%',
            }}
          >
            <span className="pointer-events-none absolute left-3 top-2 text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
              {zone}
            </span>
            <span className="pointer-events-none absolute right-3 top-2 text-xs font-medium text-gray-400 dark:text-slate-500">
              {FLOOR_WIDTH_M} m × {FLOOR_DEPTH_M} m
            </span>

            {entries.length === 0 && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                <p className="text-sm font-medium text-gray-600 dark:text-slate-300">
                  Aún no hay racks en esta zona.
                </p>
                <p className="mt-1 text-xs text-gray-400 dark:text-slate-500">
                  Usa “Agregar rack” para crear el primero.
                </p>
              </div>
            )}

            {entries.map((entry) => {
              const layout = entry.meta.layout;
              const rotated = layout.rotation % 180 !== 0;
              const dispW = rotated ? entry.meta.depth : entry.meta.width;
              const dispD = rotated ? entry.meta.width : entry.meta.depth;
              const wPct = (dispW / FLOOR_WIDTH_M) * 100;
              const hPct = (dispD / FLOOR_DEPTH_M) * 100;
              const selected = selectedKey === entry.meta.key;
              const dragging = draggingKey === entry.meta.key;
              return (
                <div
                  key={entry.meta.key}
                  onPointerDown={(event) =>
                    handlePointerDown(event, entry)
                  }
                  onPointerMove={(event) =>
                    handlePointerMove(event, entry.meta.key)
                  }
                  onPointerUp={(event) =>
                    handlePointerUp(event, entry.meta.key)
                  }
                  onPointerCancel={(event) =>
                    handlePointerUp(event, entry.meta.key)
                  }
                  className={cn(
                    'absolute flex touch-none select-none flex-col items-center justify-center overflow-hidden rounded-lg border-2 text-center shadow-sm transition-shadow',
                    dragging
                      ? 'cursor-grabbing shadow-lg'
                      : 'cursor-grab hover:shadow-md',
                    selected
                      ? 'z-10 border-blue-500 bg-blue-50/70 ring-2 ring-blue-200 dark:border-blue-400 dark:bg-blue-500/15 dark:ring-blue-500/30'
                      : 'border-gray-300 bg-white dark:border-slate-600 dark:bg-slate-800'
                  )}
                  style={{
                    left: `${layout.x}%`,
                    top: `${layout.y}%`,
                    width: `${wPct}%`,
                    height: `${hPct}%`,
                    transform: 'translate(-50%, -50%)',
                  }}
                >
                  <span
                    className={cn(
                      'pointer-events-none font-semibold',
                      hPct < 12 ? 'text-xs' : 'text-sm',
                      selected
                        ? 'text-blue-700 dark:text-blue-200'
                        : 'text-gray-800 dark:text-slate-100'
                    )}
                  >
                    {formatRackLabel(entry.meta.rack)}
                  </span>
                  {selected && hPct >= 12 && (
                    <span className="pointer-events-none mt-0.5 text-xs text-blue-600 dark:text-blue-300">
                      {entry.meta.width} × {entry.meta.depth} m
                    </span>
                  )}
                  {entry.isDraft && (
                    <span className="pointer-events-none absolute left-1 top-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
                      Nuevo
                    </span>
                  )}
                </div>
              );
            })}

            {selectedEntry && (
              <div
                onPointerDown={(event) => event.stopPropagation()}
                className="absolute right-3 top-3 z-20 w-[228px] rounded-lg border border-gray-200 bg-white/95 p-3 shadow-sm backdrop-blur dark:border-slate-700 dark:bg-slate-900/95"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-gray-900 dark:text-slate-100">
                      <span className="h-2 w-2 rounded-full bg-blue-500" />
                      {formatRackLabel(selectedEntry.meta.rack)}
                    </p>
                    <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                      Ancho: {selectedEntry.meta.width} m · Profundidad:{' '}
                      {selectedEntry.meta.depth} m
                    </p>
                    <p className="text-xs text-gray-500 dark:text-slate-400">
                      Orientación: {selectedEntry.meta.layout.rotation}°
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={rotateSelected}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Rotar
                  </button>
                  <button
                    type="button"
                    onClick={removeSelectedDraft}
                    disabled={!selectedEntry.isDraft}
                    title={
                      selectedEntry.isDraft
                        ? 'Eliminar rack del borrador'
                        : 'Los racks registrados no se eliminan desde la distribución'
                    }
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md border border-red-200 bg-white text-sm font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:border-gray-200 disabled:text-gray-300 disabled:hover:bg-white dark:border-red-500/30 dark:bg-slate-900 dark:text-red-400 dark:disabled:border-slate-700 dark:disabled:text-slate-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Eliminar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-4 dark:border-slate-800">
          <p className="text-xs text-gray-500 dark:text-slate-400">
            Borrador sin guardar · {entries.length}{' '}
            {entries.length === 1 ? 'rack' : 'racks'} en {zone}
            {drafts.length > 0
              ? ` (${drafts.length} ${
                  drafts.length === 1 ? 'nuevo' : 'nuevos'
                })`
              : ''}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={onClose}
              disabled={saving}
              className="h-10 text-sm"
            >
              Cancelar
            </Button>
            <Button
              onClick={() => void handleSave()}
              disabled={saving}
              className="h-10 gap-2 bg-blue-600 px-4 text-sm text-gray-50 hover:bg-blue-700 dark:text-slate-100"
            >
              {saving && (
                <RefreshCw className="h-4 w-4 animate-spin" />
              )}
              Guardar distribución
            </Button>
          </div>
        </div>
      </div>

      <RackFormSheet
        open={addOpen}
        onOpenChange={setAddOpen}
        mode="create"
        warehouseCode={warehouseCode}
        warehouseCity={warehouseCity}
        zone={zone}
        existingRackCodes={entries.map((entry) => entry.meta.rack)}
        onDraftCreated={handleDraftCreated}
      />
    </div>
  );
}
