import type {
  CompanyRole,
  CompanyStatus,
  PlatformAdminLevel,
  Prisma,
  User,
} from '@prisma/client';

export type SafeUser = Omit<
  User,
  'passwordHash' | 'failedAttempts' | 'lockedUntil' | 'deletedAt' | 'updatedAt'
>;

export interface AuthTokens {
  accessToken: string;
  expiresIn: string;
}

export interface AuthSessionMeta {
  userAgent?: string;
  ipAddress?: string;
}

export interface PlanSummary {
  id: string;
  code: string;
  name: string;
  priceMonthly: number;
  currency: string;
  limits: Prisma.JsonValue | null;
}

export interface CompanySummary {
  id: string;
  name: string;
  slug: string;
  currency: string;
  timezone: string;
  status: CompanyStatus;
  trialEndsAt: Date | null;
  plan: PlanSummary | null;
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
  platformAdmin: PlatformAdminSummary | null;
  impersonation: ImpersonationInfo | null;
}

export interface InvitationPublicInfo {
  companyName: string;
  email: string;
  role: CompanyRole;
  expiresAt: Date;
  accountExists: boolean;
}
