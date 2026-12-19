// frontend/src/features/warehouse/movements/components/NewMovementDialog.tsx

'use client';

import {
  ChevronRight,
  Info,
  Lock,
  Shuffle,
  SlidersHorizontal,
  Unlock,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export type NewMovementKind = 'ADJUSTMENT' | 'BLOCK' | 'RELEASE' | 'TRANSFER';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (kind: NewMovementKind) => void;
}

const OPTIONS: Array<{
  id: NewMovementKind;
  title: string;
  description: string;
  tag: string;
  tagClassName: string;
  icon: LucideIcon;
}> = [
  {
    id: 'ADJUSTMENT',
    title: 'Ajuste de inventario',
    description: 'Incrementar o disminuir las existencias físicas.',
    tag: 'Stock físico',
    tagClassName:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
    icon: SlidersHorizontal,
  },
  {
    id: 'BLOCK',
    title: 'Bloquear unidades',
    description: 'Restringir la disponibilidad de productos por daños u otros motivos.',
    tag: 'Disponibilidad',
    tagClassName:
      'border-gray-200 bg-gray-50 text-gray-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400',
    icon: Lock,
  },
  {
    id: 'RELEASE',
    title: 'Liberar unidades',
    description: 'Restablecer la disponibilidad de unidades bloqueadas.',
    tag: 'Disponibilidad',
    tagClassName:
      'border-gray-200 bg-gray-50 text-gray-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400',
    icon: Unlock,
  },
  {
    id: 'TRANSFER',
    title: 'Reubicar unidades',
    description: 'Trasladar productos entre ubicaciones de una misma bodega.',
    tag: 'Ubicaciones',
    tagClassName:
      'border-gray-200 bg-gray-50 text-gray-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400',
    icon: Shuffle,
  },
];

export function NewMovementDialog({ open, onOpenChange, onSelect }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Nuevo movimiento</DialogTitle>
          <DialogDescription>
            Selecciona la operación de inventario que deseas realizar.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          {OPTIONS.map((option) => {
            const Icon = option.icon;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onSelect(option.id)}
                className="flex w-full items-center gap-3 rounded-md border border-gray-200 px-3 py-3 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/30 dark:border-slate-700 dark:hover:border-blue-800 dark:hover:bg-blue-500/5"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-gray-100 text-gray-500 dark:bg-slate-800 dark:text-slate-400">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-gray-900 dark:text-slate-100">
                      {option.title}
                    </span>
                    <span
                      className={`rounded-full border px-1.5 py-0.5 text-[8px] font-medium ${option.tagClassName}`}
                    >
                      {option.tag}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-[10px] text-gray-500 dark:text-slate-400">
                    {option.description}
                  </span>
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-gray-300 dark:text-slate-600" />
              </button>
            );
          })}
        </div>

        <p className="flex items-start gap-2 text-[10px] text-gray-400 dark:text-slate-500">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Para trasladar productos entre sucursales, utiliza el módulo de Transferencias.
        </p>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
