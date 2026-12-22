export type WarehouseStatus = 'ACTIVE' | 'MAINTENANCE' | 'INACTIVE';

export interface WarehouseResponsible {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface WarehouseBranch {
  id: string;
  code: string;
  name: string;
}

export interface WarehouseContificoSync {
  synced: boolean;
  status: 'SYNCED' | 'SKIPPED' | 'ERROR';
  externalId?: string | null;
  externalCode?: string | null;
  message?: string;
}

export interface Warehouse {
  id: string;
  companyId: string;
  branchId: string;
  responsibleUserId: string | null;
  code: string;
  name: string;
  description: string | null;
  city: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  capacityM2: number;
  occupiedM2: number;
  occupancyPercent: number;
  zonesCount: number;
  status: WarehouseStatus;
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  branch: WarehouseBranch;
  responsibleUser: WarehouseResponsible | null;
  contificoSync?: WarehouseContificoSync;
}

export interface WarehouseSummary {
  total: number;
  activeCount: number;
  maintenanceCount: number;
  inactiveCount: number;
  connectedCities: number;
  cities: string[];
  totalCapacityM2: number;
  totalOccupiedM2: number;
  utilizationPercent: number;
  totalZones: number;
}

export interface WarehouseListPayload {
  items: Warehouse[];
  summary: WarehouseSummary;
}

export interface WarehouseListParams {
  page?: number;
  limit?: number;
  search?: string;
  city?: string;
  status?: WarehouseStatus;
}

export interface WarehouseOptions {
  branches: WarehouseBranch[];
  users: WarehouseResponsible[];
}

export interface CreateWarehouseInput {
  code: string;
  name: string;
  branchId?: string;
  responsibleUserId?: string | null;
  description?: string | null;
  city?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  capacityM2: number;
  occupiedM2: number;
  zonesCount: number;
  status: WarehouseStatus;
  isDefault?: boolean;
}

export type UpdateWarehouseInput = Partial<CreateWarehouseInput>;
