// frontend/src/features/orders/hooks/useOrderReservedWorkflow.ts

'use client';

import { useEffect, useRef, useState } from 'react';
import type { OrderDetailDto } from '../types/order-api.types';
import type {
  OrderPayment,
  OrderPaymentInput,
  OrderReservedWorkflowState,
  PreparationRequest,
} from '../types/order-payments.types';
import { getNextPaymentNumber } from '../utils/order-payments';
import {
  emptyReservedWorkflow,
  readReservedWorkflow,
  writeReservedWorkflow,
} from '../utils/order-reserved-workflow';

function createPaymentId(): string {
  return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function useOrderReservedWorkflow(order: OrderDetailDto) {
  const [state, setState] = useState<OrderReservedWorkflowState>(emptyReservedWorkflow);
  const initializedOrderRef = useRef<string | null>(null);

  useEffect(() => {
    if (initializedOrderRef.current === order.number) {
      return;
    }
    initializedOrderRef.current = order.number;
    setState(readReservedWorkflow(order.number));
  }, [order.number]);

  const savePayment = (input: OrderPaymentInput, paymentId?: string) => {
    setState((current) => {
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
          (current.stage === 'PAYMENT_PROCESSING' ? 'PENDING_VALIDATION' : 'REGISTERED'),
        createdAt: existing?.createdAt ?? now,
      };

      const next: OrderReservedWorkflowState = {
        ...current,
        payments: existing
          ? current.payments.map((item) => (item.id === existing.id ? payment : item))
          : [...current.payments, payment],
      };
      writeReservedWorkflow(order.number, next);
      return next;
    });
  };

  const removePayment = (paymentId: string) => {
    setState((current) => {
      const next: OrderReservedWorkflowState = {
        ...current,
        payments: current.payments.filter((payment) => payment.id !== paymentId),
      };
      writeReservedWorkflow(order.number, next);
      return next;
    });
  };

  const submitPreparation = (request: PreparationRequest) => {
    setState((current) => {
      const next: OrderReservedWorkflowState = {
        ...current,
        stage: 'PAYMENT_PROCESSING',
        preparation: request,
        payments: current.payments.map((payment) =>
          payment.status === 'REGISTERED'
            ? { ...payment, status: 'PENDING_VALIDATION' }
            : payment
        ),
      };
      writeReservedWorkflow(order.number, next);
      return next;
    });
  };

  return {
    stage: state.stage,
    payments: state.payments,
    preparation: state.preparation,
    savePayment,
    removePayment,
    submitPreparation,
  };
}
