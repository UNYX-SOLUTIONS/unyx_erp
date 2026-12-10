import { PrismaClient } from '@prisma/client';
import { seedCompanyRoles } from '../src/modules/auth/role-templates';

const prisma = new PrismaClient();

const ROLE_NAME: Record<string, string> = {
  OWNER: 'Admin',
  ADMIN: 'Manager',
  MEMBER: 'Seller',
};

async function main(): Promise<void> {
  const companies = await prisma.company.findMany({
    where: { deletedAt: null },
    select: { id: true },
  });

  let membershipsCreated = 0;

  for (const company of companies) {
    const roles = await prisma.$transaction((tx) => seedCompanyRoles(tx, company.id));
    const users = await prisma.user.findMany({
      where: { companyId: company.id, deletedAt: null },
      select: { id: true, role: true },
    });

    for (const user of users) {
      const existing = await prisma.membership.findUnique({
        where: { userId_companyId: { userId: user.id, companyId: company.id } },
        select: { id: true },
      });
      if (existing) {
        continue;
      }

      const expectedName = ROLE_NAME[user.role] ?? 'Seller';
      const role =
        roles.find((item) => item.name === expectedName) ??
        roles.find((item) => item.name === 'Admin') ??
        roles[0];

      if (!role) {
        console.warn(`[skip] ${company.id}/${user.id}: sin roles RBAC`);
        continue;
      }

      await prisma.membership.create({
        data: {
          userId: user.id,
          companyId: company.id,
          roleId: role.id,
          isOwner: user.role === 'OWNER',
          status: 'ACTIVE',
        },
      });
      membershipsCreated += 1;
    }

    await prisma.tenantIntegration.upsert({
      where: { companyId_provider: { companyId: company.id, provider: 'ALTOSA' } },
      update: {},
      create: {
        companyId: company.id,
        provider: 'ALTOSA',
        mode: 'EXTERNAL_DEDICATED',
        isEnabled: true,
      },
    });
  }

  console.log(
    `Backfill completado: ${companies.length} empresas, ${membershipsCreated} memberships creadas.`
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => void prisma.$disconnect());
