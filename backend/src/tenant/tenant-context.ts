import { AsyncLocalStorage } from 'node:async_hooks';
import type { Prisma } from '@prisma/client';

export interface TenantStore {
  companyId: string;
  tx: Prisma.TransactionClient;
}

const storage = new AsyncLocalStorage<TenantStore>();

export function getTenantStore(): TenantStore | undefined {
  return storage.getStore();
}

export function runWithTenant<T>(
  store: TenantStore,
  callback: () => Promise<T> | T
): Promise<T> {
  return storage.run(store, async () => callback());
}
