import type { CompanyRole } from '@/features/auth/types/auth-types';

export interface TeamUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: CompanyRole;
  isActive: boolean;
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface PendingInvitation {
  id: string;
  email: string;
  role: CompanyRole;
  token: string;
  inviteUrl: string;
  expiresAt: string;
  createdAt: string;
  expired: boolean;
}

export interface CreateInvitationResult {
  invitation: PendingInvitation;
  emailDelivered: boolean;
  existingAccount: boolean;
}

export interface CreateInvitationPayload {
  email: string;
  role: CompanyRole;
}
