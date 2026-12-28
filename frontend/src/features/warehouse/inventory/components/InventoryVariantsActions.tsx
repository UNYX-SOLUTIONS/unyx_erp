// frontend/src/features/warehouse/inventory/components/InventoryVariantsActions.tsx

'use client';

import { MapPin, QrCode, SquarePen } from 'lucide-react';

interface Props {
  onManageLocations: () => void;
  onEditVariant: () => void;
  onGenerateQr: () => void;
}

export function InventoryVariantsActions({
  onManageLocations,
  onEditVariant,
  onGenerateQr,
}: Props) {
  return (
    <div className="flex w-full items-center justify-end gap-1">
      <button
        type="button"
        onClick={() => onManageLocations()}
        title="Asignar ubicación en bodega"
        aria-label="Asignar ubicación en bodega"
        className="rounded p-1.5 text-gray-600 transition-colors hover:bg-blue-50 hover:text-blue-700 dark:text-gray-400 dark:hover:bg-blue-900/20 dark:hover:text-blue-300"
      >
        <MapPin className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => onGenerateQr()}
        title="Imprimir código QR"
        aria-label="Imprimir código QR"
        className="rounded p-1.5 text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-800 dark:text-gray-400 dark:hover:bg-slate-800 dark:hover:text-gray-300"
      >
        <QrCode className="h-4 w-4" />
      </button>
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
