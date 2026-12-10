// frontend/src/features/warehouse/inventory/components/InventoryVariantsActions.tsx

'use client';

import { SquarePen } from 'lucide-react';

interface Props {
  onEditVariant: () => void;
}

export function InventoryVariantsActions({ onEditVariant }: Props) {
  // No será un dropdown menu, sino un simple botón con una acción que será de editar.
  return (
    <div className="flex w-full items-center justify-end gap-2">
      <button
        type="button"
        onClick={() => onEditVariant()}
        title="Editar variante"
        aria-label="Editar variante"
        className="rounded p-1.5 text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-800 dark:text-gray-400 dark:hover:bg-slate-800 dark:hover:text-gray-300"
      >
        <SquarePen className="h-4 w-4" />
      </button>
    </div>
  );
}
