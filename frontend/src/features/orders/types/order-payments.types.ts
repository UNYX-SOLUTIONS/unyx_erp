// frontend/src/features/orders/types/order-payments.types.ts

import type { OrderDeliveryModality } from './order-negotiation.types';

export type OrderPaymentMethod =
  | 'TRANSFERENCIA'
  | 'DEPOSITO'
  | 'EFECTIVO'
  | 'TARJETA'
  | 'CHEQUE';

export type OrderPaymentStatus = 'REGISTERED' | 'PENDING_VALIDATION' | 'VALIDATED';

export interface OrderPayment {
  id: string;
  number: number;
  amount: number;
  date: string;
  method: OrderPaymentMethod | '';
  reference: string;
  notes: string;
  fileName: string | null;
  fileSize: number | null;
  fileType: string | null;
  previewDataUrl: string | null;
  status: OrderPaymentStatus;
  createdAt: string;
}

export interface OrderPaymentInput {
  amount: number;
  date: string;
  method: OrderPaymentMethod;
  reference: string;
  notes: string;
  fileName: string | null;
  fileSize: number | null;
  fileType: string | null;
  previewDataUrl: string | null;
}

export type PreparationModality = 'FULL' | 'PARTIAL';

export interface PreparationRequestItem {
  itemId: string;
  productName: string;
  variantSku: string;
  reservedQuantity: number;
  requestedQuantity: number;
  unitPrice: number;
}

export interface PreparationRequest {
  modality: PreparationModality;
  items: PreparationRequestItem[];
  deliveryDate: string;
  deliveryModality: OrderDeliveryModality;
  deliveryCity: string;
  deliveryWindow: string;
  toBeArranged: boolean;
  notes: string;
  submittedAt: string;
}

export type ReservedWorkflowStage = 'RESERVED' | 'PAYMENT_PROCESSING';

export interface OrderReservedWorkflowState {
  stage: ReservedWorkflowStage;
  payments: OrderPayment[];
  preparation: PreparationRequest | null;
}
