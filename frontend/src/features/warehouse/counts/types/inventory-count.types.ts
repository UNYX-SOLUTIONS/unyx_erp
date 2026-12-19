// frontend/src/features/warehouse/counts/types/inventory-count.types.ts

export type CountStatus = 'PENDING' | 'IN_PROGRESS' | 'REVIEW' | 'COMPLETED';

export type CountType = 'GENERAL' | 'LOCATION' | 'SELECTIVE';

export interface CountWarehouse {
  code: string;
  city: string;
  name: string;
  responsible: string;
}

export interface CountLocationScope {
  code: string;
  zone: string;
  variants: number;
  estimatedRecords: number;
  countedRecords: number;
  records: CountRecord[];
}

export interface CountRecord {
  id: string;
  variantId: string;
  name: string;
  sku: string;
  imageUrl?: string | null;
  expected: number;
  counted: number | null;
  isFinding: boolean;
  observation: string | null;
  evidenceName: string | null;
  resolution: CountRecordResolution | null;
}

export type CountResolutionType =
  | 'ADJUSTMENT'
  | 'RELOCATION'
  | 'RECOUNT'
  | 'RECONCILE';

export type CountResolutionStatus = 'PENDING' | 'RESOLVED' | 'EXECUTED';

export interface CountRecordResolution {
  type: CountResolutionType;
  adjustmentType: 'POSITIVE' | 'NEGATIVE' | null;
  quantity: number;
  justification: string;
  evidenceName: string | null;
  destinationLocation: string | null;
  recountAssignee: string | null;
  movementReference: string | null;
  status: CountResolutionStatus;
  createdAt: string;
  createdBy: string;
}

export interface CountResolutionInput {
  type: CountResolutionType;
  quantity: number;
  justification: string;
  evidenceName: string | null;
  destinationLocation: string | null;
  recountAssignee: string | null;
  movementReference: string | null;
}

export interface CountAdjustment {
  id: string;
  movementCode: string;
  recordId: string;
  locationCode: string;
  productName: string;
  sku: string;
  quantity: number;
  currentQuantity: number;
  resultingQuantity: number;
  status: 'PENDING' | 'SYNCED' | 'ERROR';
}

export type CountSyncStatus = 'PROCESSING' | 'ERROR' | 'COMPLETED';

export interface CountApproval {
  approvedBy: string;
  approvedAt: string;
  observations: string;
  completedAt: string | null;
  syncStatus: CountSyncStatus;
  retryCount: number;
}

export interface CountVariantScope {
  variantId: string;
  name: string;
  sku: string;
  locations: number;
  estimatedRecords: number;
  countedRecords: number;
}

export interface CountActivityEntry {
  id: string;
  title: string;
  description: string;
  actor: string;
  createdAt: string;
}

export interface InventoryCount {
  id: string;
  code: string;
  warehouse: CountWarehouse;
  type: CountType;
  responsible: string;
  scheduledDate: string;
  status: CountStatus;
  observations: string;
  createdAt: string;
  createdBy: string;
  estimatedLocations: number;
  estimatedVariants: number;
  estimatedRecords: number;
  countedRecords: number;
  differences: number | null;
  zones: string[];
  locations: CountLocationScope[];
  variants: CountVariantScope[];
  adjustments: CountAdjustment[];
  approval: CountApproval | null;
  activity: CountActivityEntry[];
}

export interface CreateCountInput {
  warehouse: CountWarehouse;
  type: CountType;
  responsible: string;
  scheduledDate: string;
  observations: string;
  estimatedLocations: number;
  estimatedVariants: number;
  estimatedRecords: number;
  zones: string[];
  locations: CountLocationScope[];
  variants: CountVariantScope[];
}

export interface CountFindingInput {
  variantId: string;
  name: string;
  sku: string;
  quantity: number;
  observation: string;
  evidenceName: string | null;
}
