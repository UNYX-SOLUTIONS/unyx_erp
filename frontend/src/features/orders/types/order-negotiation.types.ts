// frontend/src/features/orders/types/order-negotiation.types.ts

import type { OrderDeliveryDto } from './order-api.types';

export type OrderDeliveryModality = OrderDeliveryDto['modality'];
export type BillingIdType = 'RUC' | 'CEDULA' | 'PASAPORTE' | 'CONSUMIDOR_FINAL';
export type PaymentModality =
  | 'ANTICIPO_SALDO'
  | 'CONTADO'
  | 'TARJETA_CREDITO'
  | 'CREDITO'
  | 'POR_DEFINIR';
export type PaymentMethod = 'TRANSFERENCIA' | 'EFECTIVO' | 'TARJETA' | 'CHEQUE' | 'POR_DEFINIR';
export type AdvanceType = 'PERCENTAGE' | 'AMOUNT';

export interface BillingInfo {
  idType: BillingIdType | '';
  idNumber: string;
  legalName: string;
  email: string;
  address: string;
}

export interface DeliveryInfo {
  modality: OrderDeliveryModality;
  city: string;
  address: string;
  sector: string;
  contactName: string;
  contactPhone: string;
  preferredDate: string;
  preferredTimeFrom: string;
  preferredTimeTo: string;
  notes: string;
}

export interface EconomicInfo {
  paymentModality: PaymentModality | '';
  paymentMethod: PaymentMethod | '';
  advanceType: AdvanceType;
  advanceValue: number;
  notes: string;
}

export interface OrderNegotiationValues {
  billing: BillingInfo;
  delivery: DeliveryInfo;
  economic: EconomicInfo;
}

export type NegotiationSectionStatus = 'completed' | 'active' | 'pending';

export interface NegotiationCompletion {
  billing: boolean;
  delivery: boolean;
  economic: boolean;
  ready: boolean;
}
