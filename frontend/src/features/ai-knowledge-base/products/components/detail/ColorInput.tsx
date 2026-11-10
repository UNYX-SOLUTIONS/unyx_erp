'use client';

import { useState } from 'react';
import { Check, Palette } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  COLOR_PALETTE,
  resolveColorHex,
  type PaletteColor,
} from '../../lib/color-palette';

interface ColorInputProps {
  color: string;
  label: string;
  onLabelChange: (value: string) => void;
  onColorChange?: (hex: string) => void;
  placeholder?: string;
  className?: string;
}

function isSelected(color: PaletteColor, label: string): boolean {
  return color.name.toLowerCase() === label.trim().toLowerCase();
}

export function ColorInput({
  color,
  label,
  onLabelChange,
  onColorChange,
  placeholder = 'Ej: Taupe',
  className,
}: ColorInputProps) {
  const [open, setOpen] = useState(false);
  const preview = color || resolveColorHex(label) || '#9CA3AF';

  const handleSelect = (paletteColor: PaletteColor) => {
    onLabelChange(paletteColor.name);
    onColorChange?.(paletteColor.hex);
    setOpen(false);
  };

  return (
    <div
      className={cn(
        'flex h-10 items-center gap-2 rounded-md border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 transition-colors focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100',
        className
      )}
    >
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Abrir tabla de colores"
            title="Elegir color"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-gray-200 shadow-sm transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 dark:border-slate-700"
            style={{ backgroundColor: preview }}
          >
            <Palette className="h-3.5 w-3.5 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.55)]" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[340px] p-3">
          <div className="mb-2 flex items-center justify-between px-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Tabla de colores
            </p>
            <button
              type="button"
              onClick={() => {
                onLabelChange('');
                onColorChange?.('#9CA3AF');
                setOpen(false);
              }}
              className="text-[11px] font-medium text-gray-500 hover:text-gray-900 hover:underline dark:text-slate-400 dark:hover:text-slate-100"
            >
              Quitar color
            </button>
          </div>
          <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
            {COLOR_PALETTE.map((group) => (
              <div key={group.name}>
                <p className="mb-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                  {group.name}
                </p>
                <div className="grid grid-cols-3 gap-1">
                  {group.colors.map((paletteColor) => {
                    const selected = isSelected(paletteColor, label);
                    return (
                      <button
                        key={paletteColor.name}
                        type="button"
                        title={`${paletteColor.name} (${paletteColor.hex})`}
                        onClick={() => handleSelect(paletteColor)}
                        className={cn(
                          'flex flex-col items-center gap-1 rounded-md border border-transparent px-1 py-1.5 text-center transition-colors hover:border-gray-200 hover:bg-gray-50 dark:hover:border-slate-700 dark:hover:bg-slate-800',
                          selected &&
                            'border-blue-300 bg-blue-50 dark:border-blue-700 dark:bg-blue-900/20'
                        )}
                      >
                        <span
                          className="relative flex h-6 w-6 items-center justify-center rounded-full border border-black/10 shadow-inner dark:border-white/20"
                          style={{ backgroundColor: paletteColor.hex }}
                        >
                          {selected && (
                            <Check
                              className="h-3.5 w-3.5 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]"
                              aria-hidden="true"
                            />
                          )}
                        </span>
                        <span className="w-full truncate text-[10px] leading-tight text-gray-600 dark:text-slate-300">
                          {paletteColor.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </PopoverContent>
      </Popover>
      <input
        value={label}
        onChange={(event) => {
          const value = event.target.value;
          onLabelChange(value);
          const matchedHex = resolveColorHex(value);
          if (matchedHex) {
            onColorChange?.(matchedHex);
          }
        }}
        placeholder={placeholder}
        className="w-full bg-transparent text-sm text-gray-900 dark:text-slate-100 outline-none placeholder:text-gray-400"
      />
    </div>
  );
}
