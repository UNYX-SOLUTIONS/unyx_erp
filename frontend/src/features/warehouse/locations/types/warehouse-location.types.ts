// frontend/src/features/warehouse/locations/types/warehouse-location.types.ts

export type LocationStatus = 'ACTIVE' | 'INACTIVE';

export type LocationType = 'RACK' | 'FLOOR' | 'DISPATCH' | 'UNAVAILABLE';

export interface LocationProductLine {
  id: string;
  name: string;
  sku: string;
  imageUrl?: string | null;
  physical: number;
  reserved: number;
  unavailable: number;
  available: number;
}

export interface LocationMovement {
  id: string;
  code: string;
  date: string;
  productName: string;
  sku: string;
  type: string;
  quantity: number;
  showSign: boolean;
  responsible: string;
}

export type LocationActivityKind =
  | 'created'
  | 'updated'
  | 'observations'
  | 'deactivated'
  | 'reactivated';

export interface LocationDeactivationInfo {
  deactivatedBy: string;
  deactivatedAt: string;
  reason: string;
}

export interface LocationActivityEntry {
  id: string;
  kind: LocationActivityKind;
  title: string;
  description: string;
  actor: string;
  createdAt: string;
}

export interface WarehouseLocationItem {
  id: string;
  code: string;
  name: string;
  warehouseId?: string;
  warehouseCode: string;
  warehouseCity: string;
  zone: string;
  type: LocationType;
  rack: string;
  level: string;
  storedVariants: number;
  physicalUnits: number;
  status: LocationStatus;
  observations: string;
  products: LocationProductLine[];
  movements: LocationMovement[];
  activity: LocationActivityEntry[];
  deactivation: LocationDeactivationInfo | null;
}

export interface LocationFormInput {
  warehouseCode: string;
  warehouseCity: string;
  type: LocationType;
  zone: string;
  rack: string;
  level: string;
  code: string;
  name: string;
  observations: string;
}
