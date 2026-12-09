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
  | 'INITIAL';

export interface InventoryMovement {
  id: string;
  variantId: string;
  variantSku: string;
  type: InventoryMovementType;
  reference: string;
  quantity: number;
  warehouseId: string | null;
  responsible: string;
  createdAt: string;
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
