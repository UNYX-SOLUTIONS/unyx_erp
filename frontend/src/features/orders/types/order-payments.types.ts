// frontend/src/features/orders/types/order-payments.types.ts

import type { OrderDeliveryModality } from './order-negotiation.types';

export type OrderPaymentMethod =
  | 'TRANSFERENCIA'
  | 'DEPOSITO'
  | 'EFECTIVO'
  | 'TARJETA'
  | 'CHEQUE';

export type OrderPaymentStatus =
  | 'REGISTERED'
  | 'PENDING_VALIDATION'
  | 'VALIDATED'
  | 'REJECTED';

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
  rejectionReason: string | null;
  rejectedAt: string | null;
  rejectedBy: string | null;
  correctionReason: string | null;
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

export type InvoicingMode = 'ORDER' | 'AUTHORIZED_ITEMS' | 'LATER';

export interface PreparationAuthorizationItem {
  itemId: string;
  productName: string;
  variantSku: string;
  reservedQuantity: number;
  authorizedQuantity: number;
  unitPrice: number;
}

export interface PreparationAuthorization {
  id: string;
  number: number;
  modality: PreparationModality;
  items: PreparationAuthorizationItem[];
  authorizedUnits: number;
  authorizedValue: number;
  invoicing: InvoicingMode;
  notes: string;
  paymentModality: string;
  deliveryDate: string;
  deliveryModality: OrderDeliveryModality;
  deliveryCity: string;
  deliveryWindow: string;
  toBeArranged: boolean;
  authorizedAt: string;
  authorizedBy: string;
}

export interface PreparationAuthorizationInput {
  modality: PreparationModality;
  items: PreparationAuthorizationItem[];
  authorizedUnits: number;
  authorizedValue: number;
  invoicing: InvoicingMode;
  notes: string;
  paymentModality: string;
  deliveryDate: string;
  deliveryModality: OrderDeliveryModality;
  deliveryCity: string;
  deliveryWindow: string;
  toBeArranged: boolean;
}

export type ReservedWorkflowStage = 'RESERVED' | 'PAYMENT_PROCESSING' | 'PREPARATION';

export interface OrderReservedWorkflowState {
  stage: ReservedWorkflowStage;
  orderNumber: string;
  customerName: string;
  payments: OrderPayment[];
  preparation: PreparationRequest | null;
  authorizations: PreparationAuthorization[];
}
