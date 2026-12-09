// frontend/src/features/warehouse/preparation/types/preparation.types.ts

export type PreparationStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'IN_TRANSFER'
  | 'READY';

export interface PreparationOrderItem {
  itemId: string;
  productName: string;
  variantSku: string;
  authorizedQuantity: number;
  unitPrice: number;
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
}

export interface PreparationLocalState {
  [orderId: string]: {
    responsibleId: string | null;
    responsibleName: string | null;
    status?: PreparationStatus;
    preparedUnits?: number;
  };
}
