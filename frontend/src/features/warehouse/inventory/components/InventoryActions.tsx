// frontend/src/features/warehouse/inventory/components/InventoryActions.tsx

'use client';

import { Eye, MapPin, MoreVertical, QrCode, SlidersHorizontal } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface Props {
  onView: () => void;
  onManageLocations: () => void;
  onAdjustInventory?: () => void;
  onGenerateQr: () => void;
}

export function InventoryActions({
  onView,
  onManageLocations,
  onAdjustInventory,
  onGenerateQr,
}: Props) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Acciones de inventario"
          onClick={(event) => event.stopPropagation()}
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-300"
        >
          <MoreVertical className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(event) => event.stopPropagation()}>
        <DropdownMenuItem
          onClick={(event) => {
            event.stopPropagation();
            onView();
          }}
        >
          <Eye className="mr-2 h-4 w-4" />
          Ver detalles
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={(event) => {
            event.stopPropagation();
            onManageLocations();
          }}
        >
          <MapPin className="mr-2 h-4 w-4" />
          Gestionar ubicaciones
        </DropdownMenuItem>
        {onAdjustInventory && (
          <DropdownMenuItem
            onClick={(event) => {
              event.stopPropagation();
              onAdjustInventory();
            }}
          >
            <SlidersHorizontal className="mr-2 h-4 w-4" />
            Ajustar inventario
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onClick={(event) => {
            event.stopPropagation();
            onGenerateQr();
          }}
        >
          <QrCode className="mr-2 h-4 w-4" />
          Generar código QR
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
