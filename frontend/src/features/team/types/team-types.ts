import type { CompanyRole } from '@/features/auth/types/auth-types';

export type WorkspaceMemberRole = 'OWNER' | 'ADMIN' | 'MEMBER';

export interface TeamEmployeeSummary {
  id: string;
  branchId: string;
  branchName: string;
  identification: string | null;
  position: string | null;
}

export interface TeamUser {
  id: string;
  companyId: string;
  branchId: string | null;
  membershipId: string;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  role: CompanyRole;
  roleName: string;
  customRoleKey: string | null;
  isOwner: boolean;
  isActive: boolean;
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  employee: TeamEmployeeSummary | null;
}

export interface CreateTeamUserPayload {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role?: WorkspaceMemberRole;
  customRoleKey?: string | null;
  branchId?: string;
}

export interface UpdateTeamUserPayload {
  firstName?: string;
  lastName?: string;
  password?: string;
  role?: WorkspaceMemberRole;
  customRoleKey?: string | null;
  isActive?: boolean;
}

export interface AddWorkspaceMemberPayload {
  companyId: string;
  email?: string;
  userId?: string;
  role?: WorkspaceMemberRole;
}
