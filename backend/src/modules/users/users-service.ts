import type { CompanyRole } from '@prisma/client';
import { prisma } from '../../config/database';

export interface TeamUserDto {
  id: string;
  membershipId: string;
  email: string;
  firstName: string;
  lastName: string;
  role: CompanyRole;
  roleName: string;
  isOwner: boolean;
  isActive: boolean;
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

function deriveCompanyRole(
  isOwner: boolean,
  roleName: string
): CompanyRole {
  if (isOwner) {
    return 'OWNER';
  }
  if (roleName === 'Admin' || roleName === 'Manager') {
    return 'ADMIN';
  }
  return 'MEMBER';
}

export async function listCompanyUsers(companyId: string): Promise<TeamUserDto[]> {
  const memberships = await prisma.membership.findMany({
    where: {
      companyId,
      status: 'ACTIVE',
      user: { deletedAt: null, isActive: true },
    },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          isActive: true,
          emailVerified: true,
          lastLoginAt: true,
          createdAt: true,
        },
      },
      role: { select: { name: true } },
    },
    orderBy: [{ isOwner: 'desc' }, { createdAt: 'asc' }],
  });

  return memberships.map((membership) => ({
    id: membership.user.id,
    membershipId: membership.id,
    email: membership.user.email,
    firstName: membership.user.firstName,
    lastName: membership.user.lastName,
    role: deriveCompanyRole(membership.isOwner, membership.role.name),
    roleName: membership.isOwner ? 'Owner' : membership.role.name,
    isOwner: membership.isOwner,
    isActive: membership.user.isActive,
    emailVerified: membership.user.emailVerified,
    lastLoginAt: membership.user.lastLoginAt?.toISOString() ?? null,
    createdAt: membership.user.createdAt.toISOString(),
  }));
}
