export type WarehouseStatusValue = 'ACTIVE' | 'MAINTENANCE' | 'INACTIVE';

export interface WarehouseResponsibleDto {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface WarehouseBranchDto {
  id: string;
  code: string;
  name: string;
}

export interface WarehouseContificoSyncDto {
  synced: boolean;
  status: 'SYNCED' | 'SKIPPED' | 'ERROR';
  externalId?: string | null;
  externalCode?: string | null;
  message?: string;
}

export interface WarehouseDto {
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
  status: WarehouseStatusValue;
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  branch: WarehouseBranchDto;
  responsibleUser: WarehouseResponsibleDto | null;
  contificoSync?: WarehouseContificoSyncDto;
}

export interface WarehouseSummaryDto {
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

export interface WarehouseListResult {
  items: WarehouseDto[];
  summary: WarehouseSummaryDto;
  total: number;
  page: number;
  limit: number;
}

export interface WarehouseOptionsDto {
  branches: WarehouseBranchDto[];
  users: WarehouseResponsibleDto[];
}
