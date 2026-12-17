export type CompanyRole = 'SYSTEM' | 'OWNER' | 'ADMIN' | 'MEMBER';
export type CompanyStatus = 'TRIAL' | 'ACTIVE' | 'SUSPENDED' | 'CANCELLED';
export type PlatformAdminLevel = 'OWNER' | 'ADMIN' | 'SUPPORT' | 'BILLING';

export interface SafeUser {
  id: string;
  companyId: string;
  branchId: string | null;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  role: CompanyRole;
  customRoleKey?: string | null;
  avatarUrl: string | null;
  phone: string | null;
  isActive: boolean;
  isSuperAdmin: boolean;
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface CompanyPlanSummary {
  id: string;
  code: string;
  name: string;
  priceMonthly: number;
  currency: string;
  limits: Record<string, number | null> | null;
}

export interface CompanySummary {
  id: string;
  name: string;
  slug: string;
  currency: string;
  timezone: string;
  status: CompanyStatus;
  trialEndsAt: string | null;
  plan: CompanyPlanSummary | null;
}

export interface PlatformAdminSummary {
  id: string;
  level: PlatformAdminLevel;
  isActive: boolean;
}

export interface ImpersonationInfo {
  platformAdminUserId: string;
  readOnly: boolean;
}

export interface WorkspaceSummary extends CompanySummary {
  membershipId: string;
  roleId: string;
  roleName: string;
  isOwner: boolean;
}

export interface AuthTokens {
  accessToken: string;
  expiresIn: string;
}

export interface AuthResponse {
  user: SafeUser;
  company: CompanySummary;
  permissions: string[];
  memberships: WorkspaceSummary[];
  activeMembershipId: string;
  tokens: AuthTokens;
  platformAdmin: PlatformAdminSummary | null;
  impersonation: ImpersonationInfo | null;
}

export interface MeResponse {
  user: SafeUser;
  company: CompanySummary;
  permissions: string[];
  role: CompanyRole;
  memberships: WorkspaceSummary[];
  activeMembershipId: string;
  platformAdmin: PlatformAdminSummary | null;
  impersonation: ImpersonationInfo | null;
}

export interface InvitationInfo {
  companyName: string;
  email: string;
  role: CompanyRole;
  expiresAt: string;
  accountExists: boolean;
}

export const ROLE_LABELS: Record<CompanyRole, string> = {
  SYSTEM: 'Sistema',
  OWNER: 'Propietario',
  ADMIN: 'Administrador',
  MEMBER: 'Miembro',
};
