import type {
  CompanyStatus,
  PlatformAdminLevel,
} from '@/features/auth/types/auth-types';

export interface PlatformPlanSummary {
  id: string;
  code: string;
  name: string;
  description: string | null;
  priceMonthly: number;
  currency: string;
  limits: Record<string, number | null> | null;
  isActive: boolean;
  companiesCount: number;
}

export interface PlatformCompanyListItem {
  id: string;
  name: string;
  slug: string;
  email: string | null;
  status: CompanyStatus;
  trialEndsAt: string | null;
  createdAt: string;
  plan: {
    id: string;
    code: string;
    name: string;
    priceMonthly: number;
    currency: string;
  } | null;
  activeMembers: number;
}

export interface PlatformCompanyMember {
  id: string;
  userId: string;
  status: 'INVITED' | 'ACTIVE' | 'SUSPENDED' | 'REMOVED';
  isOwner: boolean;
  roleId: string;
  roleName: string;
  joinedAt: string;
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    isActive: boolean;
    lastLoginAt: string | null;
  };
}

export interface PlatformAuditActor {
  id: string;
  level: PlatformAdminLevel;
  firstName: string;
  lastName: string;
  email: string;
}

export interface PlatformAuditLog {
  id: string;
  platformAdminId: string;
  action: string;
  entity: string;
  entityId: string | null;
  targetCompanyId: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  actor: PlatformAuditActor | null;
}

export interface PlatformCompanyDetail extends PlatformCompanyListItem {
  memberships: PlatformCompanyMember[];
  invitationCount: number;
  auditLogs: PlatformAuditLog[];
}

export interface UpdateCompanyPayload {
  status?: CompanyStatus;
  planId?: string | null;
  trialEndsAt?: string | null;
}

export interface CreatePlanPayload {
  code: string;
  name: string;
  description?: string | null;
  priceMonthly: number;
  currency?: string;
  limits?: Record<string, number | null> | null;
  isActive?: boolean;
}

export type UpdatePlanPayload = Partial<CreatePlanPayload>;

export interface PlatformListParams {
  page?: number;
  limit?: number;
}

export interface PlatformCompaniesParams extends PlatformListParams {
  search?: string;
  status?: CompanyStatus;
  planId?: string;
}

export interface PlatformAuditParams extends PlatformListParams {
  companyId?: string;
  action?: string;
  from?: string;
  to?: string;
}
