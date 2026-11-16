import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api-types';

export interface ContificoSyncResult {
  products: {
    updated: number;
    skipped: number;
    created: number;
    pruned: number;
  };
  variants: {
    updated: number;
    skipped: number;
    created: number;
    conflicts: number;
  };
}

export async function syncContificoVariant(sku: string) {
  const response = await apiClient.post<ApiResponse<ContificoSyncResult>>(
    '/api/v1/integrations/contifico/sync',
    { onlySku: sku, dryRun: false },
    { timeout: 300_000 }
  );
  return response.data;
}

export async function syncContificoVariants(skus: string[]) {
  const response = await apiClient.post<ApiResponse<ContificoSyncResult>>(
    '/api/v1/integrations/contifico/sync',
    { onlySkus: skus, dryRun: false },
    { timeout: 300_000 }
  );
  return response.data;
}
