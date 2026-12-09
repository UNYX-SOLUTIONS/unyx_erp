// frontend/src/features/warehouse/movements/types/movement.types.ts

export type MovementKind =
  | 'RESERVATION'
  | 'AUTHORIZATION'
  | 'TRANSFER'
  | 'IN'
  | 'OUT'
  | 'BLOCK'
  | 'RELEASE'
  | 'ADJUSTMENT';

export type MovementSyncStatus = 'CONTIFICO' | 'ERP';

export interface MovementImpact {
  physicalBefore: number;
  physicalAfter: number;
  reservedBefore: number;
  reservedAfter: number;
  unavailableBefore: number;
  unavailableAfter: number;
  availableBefore: number;
  availableAfter: number;
}

export interface MovementRow {
  id: string;
  code: string;
  kind: MovementKind;
  occurredAt: string;
  productName: string;
  productSku: string;
  variantId: string | null;
  variantSku: string;
  variantName: string;
  imageUrl: string | null;
  category: string | null;
  warehouseId: string | null;
  warehouseCode: string | null;
  warehouseName: string | null;
  quantity: number;
  reference: string;
  responsible: string;
  syncStatus: MovementSyncStatus;
  origin: string;
  notes: string;
  orderNumber: string | null;
  impact: MovementImpact;
}
