import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import { seedCompanyRoles } from '../src/modules/auth/role-templates';

const prisma = new PrismaClient();

const PERMISSION_MODULES = [
  'companies',
  'branches',
  'warehouses',
  'users',
  'roles',
  'permissions',
  'categories',
  'products',
  'inventory',
  'customers',
  'orders',
  'reports',
  'audit',
  'settings',
] as const;

const CRUD_ACTIONS = ['create', 'read', 'update', 'delete'] as const;
const READ_ONLY_MODULES = ['reports', 'audit'] as const;

const DEMO_COMPANY_TAX_ID = '0000000000001';
const DEMO_ADMIN_EMAIL = 'xnaranjo@altosamobiliario.com';
const DEMO_ADMIN_USERNAME = 'xnaranjo';
const DEMO_SYSTEM_EMAIL = 'system@unyx.erp';
const DEMO_SYSTEM_USERNAME = 'system';

async function main() {
  for (const module of PERMISSION_MODULES) {
    const actions = (READ_ONLY_MODULES as readonly string[]).includes(module)
      ? (['read'] as const)
      : CRUD_ACTIONS;
    for (const action of actions) {
      const code = `${module}.${action}`;
      await prisma.permission.upsert({
        where: { code },
        update: { module, action },
        create: { code, module, action, description: `${module} ${action}` },
      });
    }
  }

  const permissionCount = await prisma.permission.count();

  if (process.env.NODE_ENV === 'production') {
    console.log(`Seed completado: ${permissionCount} permisos (datos demo omitidos en producción)`);
    return;
  }

  const demoAdminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'Admin123!';
  const demoSystemPassword = process.env.SEED_SYSTEM_PASSWORD ?? 'System123!';

  const demoCompany = await prisma.company.upsert({
    where: { taxId: DEMO_COMPANY_TAX_ID },
    update: {},
    create: {
      name: 'Unyx Demo',
      slug: 'unyx-demo',
      legalName: 'Unyx Solutions Demo',
      taxId: DEMO_COMPANY_TAX_ID,
      email: 'demo@unyx.erp',
      currency: 'USD',
      timezone: 'America/Guayaquil',
      locale: 'es-EC',
    },
  });

  await prisma.companyCustomRole.upsert({
    where: { companyId_key: { companyId: demoCompany.id, key: 'bodeguero' } },
    update: {},
    create: {
      companyId: demoCompany.id,
      key: 'bodeguero',
      name: 'Bodeguero',
      description: 'Gestión de bodegas e inventario sin eliminación',
      modules: ['warehouses', 'products', 'inventory'],
      permissions: {
        warehouses: ['view', 'create', 'edit', 'update'],
        products: ['view'],
        inventory: ['view', 'create', 'update'],
      },
      isActive: true,
    },
  });

  await prisma.companyCustomRole.upsert({
    where: { companyId_key: { companyId: demoCompany.id, key: 'asesor' } },
    update: {},
    create: {
      companyId: demoCompany.id,
      key: 'asesor',
      name: 'Asesor',
      description: 'Gestión comercial de pedidos y clientes',
      modules: ['products', 'orders', 'customers'],
      permissions: {
        products: ['view'],
        orders: ['view', 'create', 'edit', 'update'],
        customers: ['view', 'create', 'update'],
      },
      isActive: true,
    },
  });

  const adminUser = await prisma.user.upsert({
    where: { email: DEMO_ADMIN_EMAIL },
    update: { username: DEMO_ADMIN_USERNAME, role: 'OWNER' },
    create: {
      companyId: demoCompany.id,
      email: DEMO_ADMIN_EMAIL,
      username: DEMO_ADMIN_USERNAME,
      passwordHash: await bcrypt.hash(demoAdminPassword, 12),
      firstName: 'Xavier',
      lastName: 'Naranjo',
      role: 'OWNER',
      isSuperAdmin: true,
      emailVerified: true,
    },
  });

  const roles = await seedCompanyRoles(prisma, demoCompany.id);
  const adminRole = roles.find((role) => role.name === 'Admin');
  if (adminRole) {
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: adminUser.id, roleId: adminRole.id } },
      update: {},
      create: { userId: adminUser.id, roleId: adminRole.id },
    });
    await prisma.membership.upsert({
      where: { userId_companyId: { userId: adminUser.id, companyId: demoCompany.id } },
      update: { roleId: adminRole.id, isOwner: true, status: 'ACTIVE' },
      create: {
        userId: adminUser.id,
        companyId: demoCompany.id,
        roleId: adminRole.id,
        isOwner: true,
        status: 'ACTIVE',
      },
    });
  }

  const systemUser = await prisma.user.upsert({
    where: { email: DEMO_SYSTEM_EMAIL },
    update: { username: DEMO_SYSTEM_USERNAME, role: 'SYSTEM', isSuperAdmin: true },
    create: {
      companyId: demoCompany.id,
      email: DEMO_SYSTEM_EMAIL,
      username: DEMO_SYSTEM_USERNAME,
      passwordHash: await bcrypt.hash(demoSystemPassword, 12),
      firstName: 'System',
      lastName: 'Support',
      role: 'SYSTEM',
      isSuperAdmin: true,
      emailVerified: true,
    },
  });

  if (adminRole) {
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: systemUser.id, roleId: adminRole.id } },
      update: {},
      create: { userId: systemUser.id, roleId: adminRole.id },
    });
    await prisma.membership.upsert({
      where: { userId_companyId: { userId: systemUser.id, companyId: demoCompany.id } },
      update: { roleId: adminRole.id, isOwner: false, status: 'ACTIVE' },
      create: {
        userId: systemUser.id,
        companyId: demoCompany.id,
        roleId: adminRole.id,
        isOwner: false,
        status: 'ACTIVE',
      },
    });
  }

  await prisma.tenantIntegration.upsert({
    where: {
      companyId_provider: { companyId: demoCompany.id, provider: 'ALTOSA' },
    },
    update: { mode: 'EXTERNAL_DEDICATED', isEnabled: true },
    create: {
      companyId: demoCompany.id,
      provider: 'ALTOSA',
      mode: 'EXTERNAL_DEDICATED',
      isEnabled: true,
    },
  });

  await prisma.license.upsert({
    where: { companyId: demoCompany.id },
    update: {
      ownerId: adminUser.id,
      status: 'ACTIVE',
    },
    create: {
      companyId: demoCompany.id,
      ownerId: adminUser.id,
      licenseKey: 'UNYX-DEMO-2026-0001',
      status: 'ACTIVE',
      startsAt: new Date(),
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      notes: 'Licencia inicial de demostración',
    },
  });

  const mainBranch = await prisma.branch.upsert({
    where: { companyId_code: { companyId: demoCompany.id, code: 'SUC-01' } },
    update: { isActive: true },
    create: {
      companyId: demoCompany.id,
      code: 'SUC-01',
      name: 'Sede Central',
      isActive: true,
    },
  });

  await prisma.employee.upsert({
    where: { userId: adminUser.id },
    update: {
      branchId: mainBranch.id,
      firstName: adminUser.firstName,
      lastName: adminUser.lastName,
      isActive: true,
      deletedAt: null,
    },
    create: {
      branchId: mainBranch.id,
      userId: adminUser.id,
      firstName: adminUser.firstName,
      lastName: adminUser.lastName,
      position: 'Administrador',
      isActive: true,
    },
  });

  const baseWarehouses = [
    {
      code: 'GYE',
      name: 'Bodega Guayaquil',
      city: 'Guayaquil',
      address: 'Parque Industrial Inmaconsa',
      isDefault: true,
    },
    {
      code: 'UIO',
      name: 'Bodega Quito',
      city: 'Quito',
      address: 'Sector Industrial Sur, Nave A',
      isDefault: false,
    },
    {
      code: 'CUE',
      name: 'Bodega Cuenca',
      city: 'Cuenca',
      address: 'Parque Industrial, Mz. 4',
      isDefault: false,
    },
  ] as const;

  for (const wh of baseWarehouses) {
    await prisma.warehouse.upsert({
      where: { branchId_code: { branchId: mainBranch.id, code: wh.code } },
      update: {},
      create: {
        branchId: mainBranch.id,
        responsibleUserId: adminUser.id,
        createdById: adminUser.id,
        code: wh.code,
        name: wh.name,
        city: wh.city,
        address: wh.address,
        status: 'ACTIVE',
        isDefault: wh.isDefault,
        isActive: true,
      },
    });
  }

  console.log(
    `Seed completado: ${permissionCount} permisos, ${roles.length} roles, admin ${DEMO_ADMIN_EMAIL}`
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => void prisma.$disconnect());
