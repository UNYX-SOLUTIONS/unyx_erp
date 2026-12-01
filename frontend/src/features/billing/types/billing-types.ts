export type SubscriptionInvoiceStatus = 'OPEN' | 'PAID' | 'VOID' | 'OVERDUE';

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
