// frontend/src/features/orders/components/detail/OrderAuthorizationConfirmDialog.tsx

'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { OrderDetailDto } from '../../types/order-api.types';
import type { PreparationAuthorizationInput } from '../../types/order-payments.types';

interface Props {
  order: OrderDetailDto;
  input: PreparationAuthorizationInput | null;
  approvedTotal: number;
  balance: number;
  totalRemaining: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

export function OrderAuthorizationConfirmDialog({
  input,
  open,
  onOpenChange,
  onConfirm,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {input?.modality === 'PARTIAL'
              ? 'Autorizar preparación parcial'
              : 'Autorizar preparación completa'}
          </DialogTitle>
          <DialogDescription>
            ¿Desea autorizar la preparación de este pedido?
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="gap-2 sm:space-x-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={onConfirm}
            className="bg-blue-600 text-gray-50 hover:bg-blue-700 dark:text-slate-100"
          >
            Confirmar autorización
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
