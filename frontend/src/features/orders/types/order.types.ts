// frontend/src/features/orders/types/order.types.ts

import type { StockStatus } from './product.types';

export type OrderStatus =
  | 'DRAFT'                    // Borrador
  | 'RESERVED'                 // Reservado
  | 'IN_PROGRESS'              // En proceso
  | 'DELIVERED'                // Entregado
  | 'PAYMENT_PENDING'          // Pendiente de aprobación de pago
  | 'PREPARING'                // En preparación
  | 'IN_TRANSFER'              // Transferencia
  | 'READY_TO_SHIP'            // Listo para despacho
  | 'IN_ROUTE'                 // En ruta
  | 'WITH_ISSUE';              // Con novedad

export type OrderTabFilter =
  | 'ALL'
  | 'DRAFT'
  | 'RESERVED'
  | 'IN_PROGRESS'
  | 'DELIVERED'
  | 'WITH_ISSUE';

export interface OrderStatusMeta {
  label: string;
  color: 'gray' | 'blue' | 'yellow' | 'orange' | 'green' | 'red' | 'purple';
  tab: OrderTabFilter;
}

export const ORDER_STATUS_META: Record<OrderStatus, OrderStatusMeta> = {
  DRAFT:            { label: 'Borrador',                   color: 'gray',   tab: 'DRAFT' },
  RESERVED:         { label: 'Reservado',                   color: 'blue',   tab: 'RESERVED' },
  PAYMENT_PENDING:  { label: 'Pendiente de aprobación de pago', color: 'blue', tab: 'IN_PROGRESS' },
  PREPARING:        { label: 'En preparación',              color: 'yellow', tab: 'IN_PROGRESS' },
  IN_TRANSFER:      { label: 'Transferencia',               color: 'yellow', tab: 'IN_PROGRESS' },
  READY_TO_SHIP:    { label: 'Listo para despacho',         color: 'blue',   tab: 'IN_PROGRESS' },
  IN_ROUTE:         { label: 'En ruta',                     color: 'blue',   tab: 'IN_PROGRESS' },
  DELIVERED:        { label: 'Entregado',                   color: 'green',  tab: 'DELIVERED' },
  WITH_ISSUE:       { label: 'Con novedad',                 color: 'red',    tab: 'WITH_ISSUE' },
  IN_PROGRESS:      { label: 'En proceso',                  color: 'blue',   tab: 'IN_PROGRESS' },
};

export interface OrderTabMeta {
  id: OrderTabFilter;
  label: string;
  isAlert?: boolean;
}

export const ORDER_TABS: OrderTabMeta[] = [
  { id: 'ALL', label: 'Todos' },
  { id: 'DRAFT', label: 'Borradores' },
  { id: 'RESERVED', label: 'Reservados' },
  { id: 'IN_PROGRESS', label: 'En proceso' },
  { id: 'DELIVERED', label: 'Entregados' },
  { id: 'WITH_ISSUE', label: 'Con novedad', isAlert: true },
];

export interface OrderCustomer {
  id: string;
  name: string;
  ruc: string;
  email?: string;
  contactName?: string;
  phone?: string;
  linkedToKommo?: boolean;
  address?: string;
  city?: string;
}

export interface OrderLead {
  id: string;
  code: string;           // #8421
  name: string;           // Venta mobiliario oficina
  stage: 'Negociación' | 'Cotización' | 'Propuesta' | 'Ganada' | 'Perdida';
  total: number;
  responsibleInitials: string;
  responsibleName: string;
  status: 'SELECTED' | 'AVAILABLE' | 'IN_ATTENTION';
}

export interface OrderItem {
  id: string;
  productSku: string;       // ALT-P-1042
  productName: string;      // Silla Sandy
  productLine: string;      // Sillines Tapizadas
  variantSku: string;       // 095-B
  variantName: string;      // Negro
  variantDescription?: string; // Descripción de la variante
  variantStockStatus: StockStatus;
  variantStockLabel?: string;
  quantity: number;
  gye: number;              // stock Guayaquil
  uio: number;              // stock Quito
  price: number;
  discount: number;         // porcentaje
  subtotal: number;
}

export interface Order {
  id: string;               // #PED-1057
  customer: OrderCustomer;
  date: string;             // ISO
  dateLabel: string;        // "Hoy 18:35"
  total: number;
  status: OrderStatus;
  statusDetail?: string;    // texto adicional mostrado en el badge
}

export interface DeliveryInfo {
  modality: 'HOME_DELIVERY' | 'STORE_PICKUP' | 'TO_BE_ARRANGED';
  address: string;
  city: string;
  sector: string;
  contactName: string;
  contactPhone: string;
  preferredDate: string;
  preferredTimeFrom: string;
  preferredTimeTo: string;
  notes: string;
}

export interface OrderTotals {
  subtotal: number;
  discount: number;
  base: number;
  iva: number;
  total: number;
}

export type OrderProgressState = 'done' | 'active' | 'pending';

export interface OrderProgressStep {
  id: string;
  label: string;
  caption: string;
  state: OrderProgressState;
}

export type OrderActivityTone = 'blue' | 'green' | 'gray' | 'amber' | 'red';

export interface OrderActivityEvent {
  id: string;
  time: string;
  description: string;
  actor?: string;
  tone: OrderActivityTone;
}

export type OrderStockTone = 'blue' | 'neutral' | 'amber';

export interface OrderDetailItem extends OrderItem {
  gyeTone: OrderStockTone;
  uioTone: OrderStockTone;
}

export interface OrderPaymentReceipt {
  fileName: string;
  bank: string;
  amount: number;
}

export interface OrderPaymentInfo {
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  statusLabel: string;
  description: string;
  receipt: OrderPaymentReceipt;
}

export interface OrderWarehouseReservation {
  id: 'GYE' | 'UIO';
  city: string;
  label: string;
  badgeLabel: string;
  badgeTone: 'neutral' | 'amber';
  detail: string;
}

export interface OrderTransferInfo {
  from: string;
  to: string;
  itemLabel: string;
  reference: string;
  status: string;
}

export interface OrderLogisticsInfo {
  statusLabel: string;
  warehouses: OrderWarehouseReservation[];
  transfer: OrderTransferInfo;
  note: string;
}

export interface OrderIncident {
  id: string;
  title: string;
  description?: string;
  date?: string;
}

export interface OrderDetail extends Order {
  createdLabel: string;
  responsibleName: string;
  channel: string;
  lead: OrderLead;
  progress: OrderProgressStep[];
  activity: OrderActivityEvent[];
  items: OrderDetailItem[];
  delivery: DeliveryInfo;
  totals: OrderTotals;
  payment: OrderPaymentInfo;
  logistics: OrderLogisticsInfo;
  incidents: OrderIncident[];
}