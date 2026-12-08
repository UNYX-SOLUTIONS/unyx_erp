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

export type OrderWorkflowStage = OrderStatus | 'PAYMENT_PROCESSING';

export type OrderTabFilter =
  | 'ALL'
  | 'DRAFT'
  | 'NEGOTIATION'
  | 'RESERVED'
  | 'IN_PROGRESS'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'ARCHIVED';

export type OrderStatusGroup = 'COMERCIAL' | 'BODEGA' | 'LOGÍSTICA' | 'FINALIZADO';

export interface OrderStatusMeta {
  label: string;
  color: 'gray' | 'blue' | 'yellow' | 'orange' | 'green' | 'red' | 'purple';
  tab: OrderTabFilter;
  group: OrderStatusGroup;
  progress?: number;
}

export const ORDER_STATUS_META: Record<OrderStatus, OrderStatusMeta> = {
  DRAFT: { label: 'Borrador', color: 'gray', tab: 'DRAFT', group: 'COMERCIAL' },
  NEGOTIATION: {
    label: 'En negociación',
    color: 'blue',
    tab: 'NEGOTIATION',
    group: 'COMERCIAL',
  },
  RESERVED: { label: 'Reservado', color: 'purple', tab: 'RESERVED', group: 'COMERCIAL' },
  PICKING: {
    label: 'En preparación',
    color: 'yellow',
    tab: 'IN_PROGRESS',
    group: 'BODEGA',
    progress: 60,
  },
  DISPATCHED: {
    label: 'Listo para despacho',
    color: 'blue',
    tab: 'IN_PROGRESS',
    group: 'BODEGA',
  },
  IN_TRANSIT: { label: 'En ruta', color: 'blue', tab: 'IN_PROGRESS', group: 'LOGÍSTICA' },
  DELIVERED: { label: 'Entregado', color: 'green', tab: 'DELIVERED', group: 'FINALIZADO' },
  CANCELLED: { label: 'Cancelado', color: 'red', tab: 'CANCELLED', group: 'FINALIZADO' },
};

export interface OrderTabMeta {
  id: OrderTabFilter;
  label: string;
  icon?: 'archive';
}

export const ORDER_TABS: OrderTabMeta[] = [
  { id: 'ALL', label: 'Todos' },
  { id: 'DRAFT', label: 'Borradores' },
  { id: 'NEGOTIATION', label: 'En negociación' },
  { id: 'RESERVED', label: 'Reservados' },
  { id: 'IN_PROGRESS', label: 'En proceso' },
  { id: 'DELIVERED', label: 'Entregados' },
  { id: 'CANCELLED', label: 'Cancelados' },
  { id: 'ARCHIVED', label: 'Archivados', icon: 'archive' },
];

export const ORDER_TAB_STATUSES: Record<OrderTabFilter, OrderStatus[] | undefined> = {
  ALL: undefined,
  DRAFT: ['DRAFT'],
  NEGOTIATION: ['NEGOTIATION'],
  RESERVED: ['RESERVED'],
  IN_PROGRESS: ['PICKING', 'DISPATCHED', 'IN_TRANSIT'],
  DELIVERED: ['DELIVERED'],
  CANCELLED: ['CANCELLED'],
  ARCHIVED: undefined,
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

export interface OrderProgressStepDefinition {
  status?: OrderStatus;
  kind: 'status' | 'payment';
  id: string;
  label: string;
  caption: string;
}

export const ORDER_PROGRESS_STEPS: OrderProgressStepDefinition[] = [
  { status: 'DRAFT', kind: 'status', id: 'draft', label: 'Borrador', caption: 'Creado' },
  {
    status: 'NEGOTIATION',
    kind: 'status',
    id: 'negotiation',
    label: 'Negociación',
    caption: 'En curso',
  },
  {
    status: 'RESERVED',
    kind: 'status',
    id: 'reserved',
    label: 'Reservado',
    caption: 'Stock validado',
  },
  { kind: 'payment', id: 'payment', label: 'Pago', caption: 'Por definir' },
  { status: 'PICKING', kind: 'status', id: 'picking', label: 'Preparación', caption: 'Picking' },
  {
    status: 'DISPATCHED',
    kind: 'status',
    id: 'dispatched',
    label: 'Despacho',
    caption: 'Salida',
  },
  { status: 'IN_TRANSIT', kind: 'status', id: 'transit', label: 'En ruta', caption: 'Logística' },
  { status: 'DELIVERED', kind: 'status', id: 'delivered', label: 'Entregado', caption: 'Destino' },
];
