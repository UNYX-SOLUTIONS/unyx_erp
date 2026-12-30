// frontend/src/features/orders/types/order-api.types.ts

import type { OrderStatus } from './order.types';

export interface OrderCustomerDto {
  id: string | null;
  name: string;
  taxId: string | null;
  email: string | null;
  phone: string | null;
  contactName: string | null;
  contactPhone: string | null;
}

export interface OrderContactDto {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  company: string | null;
  isMain: boolean;
}

export interface SelectedOrderContact {
  id: number;
  firstName: string;
  lastName: string;
  name: string;
  phone: string | null;
  email: string | null;
  company: string | null;
  isMain: boolean;
}

export interface OrderLeadDto {
  id: string;
  code: string | null;
  name: string | null;
  stage: string | null;
}

export interface OrderDeliveryDto {
  modality: 'HOME_DELIVERY' | 'STORE_PICKUP' | 'TO_BE_ARRANGED';
  address: string | null;
  city: string | null;
  sector: string | null;
  contactName: string | null;
  contactPhone: string | null;
  preferredDate: string | null;
  preferredTimeFrom: string | null;
  preferredTimeTo: string | null;
  notes: string | null;
}

export interface OrderTotalsDto {
  subtotal: number;
  discount: number;
  base: number;
  tax: number;
  total: number;
}

export interface OrderItemDto {
  id: string;
  altosaProductId: string | null;
  altosaVariantId: string | null;
  productSku: string;
  variantSku: string;
  productName: string;
  variantName: string | null;
  productLine: string | null;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  subtotal: number;
  total: number;
  notes: string | null;
  sortOrder: number;
}

export interface OrderStatusHistoryDto {
  id: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  changedById: string | null;
  changedByName: string | null;
  note: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface OrderPickingSummaryDto {
  id: string;
  code: string;
  status: 'PENDING' | 'ASSIGNED' | 'IN_PROGRESS' | 'IN_TRANSFER' | 'READY';
  authorizedUnits: number;
  preparedUnits: number;
  deliveryDate: string;
  toBeArranged: boolean;
  authorizedAt: string;
  responsibleName: string | null;
  warehouseCode: string | null;
}

export interface OrderTrackingSummaryDto {
  pickingOrdersCount: number;
  authorizedUnits: number;
  preparedUnits: number;
  progressPercent: number;
  pickingStatus: 'NONE' | 'PENDING' | 'ASSIGNED' | 'IN_PROGRESS' | 'IN_TRANSFER' | 'READY';
  pickingOrders: OrderPickingSummaryDto[];
}

export interface OrderPaymentsSummaryDto {
  count: number;
  total: number;
  approvedCount: number;
  approvedTotal: number;
  hasRegisteredPayments: boolean;
}

export interface OrderPaymentRecordDto {
  id: string;
  number: number;
  amount: number;
  date: string;
  method: 'TRANSFERENCIA' | 'DEPOSITO' | 'EFECTIVO' | 'TARJETA' | 'CHEQUE' | '';
  reference: string;
  notes: string;
  fileName: string | null;
  fileSize: number | null;
  fileType: string | null;
  status: 'REGISTERED' | 'PENDING_VALIDATION' | 'VALIDATED' | 'REJECTED';
  rejectionReason: string | null;
  rejectedAt: string | null;
  rejectedBy: string | null;
  correctionReason: string | null;
  createdAt: string;
}

export interface OrderSummaryDto {
  id: string;
  number: string;
  status: OrderStatus;
  channel: string;
  currency: string;
  customerId: string | null;
  customerName: string;
  customerTaxId: string | null;
  leadId: string;
  leadCode: string | null;
  leadName: string | null;
  responsibleId: string | null;
  responsibleName: string | null;
  itemCount: number;
  total: number;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
  tracking?: OrderTrackingSummaryDto;
  paymentsSummary?: OrderPaymentsSummaryDto;
}

export interface OrderDetailDto extends OrderSummaryDto {
  customer: OrderCustomerDto;
  contacts: OrderContactDto[];
  lead: OrderLeadDto;
  delivery: OrderDeliveryDto;
  items: OrderItemDto[];
  totals: OrderTotalsDto;
  statusHistory: OrderStatusHistoryDto[];
  payments?: OrderPaymentRecordDto[];
  notes: string | null;
  kommoSyncedAt: string | null;
  createdById: string | null;
}

export interface KommoLeadSearchItem {
  id: number;
  code: string;
  name: string | null;
  price: number | null;
  statusId: number | null;
  pipelineId: number | null;
  responsibleUserId: number | null;
  updatedAt: string | null;
}

export interface KommoLeadContact {
  id: number;
  name: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  email: string | null;
  isMain: boolean;
}

export interface OrderVariantWarehouseStock {
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  quantity: number;
  reserved: number;
  unavailable: number;
  available: number;
}

export interface OrderCatalogVariant {
  id: string;
  sku: string;
  name: string;
  price: number;
  taxRate: number;
  stock: number;
  imageUrl: string | null;
  warehouseStocks?: OrderVariantWarehouseStock[];
}

export interface OrderCatalogProduct {
  id: string;
  sku: string | null;
  name: string;
  productLine: string | null;
  variants: OrderCatalogVariant[];
}

export interface SelectedOrderItem {
  id: string;
  product: OrderCatalogProduct;
  variant: OrderCatalogVariant;
  quantity: number;
  originNote?: string;
}

export interface UpdateOrderStatusPayload {
  status: OrderStatus;
  comment?: string;
  acceptPriceChanges?: boolean;
}

export interface UpdateOrderItemsPayload {
  items: CreateOrderItemPayload[];
}

export interface OrderPriceChangeItem {
  itemId: string;
  sku: string;
  previousUnitPrice: number;
  unitPrice: number;
  previousTaxRate: number;
  taxRate: number;
}

export interface OrderPriceChangedDetails {
  items: OrderPriceChangeItem[];
  currentTotal: number;
  proposedTotal: number;
}

export interface OrderListParams {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
  from?: string;
  to?: string;
  archived?: boolean;
}

export interface ArchiveOrderPayload {
  archived: boolean;
}

export interface CreateOrderItemPayload {
  altosaProductId?: string;
  altosaVariantId?: string;
  productSku: string;
  variantSku: string;
  productName: string;
  variantName?: string;
  productLine?: string;
  imageUrl?: string;
  quantity: number;
  unitPrice: number;
  discountPercent?: number;
  taxRate?: number;
  notes?: string;
}

export interface CreateOrderPayload {
  lead: {
    id: string;
    code: string;
    name: string;
    stage?: string;
  };
  customer: {
    name: string;
    taxId?: string;
    email?: string;
    phone?: string;
    contactName?: string;
    contactPhone?: string;
  };
  contacts?: Array<{
    id: string;
    name: string;
    phone?: string;
    email?: string;
    company?: string;
    isMain?: boolean;
  }>;
  channel?: string;
  notes?: string;
  items: CreateOrderItemPayload[];
}

export interface OrderStatusSearchResponse {
  items: KommoLeadSearchItem[];
}

export interface OrderContactsResponse {
  items: KommoLeadContact[];
}
