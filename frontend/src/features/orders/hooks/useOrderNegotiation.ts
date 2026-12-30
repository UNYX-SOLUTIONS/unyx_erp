// frontend/src/features/orders/hooks/useOrderNegotiation.ts

'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useForm, type UseFormReturn } from 'react-hook-form';
import type { OrderDetailDto } from '../types/order-api.types';
import type {
  NegotiationCompletion,
  OrderNegotiationValues,
} from '../types/order-negotiation.types';
import {
  buildNegotiationDefaults,
  clearNegotiationDraft,
  getNegotiationCompletion,
  mergeNegotiationDraft,
  readNegotiationDraft,
  writeNegotiationDraft,
} from '../utils/order-negotiation';

interface UseOrderNegotiationResult {
  form: UseFormReturn<OrderNegotiationValues>;
  values: OrderNegotiationValues;
  completion: NegotiationCompletion;
  isDirty: boolean;
  saveDraft: () => OrderNegotiationValues;
  clearDraft: () => void;
}

export function useOrderNegotiation(order: OrderDetailDto): UseOrderNegotiationResult {
  const initializedOrderRef = useRef<string | null>(null);
  const form = useForm<OrderNegotiationValues>({
    defaultValues: buildNegotiationDefaults(order),
    mode: 'onChange',
  });

  useEffect(() => {
    if (initializedOrderRef.current === order.number) {
      return;
    }
    initializedOrderRef.current = order.number;

    const defaults = buildNegotiationDefaults(order);
    const draft = readNegotiationDraft(order.number);
    form.reset(draft ? mergeNegotiationDraft(defaults, draft) : defaults);
  }, [form, order]);

  const values = form.watch();
  const isQuotationStage = order.status === 'NEGOTIATION';
  const completion = useMemo(
    () =>
      getNegotiationCompletion(values, {
        requireDelivery: !isQuotationStage,
      }),
    [isQuotationStage, values]
  );

  const saveDraft = () => {
    const current = form.getValues();
    writeNegotiationDraft(order.number, current);
    form.reset(current);
    return current;
  };

  const clearDraft = () => {
    clearNegotiationDraft(order.number);
  };

  return {
    form,
    values,
    completion,
    isDirty: form.formState.isDirty,
    saveDraft,
    clearDraft,
  };
}
