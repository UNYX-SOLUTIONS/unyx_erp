// frontend/src/features/warehouse/locations/types/warehouse-location.types.ts

export type LocationStatus = 'ACTIVE' | 'INACTIVE';

export type LocationType = 'RACK' | 'FLOOR' | 'DISPATCH' | 'UNAVAILABLE';

export type BoxTypeKind = 'BOX' | 'STACK' | 'UNIT';

export interface LocationProductLine {
  id: string;
  variantId?: string | null;
  name: string;
  sku: string;
  imageUrl?: string | null;
  physical: number;
  reserved: number;
  unavailable: number;
  available: number;
}

export interface LocationPackageItem {
  id: string;
  code: string;
  kind: BoxTypeKind;
  boxTypeId: string | null;
  boxTypeName: string | null;
  boxTypeCode: string | null;
  boxTypeColor: string | null;
  variantId: string | null;
  variantSku: string | null;
  productName: string | null;
  units: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  volumeM3: number;
  notes: string;
  createdAt: string;
}

export interface BoxType {
  id: string;
  code: string;
  name: string;
  description: string;
  kind: BoxTypeKind;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  volumeM3: number;
  maxWeightKg: number | null;
  unitsCapacity: number;
  color: string | null;
  isActive: boolean;
  isDefault: boolean;
  sortOrder: number;
  packagesCount: number;
  variantId: string;
  variantSku: string;
  variantName: string;
  productId: string;
  productName: string;
  productSku: string;
  productImageUrl: string | null;
}

export interface BoxTypeInput {
  variantId?: string;
  variantSku?: string;
  code?: string;
  name: string;
  description?: string;
  kind: BoxTypeKind;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  maxWeightKg?: number | null;
  unitsCapacity: number;
  color?: string;
  isActive?: boolean;
  isDefault?: boolean;
  sortOrder?: number;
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
  widthM?: number | null;
  depthM?: number | null;
  heightM?: number | null;
  maxWeightKg?: number | null;
  occupancyLimitPct?: number | null;
  packages?: LocationPackageItem[];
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
  widthM?: number | null;
  depthM?: number | null;
  heightM?: number | null;
  maxWeightKg?: number | null;
  occupancyLimitPct?: number | null;
}

export interface CreateLocationPackageInput {
  variantId?: string;
  variantSku?: string;
  productName?: string;
  boxTypeId: string;
  code?: string;
  units: number;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
  notes?: string;
}
