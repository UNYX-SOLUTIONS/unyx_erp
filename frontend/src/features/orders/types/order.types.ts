// frontend/src/features/orders/types/order.types.ts

export type OrderStatus =
  | 'DRAFT'
  | 'NEGOTIATION'
  | 'RESERVED'
  | 'PICKING'
  | 'DISPATCHED'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'CANCELLED';

export type OrderTabFilter =
  | 'ALL'
  | 'DRAFT'
  | 'NEGOTIATION'
  | 'RESERVED'
  | 'IN_PROGRESS'
  | 'DELIVERED'
  | 'CANCELLED';

export interface OrderStatusMeta {
  label: string;
  color: 'gray' | 'blue' | 'yellow' | 'orange' | 'green' | 'red' | 'purple';
  tab: OrderTabFilter;
}

export const ORDER_STATUS_META: Record<OrderStatus, OrderStatusMeta> = {
  DRAFT: { label: 'Borrador', color: 'gray', tab: 'DRAFT' },
  NEGOTIATION: { label: 'En negociación', color: 'blue', tab: 'NEGOTIATION' },
  RESERVED: { label: 'Reservado', color: 'purple', tab: 'RESERVED' },
  PICKING: { label: 'En preparación', color: 'yellow', tab: 'IN_PROGRESS' },
  DISPATCHED: { label: 'Despachado', color: 'blue', tab: 'IN_PROGRESS' },
  IN_TRANSIT: { label: 'En ruta', color: 'blue', tab: 'IN_PROGRESS' },
  DELIVERED: { label: 'Entregado', color: 'green', tab: 'DELIVERED' },
  CANCELLED: { label: 'Cancelado', color: 'red', tab: 'CANCELLED' },
};

export interface OrderTabMeta {
  id: OrderTabFilter;
  label: string;
}

export const ORDER_TABS: OrderTabMeta[] = [
  { id: 'ALL', label: 'Todos' },
  { id: 'DRAFT', label: 'Borradores' },
  { id: 'NEGOTIATION', label: 'En negociación' },
  { id: 'RESERVED', label: 'Reservados' },
  { id: 'IN_PROGRESS', label: 'En proceso' },
  { id: 'DELIVERED', label: 'Entregados' },
  { id: 'CANCELLED', label: 'Cancelados' },
];

export const ORDER_TAB_STATUSES: Record<OrderTabFilter, OrderStatus[] | undefined> = {
  ALL: undefined,
  DRAFT: ['DRAFT'],
  NEGOTIATION: ['NEGOTIATION'],
  RESERVED: ['RESERVED'],
  IN_PROGRESS: ['PICKING', 'DISPATCHED', 'IN_TRANSIT'],
  DELIVERED: ['DELIVERED'],
  CANCELLED: ['CANCELLED'],
};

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

export const ORDER_PROGRESS_STEPS: Array<{
  status: OrderStatus;
  id: string;
  label: string;
  caption: string;
}> = [
  { status: 'DRAFT', id: 'draft', label: 'Borrador', caption: 'Creado' },
  { status: 'NEGOTIATION', id: 'negotiation', label: 'Negociación', caption: 'En curso' },
  { status: 'RESERVED', id: 'reserved', label: 'Reservado', caption: 'Stock validado' },
  { status: 'PICKING', id: 'picking', label: 'Preparación', caption: 'Picking' },
  { status: 'DISPATCHED', id: 'dispatched', label: 'Despacho', caption: 'Salida' },
  { status: 'IN_TRANSIT', id: 'transit', label: 'En ruta', caption: 'Logística' },
  { status: 'DELIVERED', id: 'delivered', label: 'Entregado', caption: 'Destino' },
];
