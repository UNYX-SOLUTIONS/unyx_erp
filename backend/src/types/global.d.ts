import type { CompanyRole } from '@prisma/client';

export {};

declare global {
  interface AuthUser {
    id: string;
    companyId: string;
    branchId: string | null;
    role: CompanyRole;
    customRoleKey: string | null;
    isSuperAdmin: boolean;
    membershipId: string | null;
    isOwner: boolean;
  }
}
