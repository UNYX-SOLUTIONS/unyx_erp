import type { CompanyRole } from '@/features/auth/types/auth-types';

export interface BranchItem {
  id: string;
  companyId: string;
  code: string;
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  customFields: Record<string, unknown> | null;
  isActive: boolean;
  employeesCount: number;
  warehousesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBranchPayload {
  code: string;
  name: string;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  isActive?: boolean;
}

export interface EmployeeItem {
  id: string;
  branchId: string;
  branch: {
    id: string;
    code: string;
    name: string;
  };
  userId: string | null;
  user: {
    id: string;
    email: string;
    username: string;
    role: CompanyRole;
  } | null;
  identification: string | null;
  firstName: string;
  lastName: string;
  position: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEmployeePayload {
  branchId: string;
  firstName: string;
  lastName: string;
  identification?: string | null;
  position?: string | null;
  userId?: string | null;
  isActive?: boolean;
}

export interface UpdateEmployeePayload {
  branchId?: string;
  firstName?: string;
  lastName?: string;
  identification?: string | null;
  position?: string | null;
  userId?: string | null;
  isActive?: boolean;
}

export type LicenseStatus = 'TRIAL' | 'ACTIVE' | 'EXPIRED' | 'SUSPENDED' | 'REVOKED';

export interface LicenseItem {
  id: string;
  companyId: string;
  company: {
    id: string;
    name: string;
    slug: string;
  };
  ownerId: string;
  owner: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: CompanyRole;
  };
  licenseKey: string;
  status: LicenseStatus;
  effectiveStatus: LicenseStatus;
  isExpired: boolean;
  startsAt: string;
  expiresAt: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLicensePayload {
  companyId?: string;
  ownerId?: string;
  licenseKey?: string;
  status?: LicenseStatus;
  startsAt?: string;
  expiresAt?: string | null;
  notes?: string | null;
}

export interface UpdateLicensePayload {
  ownerId?: string;
  licenseKey?: string;
  status?: LicenseStatus;
  startsAt?: string;
  expiresAt?: string | null;
  notes?: string | null;
}
