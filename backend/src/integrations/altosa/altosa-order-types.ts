export type AltosaOrderValidationStatus =
  | 'OK'
  | 'NOT_FOUND'
  | 'INACTIVE'
  | 'NO_PRICE'
  | 'AMBIGUOUS_SKU';

export interface AltosaOrderValidationItemInput {
  sku: string;
  quantity: number;
}

export interface AltosaOrderValidationItem {
  sku: string;
  requestedQuantity: number;
  status: AltosaOrderValidationStatus;
  found: boolean;
  active: boolean;
  productId: number | null;
  variantId: number | null;
  productName: string | null;
  variantName: string | null;
  productLine: string | null;
  imageUrl: string | null;
  unitPrice: number | null;
  taxRate: number;
  priceWithIva: number | null;
  stock: number | null;
}

export interface AltosaOrderValidationResult {
  items: AltosaOrderValidationItem[];
}

export interface AltosaKommoLead {
  id: number;
  name: string | null;
  statusId: number | null;
  pipelineId: number | null;
  responsibleUserId: number | null;
  updatedAt: string | null;
}

export interface AltosaKommoLeadStatusInput {
  status: string;
  orderNumber: string;
  comment?: string;
}

export interface AltosaKommoLeadNotification {
  leadId: number;
  noted: boolean;
  noteId: string | null;
}
