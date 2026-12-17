import type {
  CompanyRole,
  CompanyStatus,
  User,
} from '@prisma/client';

export type SafeUser = Omit<
  User,
  'passwordHash' | 'failedAttempts' | 'lockedUntil' | 'deletedAt' | 'updatedAt'
> & {
  branchId: string | null;
};

export interface AuthTokens {
  accessToken: string;
  expiresIn: string;
}

export interface AuthSessionMeta {
  userAgent?: string;
  ipAddress?: string;
}

export interface CompanySummary {
  id: string;
  name: string;
  slug: string;
  currency: string;
  timezone: string;
  status: CompanyStatus;
  trialEndsAt: Date | null;
}

export interface WorkspaceSummary extends CompanySummary {
  membershipId: string;
  roleId: string;
  roleName: string;
  isOwner: boolean;
}

export interface AuthResponse {
  user: SafeUser;
  company: CompanySummary;
  permissions: string[];
  memberships: WorkspaceSummary[];
  activeMembershipId: string;
  tokens: AuthTokens;
}

export interface AuthServiceResult {
  response: AuthResponse;
  refreshToken: string;
}

export interface MeResponse {
  user: SafeUser;
  company: CompanySummary;
  permissions: string[];
  role: CompanyRole;
  memberships: WorkspaceSummary[];
  activeMembershipId: string;
}
