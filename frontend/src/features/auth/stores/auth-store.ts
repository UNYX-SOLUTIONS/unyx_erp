import { create } from 'zustand';
import type {
  SafeUser,
  CompanySummary,
  AuthTokens,
  WorkspaceSummary,
  PlatformAdminSummary,
  ImpersonationInfo,
} from '../types/auth-types';

interface AuthState {
  user: SafeUser | null;
  company: CompanySummary | null;
  permissions: string[];
  memberships: WorkspaceSummary[];
  activeMembershipId: string | null;
  accessToken: string | null;
  platformAdmin: PlatformAdminSummary | null;
  impersonation: ImpersonationInfo | null;
  isHydrated: boolean;
  setSession: (
    user: SafeUser,
    company: CompanySummary,
    permissions: string[],
    tokens: AuthTokens,
    memberships?: WorkspaceSummary[],
    activeMembershipId?: string,
    platformAdmin?: PlatformAdminSummary | null,
    impersonation?: ImpersonationInfo | null
  ) => void;
  setUser: (user: SafeUser, company: CompanySummary, permissions: string[]) => void;
  clearSession: () => void;
  setHydrated: (hydrated: boolean) => void;
}

export const useAuthStore = create<AuthState>()((set) => ({
  user: null,
  company: null,
  permissions: [],
  memberships: [],
  activeMembershipId: null,
  accessToken: null,
  platformAdmin: null,
  impersonation: null,
  isHydrated: false,
  setSession: (
    user,
    company,
    permissions,
    tokens,
    memberships = [],
    activeMembershipId,
    platformAdmin = null,
    impersonation = null
  ) =>
    set({
      user,
      company,
      permissions,
      accessToken: tokens.accessToken,
      memberships,
      activeMembershipId:
        activeMembershipId ??
        memberships.find((membership) => membership.id === company.id)?.membershipId ??
        memberships[0]?.membershipId ??
        null,
      platformAdmin,
      impersonation,
    }),
  setUser: (user, company, permissions) => set({ user, company, permissions }),
  clearSession: () =>
    set({
      user: null,
      company: null,
      permissions: [],
      memberships: [],
      activeMembershipId: null,
      accessToken: null,
      platformAdmin: null,
      impersonation: null,
    }),
  setHydrated: (isHydrated) => set({ isHydrated }),
}));
