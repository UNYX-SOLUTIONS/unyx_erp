// frontend/src/features/warehouse/inventory/types/inventory.types.ts

export type InventoryTab = 'stock' | 'locations' | 'reservations' | 'history';

export interface InventoryVariant {
  id: string;
  productId: string;
  sku: string;
  name: string;
  color: string | null;
  physicalStock: number;
  imageUrl: string | null;
  isActive: boolean;
}

export interface InventoryProduct {
  id: string;
  sku: string;
  name: string;
  line: string | null;
  category: string | null;
  subcategory: string | null;
  physicalStock: number;
  variantCount: number;
  imageUrl: string | null;
  isActive: boolean;
  updatedAt: string;
  variants: InventoryVariant[];
}

export interface InventorySummary {
  activeVariants: number;
  physicalStock: number;
  reservedStock: number;
  unavailableStock: number;
  availableStock: number;
}

export interface WarehouseAllocation {
  warehouseId: string;
  quantity: number;
}

export type InventoryMovementType =
  | 'RESERVATION'
  | 'AUTHORIZATION'
  | 'LOCATION_UPDATE'
  | 'ADJUSTMENT'
  | 'BLOCK'
  | 'RELEASE'
  | 'TRANSFER'
  | 'INITIAL'
  | 'IN'
  | 'OUT'
  | 'RETURN';

export interface InventoryMovementImpact {
  physicalBefore: number;
  physicalAfter: number;
  reservedBefore: number;
  reservedAfter: number;
  unavailableBefore: number;
  unavailableAfter: number;
  availableBefore: number;
  availableAfter: number;
}

export interface InventoryMovement {
  id: string;
  code?: string;
  variantId: string;
  variantSku: string;
  productSku?: string;
  productName?: string;
  variantName?: string;
  imageUrl?: string | null;
  category?: string | null;
  type: InventoryMovementType;
  reference: string;
  quantity: number;
  warehouseId: string | null;
  responsible: string;
  notes?: string | null;
  reason?: string | null;
  locationCode?: string | null;
  originLocationId?: string | null;
  destinationLocationId?: string | null;
  originLocationCode?: string | null;
  destinationLocationCode?: string | null;
  evidenceName?: string | null;
  sourceReference?: string | null;
  orderNumber?: string | null;
  createdAt: string;
  impact?: InventoryMovementImpact;
  syncStatus?: 'CONTIFICO' | 'ERP';
  contificoSync?: {
    synced: boolean;
    status: 'SYNCED' | 'SKIPPED' | 'ERROR';
    externalId?: string | null;
    externalCode?: string | null;
    message?: string;
  };
}

export interface InventoryLocalReservation {
  id: string;
  orderNumber: string;
  customerName: string;
  variantSku: string;
  productName: string;
  reservedQuantity: number;
  authorizedQuantity: number;
  status: 'PAYMENT_PROCESSING' | 'PREPARATION';
  createdAt: string;
  authorizedAt: string | null;
}
