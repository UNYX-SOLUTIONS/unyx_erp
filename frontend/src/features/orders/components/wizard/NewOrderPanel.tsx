// frontend/src/features/orders/components/wizard/NewOrderPanel.tsx

'use client';

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
import { useNewOrderPanelStore } from '../../stores/new-order-panel.store';
import type { OrderDetailDto } from '../../types/order-api.types';
import { NewOrderWizard } from './NewOrderWizard';

interface Props {
  onCreated?: (order: OrderDetailDto) => void;
}

export function NewOrderPanel({ onCreated }: Props) {
  const isOpen = useNewOrderPanelStore((state) => state.isOpen);
  const close = useNewOrderPanelStore((state) => state.close);

  return (
    <Sheet
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          close();
        }
      }}
    >
      <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-3xl">
        <SheetTitle className="sr-only">Nuevo pedido</SheetTitle>
        <SheetDescription className="sr-only">
          Busca un Lead de Kommo, selecciona contactos y agrega productos.
        </SheetDescription>
        <div className="flex-1 overflow-y-auto">
          <NewOrderWizard onClose={close} onCreated={onCreated} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
