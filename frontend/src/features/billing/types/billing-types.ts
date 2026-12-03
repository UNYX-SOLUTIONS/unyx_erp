export type SubscriptionInvoiceStatus = 'OPEN' | 'PAID' | 'VOID' | 'OVERDUE';
export type SubscriptionStatus =
  | 'TRIALING'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'PAUSED'
  | 'CANCELED';

export interface CompanySubscription {
  id: string;
  companyId: string;
  status: SubscriptionStatus;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  trialEndsAt: string | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: string | null;
  provider: string;
  externalCustomerId: string | null;
  externalSubscriptionId: string | null;
  dunningStage: number;
  lastPaymentAt: string | null;
  graceUntil: string | null;
  plan: {
    id: string;
    code: string;
    name: string;
    priceMonthly: number;
    currency: string;
  } | null;
}

export interface SubscriptionInvoice {
  id: string;
  companyId: string;
  planId: string | null;
  number: string;
  status: SubscriptionInvoiceStatus;
  currency: string;
  amount: number;
  taxAmount: number;
  total: number;
  periodStart: string;
  periodEnd: string;
  dueAt: string | null;
  paidAt: string | null;
  notes: string | null;
  createdAt: string;
}

export interface InvoiceListParams {
  page?: number;
  limit?: number;
}

export interface CreateInvoicePayload {
  periodStart: string;
  periodEnd: string;
  dueAt?: string | null;
  amount?: number;
  taxAmount?: number;
  notes?: string | null;
}

export interface UpdateInvoicePayload {
  status?: SubscriptionInvoiceStatus;
  dueAt?: string | null;
  paidAt?: string | null;
  notes?: string | null;
}
