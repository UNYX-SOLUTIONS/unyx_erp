// frontend/src/features/orders/hooks/useOrderReservedWorkflow.ts

'use client';

import { useEffect, useRef, useState } from 'react';
import type { OrderDetailDto } from '../types/order-api.types';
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

function createPaymentId(): string {
  return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createAuthorizationId(): string {
  return `auth-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function useOrderReservedWorkflow(order: OrderDetailDto) {
  const [state, setState] = useState<OrderReservedWorkflowState>(emptyReservedWorkflow);
  const initializedOrderRef = useRef<string | null>(null);

  useEffect(() => {
    if (initializedOrderRef.current === order.number) {
      return;
    }
    initializedOrderRef.current = order.number;
    setState({
      ...readReservedWorkflow(order.number),
      orderNumber: order.number,
      customerName: order.customer.name,
    });
  }, [order.number, order.customer.name]);

  const persist = (updater: (current: OrderReservedWorkflowState) => OrderReservedWorkflowState) => {
    setState((current) => {
      const next = updater(current);
      writeReservedWorkflow(order.number, next);
      return next;
    });
  };

  const savePayment = (input: OrderPaymentInput, paymentId?: string) => {
    persist((current) => {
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
    });
  };

  const removePayment = (paymentId: string) => {
    persist((current) => ({
      ...current,
      payments: current.payments.filter((payment) => payment.id !== paymentId),
    }));
  };

  const validatePayment = (paymentId: string, input: OrderPaymentInput) => {
    persist((current) => ({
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
    }));
  };

  const rejectPayment = (
    paymentId: string,
    input: OrderPaymentInput,
    reason: string
  ) => {
    const now = new Date().toISOString();
    persist((current) => ({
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
    }));
  };

  const resubmitPayment = (
    paymentId: string,
    input: OrderPaymentInput,
    correctionReason: string
  ) => {
    persist((current) => ({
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
    }));
  };

  const submitPreparation = (request: PreparationRequest) => {
    persist((current) => ({
      ...current,
      stage: 'PAYMENT_PROCESSING',
      preparation: request,
      payments: current.payments.map((payment) =>
        payment.status === 'REGISTERED'
          ? { ...payment, status: 'PENDING_VALIDATION' }
          : payment
      ),
    }));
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
