// frontend/src/features/orders/pages/OrderDetailPage.tsx

'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Archive, RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { usePermission } from '@/hooks/usePermission';
import { useOrder, useUpdateOrderStatus } from '../hooks/useOrders';
import { useOrderNegotiation } from '../hooks/useOrderNegotiation';
import { useOrderReservedWorkflow } from '../hooks/useOrderReservedWorkflow';
import { getOrderErrorMessage } from '../utils/errors';
import { OrderActivityBar } from '../components/detail/OrderActivityBar';
import { OrderDetailHeader } from '../components/detail/OrderDetailHeader';
import { OrderManagementPanel } from '../components/detail/OrderManagementPanel';
import { OrderPaymentSheet } from '../components/detail/OrderPaymentSheet';
import { OrderPreparationRequestSheet } from '../components/detail/OrderPreparationRequestSheet';
import { OrderProgressPanel } from '../components/detail/OrderProgressPanel';
import { OrderStatusActions } from '../components/detail/OrderStatusActions';
import { OrderSummarySidebar } from '../components/detail/OrderSummarySidebar';
import type { OrderDetailDto } from '../types/order-api.types';
import type {
  OrderPayment,
  OrderPaymentInput,
  PreparationRequest,
  ReservedWorkflowStage,
} from '../types/order-payments.types';
import type { OrderWorkflowStage } from '../types/order.types';
import { buildOrderActivity, buildOrderProgressSteps } from '../utils/order-detail-view';

interface Props {
  orderId: string;
}

function DetailSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-6 w-44 animate-pulse rounded bg-gray-200 dark:bg-slate-800" />
      <div className="h-16 animate-pulse rounded-lg bg-white dark:bg-slate-900" />
      <div className="h-24 animate-pulse rounded-lg bg-white dark:bg-slate-900" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="h-96 animate-pulse rounded-lg bg-white dark:bg-slate-900" />
        <div className="h-96 animate-pulse rounded-lg bg-white dark:bg-slate-900" />
      </div>
    </div>
  );
}

function OrderDetailContent({ order }: { order: OrderDetailDto }) {
  const { can } = usePermission();
  const canUpdate = can('orders.update');
  const isArchived = Boolean(order.archivedAt);
  const isNegotiation = order.status === 'DRAFT' || order.status === 'NEGOTIATION';
  const canEdit = isNegotiation && canUpdate && !isArchived;
  const negotiation = useOrderNegotiation(order);
  const workflow = useOrderReservedWorkflow(order);
  const startNegotiation = useUpdateOrderStatus(order.id);
  const autoStartedRef = useRef<string | null>(null);
  const [autoStartFailed, setAutoStartFailed] = useState(false);
  const [paymentSheetOpen, setPaymentSheetOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<OrderPayment | null>(null);
  const [preparationSheetOpen, setPreparationSheetOpen] = useState(false);

  const effectiveStage: OrderWorkflowStage =
    !isArchived && order.status === 'RESERVED' && workflow.stage === 'PAYMENT_PROCESSING'
      ? 'PAYMENT_PROCESSING'
      : order.status;
  const reservedStage: ReservedWorkflowStage | undefined =
    effectiveStage === 'PAYMENT_PROCESSING'
      ? 'PAYMENT_PROCESSING'
      : effectiveStage === 'RESERVED'
        ? 'RESERVED'
        : undefined;

  useEffect(() => {
    if (!canEdit || order.status !== 'DRAFT') {
      return;
    }
    if (autoStartedRef.current === order.id) {
      return;
    }
    autoStartedRef.current = order.id;
    startNegotiation.mutate(
      {
        status: 'NEGOTIATION',
        comment: 'Negociación iniciada al abrir el expediente.',
      },
      {
        onSuccess: () => {
          setAutoStartFailed(false);
          toast.success('Pedido en negociación.');
        },
        onError: (error) => {
          setAutoStartFailed(true);
          toast.error(getOrderErrorMessage(error, 'No se pudo iniciar la negociación.'));
        },
      }
    );
  }, [canEdit, order.id, order.status, startNegotiation]);

  const steps = buildOrderProgressSteps(effectiveStage, order.statusHistory);
  const activity = buildOrderActivity(order.statusHistory);
  const showStatusActions =
    !isArchived &&
    ((autoStartFailed && order.status === 'DRAFT') ||
      effectiveStage === 'PICKING' ||
      effectiveStage === 'DISPATCHED' ||
      effectiveStage === 'IN_TRANSIT' ||
      effectiveStage === 'DELIVERED' ||
      effectiveStage === 'CANCELLED');

  const handleSave = () => {
    negotiation.saveDraft();
    if (negotiation.completion.ready) {
      toast.success('Cambios guardados. El pedido está listo para reservar.');
    } else {
      toast.success('Borrador guardado. Aún faltan datos para reservar.');
    }
  };

  const openRegisterPayment = () => {
    setEditingPayment(null);
    setPaymentSheetOpen(true);
  };

  const openEditPayment = (payment: OrderPayment) => {
    setEditingPayment(payment);
    setPaymentSheetOpen(true);
  };

  const handleSavePayment = (input: OrderPaymentInput) => {
    workflow.savePayment(input, editingPayment?.id);
    setPaymentSheetOpen(false);
    setEditingPayment(null);
    toast.success(editingPayment ? 'Abono actualizado.' : 'Abono registrado.');
  };

  const handleDeletePayment = (payment: OrderPayment) => {
    workflow.removePayment(payment.id);
    setPaymentSheetOpen(false);
    setEditingPayment(null);
    toast.success('Abono eliminado.');
  };

  const handleSubmitPreparation = (request: PreparationRequest) => {
    workflow.submitPreparation(request);
    setPreparationSheetOpen(false);
    toast.success('Solicitud enviada. El pedido pasa a procesamiento de pago.');
  };

  return (
    <div className="space-y-4">
      <nav className="flex items-center gap-1.5 text-xs text-gray-400 dark:text-slate-500">
        <Link href="/" className="transition-colors hover:text-gray-600 dark:hover:text-slate-300">
          Inicio
        </Link>
        <span aria-hidden="true">›</span>
        <Link
          href="/operations/orders"
          className="transition-colors hover:text-gray-600 dark:hover:text-slate-300"
        >
          Pedidos
        </Link>
        <span aria-hidden="true">›</span>
        <span className="font-medium text-gray-600 dark:text-slate-300">#{order.number}</span>
      </nav>

      <OrderDetailHeader order={order} stage={effectiveStage} />
      <OrderProgressPanel steps={steps} />

      {isArchived && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          <Archive className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Este pedido está archivado. Restáuralo desde el listado para volver a
            operarlo.
          </p>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <OrderManagementPanel
          order={order}
          form={negotiation.form}
          completion={negotiation.completion}
          canEdit={canEdit}
          workflowStage={reservedStage}
          payments={workflow.payments}
          onRegisterPayment={openRegisterPayment}
          onEditPayment={openEditPayment}
        />
        <OrderSummarySidebar
          order={order}
          values={negotiation.values}
          completion={negotiation.completion}
          canEdit={canEdit}
          isDirty={negotiation.isDirty}
          isSaving={false}
          workflowStage={reservedStage}
          payments={workflow.payments}
          preparation={workflow.preparation}
          onSave={handleSave}
          onReserved={() => negotiation.saveDraft()}
          onRequestPreparation={() => setPreparationSheetOpen(true)}
        />
      </div>

      {showStatusActions && <OrderStatusActions order={order} />}

      <OrderActivityBar activity={activity} />

      <OrderPaymentSheet
        order={order}
        payment={editingPayment}
        open={paymentSheetOpen}
        onOpenChange={(open) => {
          setPaymentSheetOpen(open);
          if (!open) {
            setEditingPayment(null);
          }
        }}
        onSave={handleSavePayment}
        onDelete={handleDeletePayment}
      />

      <OrderPreparationRequestSheet
        order={order}
        values={negotiation.values}
        payments={workflow.payments}
        preparation={workflow.preparation}
        open={preparationSheetOpen}
        onOpenChange={setPreparationSheetOpen}
        onSubmit={handleSubmitPreparation}
      />
    </div>
  );
}

export function OrderDetailPage({ orderId }: Props) {
  const orderQuery = useOrder(orderId);

  if (orderQuery.isLoading) {
    return <DetailSkeleton />;
  }

  if (orderQuery.isError || !orderQuery.data) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-gray-200 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
        <p className="text-sm text-gray-600 dark:text-slate-300">
          {getOrderErrorMessage(orderQuery.error, 'No se pudo cargar el pedido.')}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button variant="outline" onClick={() => void orderQuery.refetch()} className="gap-2">
            <RotateCw className="h-4 w-4" />
            Reintentar
          </Button>
          <Button asChild variant="ghost" className="gap-2">
            <Link href="/operations/orders">
              <ArrowLeft className="h-4 w-4" />
              Volver a pedidos
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return <OrderDetailContent order={orderQuery.data} />;
}
