import type { OrderDeliveryModality, OrderStatus, Prisma } from '@prisma/client';
import type { z } from 'zod';
import type { PaginationMeta } from '../../../utils/pagination';
import type {
  archiveOrderSchema,
  createOrderSchema,
  listOrdersQuerySchema,
  updateOrderItemsSchema,
  updateOrderPaymentsSchema,
  updateOrderStatusSchema,
} from '../dto/orders.dto';

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
export type UpdateOrderPaymentsInput = z.infer<typeof updateOrderPaymentsSchema>;
export type UpdateOrderItemsInput = z.infer<typeof updateOrderItemsSchema>;
export type ArchiveOrderInput = z.infer<typeof archiveOrderSchema>;

export type OrderPaymentMethodDto =
  | 'TRANSFERENCIA'
  | 'DEPOSITO'
  | 'EFECTIVO'
  | 'TARJETA'
  | 'CHEQUE'
  | '';

export type OrderPaymentStatusDto =
  | 'REGISTERED'
  | 'PENDING_VALIDATION'
  | 'VALIDATED'
  | 'REJECTED';

export interface OrderPaymentRecordDto {
  id: string;
  number: number;
  amount: number;
  date: string;
  method: OrderPaymentMethodDto;
  reference: string;
  notes: string;
  fileName: string | null;
  fileSize: number | null;
  fileType: string | null;
  status: OrderPaymentStatusDto;
  rejectionReason: string | null;
  rejectedAt: string | null;
  rejectedBy: string | null;
  correctionReason: string | null;
  createdAt: string;
}

export interface OrderPaymentsSummaryDto {
  count: number;
  total: number;
  approvedCount: number;
  approvedTotal: number;
  hasRegisteredPayments: boolean;
}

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

export interface OrderLeadDto {
  id: string;
  code: string | null;
  name: string | null;
  stage: string | null;
}

export interface OrderDeliveryDto {
  modality: OrderDeliveryModality;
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
  metadata: Prisma.JsonValue | null;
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

export interface OrderListResult {
  items: OrderSummaryDto[];
  meta: PaginationMeta;
}
