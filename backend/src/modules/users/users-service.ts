import type { CompanyRole } from '@prisma/client';
import { prisma } from '../../config/database';

export interface TeamUserDto {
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

export async function listCompanyUsers(companyId: string): Promise<TeamUserDto[]> {
  const users = await prisma.user.findMany({
    where: { companyId, deletedAt: null },
    orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
      isActive: true,
      emailVerified: true,
      lastLoginAt: true,
      createdAt: true,
    },
  });

  return users.map((user) => ({
    ...user,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  }));
}
