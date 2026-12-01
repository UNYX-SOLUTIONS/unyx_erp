import { create } from 'zustand';
import type {
  SafeUser,
  CompanySummary,
  AuthTokens,
  WorkspaceSummary,
} from '../types/auth-types';

interface AuthState {
  user: SafeUser | null;
  company: CompanySummary | null;
  permissions: string[];
  memberships: WorkspaceSummary[];
  activeMembershipId: string | null;
  accessToken: string | null;
  isHydrated: boolean;
  setSession: (
    user: SafeUser,
    company: CompanySummary,
    permissions: string[],
    tokens: AuthTokens,
    memberships?: WorkspaceSummary[],
    activeMembershipId?: string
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
  isHydrated: false,
  setSession: (user, company, permissions, tokens, memberships = [], activeMembershipId) =>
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
    }),
  setHydrated: (isHydrated) => set({ isHydrated }),
}));
