import type { CompanyRole } from '@prisma/client';

export {};

declare global {
  interface AuthUser {
    id: string;
    companyId: string;
    branchId: string | null;
    role: CompanyRole;
    isSuperAdmin: boolean;
    membershipId: string | null;
    isOwner: boolean;
    impersonatedById?: string | null;
    impersonationReadOnly?: boolean;
  }
}
