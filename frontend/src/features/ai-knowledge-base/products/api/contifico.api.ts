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

export async function syncAllContifico() {
  const response = await apiClient.post<ApiResponse<ContificoSyncResult>>(
    '/api/v1/integrations/contifico/sync',
    { dryRun: false },
    { timeout: 300_000 }
  );
  return response.data;
}

export interface ContificoPushResult {
  dryRun: boolean;
  total: number;
  processed: number;
  updated: number;
  failed: number;
  skipped: number;
  nextCursor: number | null;
  done: boolean;
  durationMs: number;
  warnings: string[];
}

export async function pushContificoBatch(input: {
  cursor?: number;
  limit?: number;
}) {
  const response = await apiClient.post<ApiResponse<ContificoPushResult>>(
    '/api/v1/integrations/contifico/push',
    { ...input, dryRun: false },
    { timeout: 180_000 }
  );
  return response.data;
}
