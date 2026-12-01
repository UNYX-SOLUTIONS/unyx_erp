'use client';

import { useAuthStore } from '../stores/auth-store';

export function useCurrentUser() {
  const user = useAuthStore((state) => state.user);
  const company = useAuthStore((state) => state.company);
  const permissions = useAuthStore((state) => state.permissions);
  const memberships = useAuthStore((state) => state.memberships);
  const activeMembershipId = useAuthStore((state) => state.activeMembershipId);
  const accessToken = useAuthStore((state) => state.accessToken);
  const isHydrated = useAuthStore((state) => state.isHydrated);

  const activeMembership =
    memberships.find((membership) => membership.membershipId === activeMembershipId) ??
    memberships.find((membership) => membership.id === company?.id) ??
    null;

  return {
    user,
    company,
    permissions,
    memberships,
    activeMembershipId,
    activeMembership,
    isAuthenticated: Boolean(accessToken),
    isHydrated,
  };
}
