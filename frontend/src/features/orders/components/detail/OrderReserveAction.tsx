// frontend/src/features/orders/components/detail/OrderReserveAction.tsx

'use client';

import { useState } from 'react';
import { Loader2, Lock, PackageCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useUpdateOrderStatus } from '../../hooks/useOrders';
import type {
  OrderDetailDto,
  OrderPriceChangedDetails,
} from '../../types/order-api.types';
import { extractPriceChangeDetails, getOrderErrorMessage } from '../../utils/errors';
import { OrderPriceChangeDialog } from './OrderPriceChangeDialog';
import { OrderReserveConfirmDialog } from './OrderReserveConfirmDialog';

interface Props {
  order: OrderDetailDto;
  canReserve: boolean;
  onReserved: () => void;
}

export function OrderReserveAction({ order, canReserve, onReserved }: Props) {
  const mutation = useUpdateOrderStatus(order.id);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [priceChange, setPriceChange] = useState<OrderPriceChangedDetails | null>(null);

  const reserve = (acceptPriceChanges = false) => {
    mutation.mutate(
      {
        status: 'RESERVED',
        ...(acceptPriceChanges ? { acceptPriceChanges: true } : {}),
      },
      {
        onSuccess: () => {
          toast.success('Pedido reservado.');
          setConfirmOpen(false);
          setPriceChange(null);
          onReserved();
        },
        onError: (error) => {
          const details = extractPriceChangeDetails(error);
          if (details) {
            setConfirmOpen(false);
            setPriceChange(details);
            return;
          }
          toast.error(getOrderErrorMessage(error, 'No se pudo reservar el pedido.'));
        },
      }
    );
  };

  return (
    <>
      <Button
        type="button"
        onClick={() => setConfirmOpen(true)}
        disabled={!canReserve || mutation.isPending}
        className="w-full gap-2 bg-blue-600 text-gray-50 hover:bg-blue-700 disabled:bg-gray-100 disabled:text-gray-400 dark:bg-blue-600 dark:text-slate-100 dark:hover:bg-blue-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
      >
        {mutation.isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : canReserve ? (
          <PackageCheck className="h-4 w-4" />
        ) : (
          <Lock className="h-4 w-4" />
        )}
        Reservar pedido
      </Button>

      <OrderReserveConfirmDialog
        order={order}
        open={confirmOpen}
        isPending={mutation.isPending}
        onOpenChange={setConfirmOpen}
        onConfirm={() => reserve(false)}
      />

      <OrderPriceChangeDialog
        details={priceChange}
        open={Boolean(priceChange)}
        isPending={mutation.isPending}
        onOpenChange={(open) => {
          if (!open) {
            setPriceChange(null);
          }
        }}
        onConfirm={() => reserve(true)}
      />
    </>
  );
}
