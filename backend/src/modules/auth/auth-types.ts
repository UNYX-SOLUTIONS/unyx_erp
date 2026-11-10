import type { CompanyRole, User } from '@prisma/client';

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

export interface CompanySummary {
  id: string;
  name: string;
  slug: string;
  currency: string;
  timezone: string;
}

export interface AuthResponse {
  user: SafeUser;
  company: CompanySummary;
  permissions: string[];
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
}

export interface InvitationPublicInfo {
  companyName: string;
  email: string;
  role: CompanyRole;
  expiresAt: Date;
}
