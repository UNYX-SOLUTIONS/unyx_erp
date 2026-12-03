import { PrismaClient } from '@prisma/client';

const APP_ROLE = 'unyx_app';

async function main(): Promise<void> {
  const password = process.env.APP_DB_PASSWORD;
  if (!password || password.length < 16) {
    throw new Error('APP_DB_PASSWORD debe existir y tener al menos 16 caracteres.');
  }

  const prisma = new PrismaClient({
    datasourceUrl: process.env.DATABASE_URL,
  });

  try {
    const role = await prisma.$queryRaw<Array<{ exists: boolean }>>`
      SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname = ${APP_ROLE}) AS exists
    `;
    if (!role[0]?.exists) {
      throw new Error(
        `El rol ${APP_ROLE} no existe. Aplica primero la migración 20261201210000_enable_rls.`
      );
    }

    const escaped = password.replace(/'/g, "''");
    await prisma.$executeRawUnsafe(
      `ALTER ROLE "${APP_ROLE}" WITH LOGIN PASSWORD '${escaped}'`
    );

    console.log(
      `Rol ${APP_ROLE} actualizado. Configura DATABASE_URL_APP con ese usuario y el password definido en APP_DB_PASSWORD.`
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
