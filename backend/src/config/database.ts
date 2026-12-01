import { PrismaClient } from '@prisma/client';
import { env } from './env';
import { logger } from './logger';
import { getTenantStore } from '../tenant/tenant-context';

const runtimeUrl = env.DATABASE_URL_APP ?? env.DATABASE_URL;

if (!env.DATABASE_URL_APP) {
  if (env.NODE_ENV === 'production' && !env.RLS_ALLOW_OWNER) {
    throw new Error(
      'DATABASE_URL_APP es obligatoria en producción para que RLS aplique con el rol de aplicación.'
    );
  }
  logger.warn(
    'DATABASE_URL_APP no está configurada. El runtime usará DATABASE_URL; si ese rol es owner/superuser, RLS no aplicará.'
  );
}

export const prismaRoot = new PrismaClient({
  datasourceUrl: runtimeUrl,
  log: ['warn', 'error'],
});

const ROOT_ONLY_PROPERTIES = new Set([
  '$connect',
  '$disconnect',
  '$on',
  '$use',
  '$extends',
]);

/**
 * Proxy tenant-aware:
 * - Dentro de una transacción de request usa el cliente `tx` y por tanto
 *   `SET LOCAL app.company_id` + RLS.
 * - Fuera de un contexto (auth/login, scripts, jobs) usa el cliente raíz.
 *
 * `$transaction` dentro de un request no abre una transacción anidada: usa la
 * transacción exterior, que es la que fija el tenant y confirma/revierte.
 */
export const prisma = new Proxy(prismaRoot, {
  get(target, property) {
    const store = getTenantStore();

    if (property === '$transaction') {
      if (store) {
        return (arg: unknown) => {
          if (typeof arg === 'function') {
            return (arg as (tx: unknown) => Promise<unknown>)(store.tx);
          }
          if (Array.isArray(arg)) {
            return Promise.all(arg);
          }
          return Promise.reject(
            new Error('Transacción no soportada dentro de un contexto tenant')
          );
        };
      }
      return target.$transaction.bind(target);
    }

    if (ROOT_ONLY_PROPERTIES.has(property as string)) {
      return Reflect.get(target, property, target);
    }

    const client = store?.tx ?? target;
    const value = Reflect.get(client as object, property, client);
    return typeof value === 'function' ? value.bind(client) : value;
  },
}) as PrismaClient;

export async function connectDatabase(): Promise<void> {
  await prismaRoot.$connect();
  logger.info('PostgreSQL conectado');
}

export async function disconnectDatabase(): Promise<void> {
  await prismaRoot.$disconnect();
}
