import { create } from 'zustand';
import type { SafeUser, CompanySummary, AuthTokens } from '../types/auth-types';

interface AuthState {
  user: SafeUser | null;
  company: CompanySummary | null;
  permissions: string[];
  accessToken: string | null;
  isHydrated: boolean;
  setSession: (
    user: SafeUser,
    company: CompanySummary,
    permissions: string[],
    tokens: AuthTokens
  ) => void;
  setUser: (user: SafeUser, company: CompanySummary, permissions: string[]) => void;
  clearSession: () => void;
  setHydrated: (hydrated: boolean) => void;
}

export const useAuthStore = create<AuthState>()((set) => ({
  user: null,
  company: null,
  permissions: [],
  accessToken: null,
  isHydrated: false,
  setSession: (user, company, permissions, tokens) =>
    set({ user, company, permissions, accessToken: tokens.accessToken }),
  setUser: (user, company, permissions) => set({ user, company, permissions }),
  clearSession: () =>
    set({ user: null, company: null, permissions: [], accessToken: null }),
  setHydrated: (isHydrated) => set({ isHydrated }),
}));
