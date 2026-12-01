export type CompanyRole = 'OWNER' | 'ADMIN' | 'MEMBER';

export interface SafeUser {
  id: string;
  companyId: string;
  branchId: string | null;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  role: CompanyRole;
  avatarUrl: string | null;
  phone: string | null;
  isActive: boolean;
  isSuperAdmin: boolean;
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface CompanySummary {
  id: string;
  name: string;
  slug: string;
  currency: string;
  timezone: string;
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
}

export interface MeResponse {
  user: SafeUser;
  company: CompanySummary;
  permissions: string[];
  role: CompanyRole;
  memberships: WorkspaceSummary[];
  activeMembershipId: string;
}

export interface InvitationInfo {
  companyName: string;
  email: string;
  role: CompanyRole;
  expiresAt: string;
  accountExists: boolean;
}

export const ROLE_LABELS: Record<CompanyRole, string> = {
  OWNER: 'Propietario',
  ADMIN: 'Administrador',
  MEMBER: 'Miembro',
};
