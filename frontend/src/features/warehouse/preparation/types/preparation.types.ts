// frontend/src/features/warehouse/preparation/types/preparation.types.ts

export type PreparationStatus =
  | 'PENDING'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'IN_TRANSFER'
  | 'READY';

export interface PreparationOrderItem {
  id?: string;
  itemId: string;
  productId?: string | null;
  productSku?: string | null;
  variantId?: string | null;
  productName: string;
  variantSku: string;
  imageUrl?: string | null;
  authorizedQuantity: number;
  preparedQuantity?: number;
  missingQuantity?: number;
  unitPrice: number;
  locationId?: string | null;
  locationCode?: string | null;
}

export interface PreparationOrder {
  id: string;
  code: string;
  orderNumber: string;
  customerName: string;
  authorizedUnits: number;
  authorizedValue: number;
  deliveryDate: string;
  toBeArranged: boolean;
  authorizedAt: string;
  items: PreparationOrderItem[];
  status: PreparationStatus;
  preparedUnits: number;
  responsibleId: string | null;
  responsibleName: string | null;
  warehouseId: string | null;
  warehouseCode: string | null;
  warehouseName?: string | null;
  warehouseCity?: string | null;
  notes?: string | null;
  orderStatus?: string | null;
  paymentsCount?: number;
  paymentsTotal?: number;
  deliveryAddress?: string | null;
  deliveryCity?: string | null;
  deliverySector?: string | null;
  customerPhone?: string | null;
  deliveryTimeWindow?: string | null;
}

export interface PreparationLocalState {
  [orderId: string]: {
    responsibleId: string | null;
    responsibleName: string | null;
    status?: PreparationStatus;
    preparedUnits?: number;
  };
}
