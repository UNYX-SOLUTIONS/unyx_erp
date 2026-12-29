// frontend/src/features/orders/hooks/useOrderReservedWorkflow.ts

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/utils';
import * as ordersApi from '../api/orders-api';
import type { OrderDetailDto, OrderPaymentRecordDto } from '../types/order-api.types';
import type {
  OrderPayment,
  OrderPaymentInput,
  OrderReservedWorkflowState,
  PreparationAuthorization,
  PreparationAuthorizationInput,
  PreparationRequest,
} from '../types/order-payments.types';
import { getNextPaymentNumber } from '../utils/order-payments';
import {
  emptyReservedWorkflow,
  readReservedWorkflow,
  writeReservedWorkflow,
} from '../utils/order-reserved-workflow';
import { ORDER_QUERY_KEYS } from './useOrders';

function createPaymentId(): string {
  return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createAuthorizationId(): string {
  return `auth-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function mergeServerPayments(
  serverPayments: OrderPaymentRecordDto[],
  localPayments: OrderPayment[]
): OrderPayment[] {
  const localById = new Map(localPayments.map((payment) => [payment.id, payment]));
  return serverPayments.map((payment) => ({
    ...payment,
    previewDataUrl: localById.get(payment.id)?.previewDataUrl ?? null,
  }));
}

export function useOrderReservedWorkflow(order: OrderDetailDto) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<OrderReservedWorkflowState>(emptyReservedWorkflow);
  const stateRef = useRef<OrderReservedWorkflowState>(emptyReservedWorkflow());
  const initializedOrderRef = useRef<string | null>(null);
  const migratedLocalOrderRef = useRef<string | null>(null);

  const syncPaymentsToServer = useCallback(
    async (payments: OrderPayment[]) => {
      try {
        const updated = await ordersApi.updateOrderPayments(order.id, payments);
        queryClient.setQueryData(ORDER_QUERY_KEYS.detail(updated.id), updated);
        queryClient.setQueryData(ORDER_QUERY_KEYS.detail(updated.number), updated);
        void queryClient.invalidateQueries({ queryKey: ORDER_QUERY_KEYS.all });
      } catch (error) {
        toast.error(
          getApiErrorMessage(error, 'No se pudieron guardar los abonos en el servidor.')
        );
      }
    },
    [order.id, queryClient]
  );

  useEffect(() => {
    if (initializedOrderRef.current === order.id) {
      return;
    }
    initializedOrderRef.current = order.id;

    const local = readReservedWorkflow(order.number);
    const serverPayments = order.payments ?? [];
    const hasServerPayments = serverPayments.length > 0;
    const payments = hasServerPayments
      ? mergeServerPayments(serverPayments, local.payments)
      : local.payments;

    const hydrated: OrderReservedWorkflowState = {
      ...local,
      orderNumber: order.number,
      customerName: order.customer.name,
      payments,
    };

    stateRef.current = hydrated;
    setState(hydrated);
    writeReservedWorkflow(order.number, hydrated);

    if (
      !hasServerPayments &&
      local.payments.length > 0 &&
      !order.archivedAt &&
      order.status !== 'CANCELLED' &&
      migratedLocalOrderRef.current !== order.id
    ) {
      migratedLocalOrderRef.current = order.id;
      void syncPaymentsToServer(local.payments);
    }
  }, [
    order.archivedAt,
    order.customer.name,
    order.id,
    order.number,
    order.payments,
    order.status,
    syncPaymentsToServer,
  ]);

  const persist = (
    updater: (current: OrderReservedWorkflowState) => OrderReservedWorkflowState,
    options?: { syncPayments?: boolean }
  ) => {
    const next = updater(stateRef.current);
    stateRef.current = next;
    setState(next);
    writeReservedWorkflow(order.number, next);
    if (options?.syncPayments) {
      void syncPaymentsToServer(next.payments);
    }
  };

  const savePayment = (input: OrderPaymentInput, paymentId?: string) => {
    persist(
      (current) => {
        const existing = paymentId
          ? current.payments.find((payment) => payment.id === paymentId)
          : undefined;
        const now = new Date().toISOString();
        const payment: OrderPayment = {
          id: existing?.id ?? createPaymentId(),
          number: existing?.number ?? getNextPaymentNumber(current.payments),
          amount: input.amount,
          date: input.date,
          method: input.method,
          reference: input.reference,
          notes: input.notes,
          fileName: input.fileName,
          fileSize: input.fileSize,
          fileType: input.fileType,
          previewDataUrl: input.previewDataUrl,
          status:
            existing?.status ??
            (current.stage === 'RESERVED' ? 'REGISTERED' : 'PENDING_VALIDATION'),
          rejectionReason: existing?.rejectionReason ?? null,
          rejectedAt: existing?.rejectedAt ?? null,
          rejectedBy: existing?.rejectedBy ?? null,
          correctionReason: existing?.correctionReason ?? null,
          createdAt: existing?.createdAt ?? now,
        };

        return {
          ...current,
          payments: existing
            ? current.payments.map((item) => (item.id === existing.id ? payment : item))
            : [...current.payments, payment],
        };
      },
      { syncPayments: true }
    );
  };

  const removePayment = (paymentId: string) => {
    persist(
      (current) => ({
        ...current,
        payments: current.payments.filter((payment) => payment.id !== paymentId),
      }),
      { syncPayments: true }
    );
  };

  const validatePayment = (paymentId: string, input: OrderPaymentInput) => {
    persist(
      (current) => ({
        ...current,
        payments: current.payments.map((payment) =>
          payment.id === paymentId
            ? {
                ...payment,
                ...input,
                status: 'VALIDATED',
                rejectionReason: null,
                rejectedAt: null,
                rejectedBy: null,
                correctionReason: null,
              }
            : payment
        ),
      }),
      { syncPayments: true }
    );
  };

  const rejectPayment = (
    paymentId: string,
    input: OrderPaymentInput,
    reason: string
  ) => {
    const now = new Date().toISOString();
    persist(
      (current) => ({
        ...current,
        payments: current.payments.map((payment) =>
          payment.id === paymentId
            ? {
                ...payment,
                ...input,
                status: 'REJECTED',
                rejectionReason: reason,
                rejectedAt: now,
                rejectedBy: 'Gerencia',
                correctionReason: null,
              }
            : payment
        ),
      }),
      { syncPayments: true }
    );
  };

  const resubmitPayment = (
    paymentId: string,
    input: OrderPaymentInput,
    correctionReason: string
  ) => {
    persist(
      (current) => ({
        ...current,
        payments: current.payments.map((payment) =>
          payment.id === paymentId
            ? {
                ...payment,
                ...input,
                status: 'PENDING_VALIDATION',
                correctionReason,
              }
            : payment
        ),
      }),
      { syncPayments: true }
    );
  };

  const submitPreparation = (request: PreparationRequest) => {
    persist(
      (current) => ({
        ...current,
        stage: 'PAYMENT_PROCESSING',
        preparation: request,
        payments: current.payments.map((payment) =>
          payment.status === 'REGISTERED'
            ? { ...payment, status: 'PENDING_VALIDATION' }
            : payment
        ),
      }),
      { syncPayments: true }
    );
  };

  const authorizePreparation = (input: PreparationAuthorizationInput) => {
    persist((current) => {
      const authorization: PreparationAuthorization = {
        id: createAuthorizationId(),
        number: current.authorizations.length + 1,
        modality: input.modality,
        items: input.items,
        authorizedUnits: input.authorizedUnits,
        authorizedValue: input.authorizedValue,
        invoicing: input.invoicing,
        notes: input.notes,
        paymentModality: input.paymentModality,
        deliveryDate: input.deliveryDate,
        deliveryModality: input.deliveryModality,
        deliveryCity: input.deliveryCity,
        deliveryWindow: input.deliveryWindow,
        toBeArranged: input.toBeArranged,
        authorizedAt: new Date().toISOString(),
        authorizedBy: 'Gerencia',
      };
      return {
        ...current,
        stage: 'PREPARATION',
        authorizations: [...current.authorizations, authorization],
      };
    });
  };

  return {
    stage: state.stage,
    payments: state.payments,
    preparation: state.preparation,
    authorizations: state.authorizations,
    savePayment,
    removePayment,
    validatePayment,
    rejectPayment,
    resubmitPayment,
    submitPreparation,
    authorizePreparation,
  };
}
