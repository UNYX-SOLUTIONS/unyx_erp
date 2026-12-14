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
  localProductId?: string | null;
  localVariantId?: string | null;
  localProductSku?: string | null;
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

export interface AltosaKommoLeadSearchItem {
  id: number;
  code: string;
  name: string | null;
  price: number | null;
  statusId: number | null;
  pipelineId: number | null;
  responsibleUserId: number | null;
  updatedAt: string | null;
}

export interface AltosaKommoLeadSearchResult {
  items: AltosaKommoLeadSearchItem[];
}

export interface AltosaKommoContact {
  id: number;
  name: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  email: string | null;
  isMain: boolean;
}

export interface AltosaKommoContactResult {
  items: AltosaKommoContact[];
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
