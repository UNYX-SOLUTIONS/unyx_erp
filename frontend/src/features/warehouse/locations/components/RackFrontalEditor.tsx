'use client';

import { useState } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  buildRackLocationCode,
  pad2,
  type RackLevelMeta,
} from '../utils/rack-meta';

interface Props {
  title?: string;
  prefix: string;
  rackCode: string;
  rackWidth: number;
  levels: RackLevelMeta[];
  lockedLevels?: Set<string>;
  existingLocationCodes?: Set<string>;
  maxSlotsPerLevel?: number;
  onAddLevel: () => void;
  onUpdateLevel: (levelCode: string, patch: Partial<RackLevelMeta>) => void;
  onRemoveLevel: (levelCode: string) => void;
}

const widthFormatter = new Intl.NumberFormat('es-EC', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function computeSlotWidths(totalWidth: number, slotCount: number): number[] {
  const count = Math.max(1, Math.trunc(slotCount));
  const safeWidth = Number.isFinite(totalWidth) && totalWidth > 0 ? totalWidth : 0;
  const totalCents = Math.round(safeWidth * 100);
  const base = Math.floor(totalCents / count);
  const remainder = totalCents - base * count;
  return Array.from({ length: count }, (_, index) => {
    const extra = index >= count - remainder ? 1 : 0;
    return (base + extra) / 100;
  });
}

export function RackFrontalEditor({
  title = '3. Editor frontal del rack',
  prefix,
  rackCode,
  rackWidth,
  levels,
  lockedLevels,
  existingLocationCodes,
  maxSlotsPerLevel = 6,
  onAddLevel,
  onUpdateLevel,
  onRemoveLevel,
}: Props) {
  const [selectedLevel, setSelectedLevel] = useState<string | null>(null);
  const visibleLevels = [...levels].reverse();
  const normalizedRack = rackCode || '01';

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-slate-400">
          {title}
        </p>
        <button
          type="button"
          onClick={onAddLevel}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-gray-200 bg-white px-3 text-sm font-medium text-blue-600 shadow-xs transition-colors hover:border-blue-300 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-400 dark:hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          Agregar nivel
        </button>
      </div>

      <div className="rounded-xl border border-gray-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/30">
        <div className="flex items-stretch gap-2.5">
          {/* Poste estructural izquierdo */}
          <div
            aria-hidden="true"
            className="w-2.5 shrink-0 rounded-full bg-[#1e3a8a] dark:bg-blue-700"
          />

          {/* Niveles apilados de arriba (último) hacia abajo (Nivel 01) */}
          <div className="min-w-0 flex-1 space-y-2.5">
            {visibleLevels.map((level) => {
              const slotCount = Math.max(1, Math.trunc(level.slots));
              const isLocked = lockedLevels?.has(level.level) ?? false;
              const isSelected = selectedLevel === level.level;
              const slotWidths = computeSlotWidths(rackWidth, slotCount);
              const canRemove = !isLocked && levels.length > 1;

              return (
                <div
                  key={level.level}
                  onClick={() => setSelectedLevel(level.level)}
                  className={cn(
                    'rounded-lg bg-white p-3 transition-all dark:bg-slate-900',
                    isSelected
                      ? 'border-2 border-blue-600 shadow-xs ring-2 ring-blue-100 dark:border-blue-400 dark:ring-blue-500/20'
                      : 'border border-blue-200/80 hover:border-blue-300 dark:border-slate-700 dark:hover:border-slate-600'
                  )}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-sm font-semibold text-blue-700 dark:text-blue-300">
                        Nivel {pad2(level.level)}
                      </span>
                      {lockedLevels && lockedLevels.size > 0 && !isLocked && (
                        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
                          Nuevo
                        </span>
                      )}
                    </div>

                    <div className="ml-auto flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-1 text-xs text-gray-500 dark:text-slate-400">
                        <span>Alt:</span>
                        <input
                          type="number"
                          min={0.1}
                          max={5}
                          step={0.05}
                          value={level.height}
                          onFocus={() => setSelectedLevel(level.level)}
                          onChange={(event) =>
                            onUpdateLevel(level.level, {
                              height: Number(event.target.value) || 0,
                            })
                          }
                          className="h-8 w-16 rounded-md border border-gray-200 bg-white px-1.5 text-center font-mono text-xs text-gray-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        />
                        <span>m</span>
                      </label>

                      <label className="flex items-center gap-1 text-xs text-gray-500 dark:text-slate-400">
                        <span>Máx:</span>
                        <input
                          type="number"
                          min={0}
                          step={10}
                          value={level.maxWeight}
                          onFocus={() => setSelectedLevel(level.level)}
                          onChange={(event) =>
                            onUpdateLevel(level.level, {
                              maxWeight: Number(event.target.value) || 0,
                            })
                          }
                          className="h-8 w-16 rounded-md border border-gray-200 bg-white px-1.5 text-center font-mono text-xs text-gray-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        />
                        <span>kg</span>
                      </label>

                      {!isLocked ? (
                        <span className="inline-flex h-8 items-center overflow-hidden rounded-md border border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setSelectedLevel(level.level);
                              onUpdateLevel(level.level, {
                                slots: Math.max(1, slotCount - 1),
                              });
                            }}
                            disabled={slotCount <= 1}
                            aria-label={`Disminuir posiciones del nivel ${level.level}`}
                            className="flex h-8 w-7 items-center justify-center text-gray-600 hover:bg-gray-50 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-7 text-center font-mono text-xs font-semibold text-gray-800 dark:text-slate-200">
                            {slotCount}
                          </span>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setSelectedLevel(level.level);
                              onUpdateLevel(level.level, {
                                slots: Math.min(maxSlotsPerLevel, slotCount + 1),
                              });
                            }}
                            disabled={slotCount >= maxSlotsPerLevel}
                            aria-label={`Aumentar posiciones del nivel ${level.level}`}
                            className="flex h-8 w-7 items-center justify-center text-gray-600 hover:bg-gray-50 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      ) : (
                        <span className="rounded-md border border-gray-200 bg-gray-50 px-2 py-1 text-xs font-medium text-gray-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                          {slotCount} {slotCount === 1 ? 'pos.' : 'pos.'}
                        </span>
                      )}

                      {canRemove ? (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            onRemoveLevel(level.level);
                          }}
                          aria-label={`Eliminar nivel ${level.level}`}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ) : (
                        <span className="h-8 w-8 shrink-0" aria-hidden="true" />
                      )}
                    </div>
                  </div>

                  <div
                    className="mt-2.5 grid gap-2"
                    style={{
                      gridTemplateColumns: `repeat(${slotCount}, minmax(0, 1fr))`,
                    }}
                  >
                    {Array.from({ length: slotCount }).map((_, slotIndex) => {
                      const slotCode = buildRackLocationCode(
                        prefix,
                        normalizedRack,
                        level.level,
                        slotCount > 1 ? slotIndex : null,
                        slotCount
                      );
                      const alreadyExists =
                        !isLocked &&
                        (existingLocationCodes?.has(slotCode.toUpperCase()) ??
                          false);
                      const slotWidth = slotWidths[slotIndex] ?? 0;

                      return (
                        <div
                          key={slotIndex}
                          className={cn(
                            'flex flex-col items-center justify-center rounded-md border px-2 py-2.5 text-center transition-colors',
                            alreadyExists
                              ? 'border-amber-300 bg-amber-50/60 dark:border-amber-500/40 dark:bg-amber-500/10'
                              : isSelected
                                ? 'border-blue-300 bg-blue-50/50 dark:border-blue-500/40 dark:bg-blue-500/10'
                                : 'border-blue-200/70 bg-slate-50/40 dark:border-slate-700 dark:bg-slate-800/40'
                          )}
                        >
                          <p
                            className={cn(
                              'truncate font-mono text-xs font-semibold',
                              alreadyExists
                                ? 'text-amber-700 dark:text-amber-300'
                                : isSelected
                                  ? 'text-blue-700 dark:text-blue-300'
                                  : 'text-gray-800 dark:text-slate-200'
                            )}
                          >
                            {slotCode}
                          </p>
                          <span className="mt-1.5 inline-flex items-center rounded border border-gray-200 bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-gray-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                            {widthFormatter.format(slotWidth)} m
                          </span>
                          {alreadyExists && (
                            <span className="mt-1 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                              Ya existe
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Poste estructural derecho */}
          <div
            aria-hidden="true"
            className="w-2.5 shrink-0 rounded-full bg-[#1e3a8a] dark:bg-blue-700"
          />
        </div>
      </div>
    </section>
  );
}
