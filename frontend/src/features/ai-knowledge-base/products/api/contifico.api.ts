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

export async function syncContificoVariant(_sku: string): Promise<{
  success: boolean;
  data: ContificoSyncResult;
}> {
  throw new Error('La integración con Contifico está desconectada en el frontend.');
}

export async function syncAllContifico(): Promise<{
  success: boolean;
  data: ContificoSyncResult;
}> {
  throw new Error('La integración con Contifico está desconectada en el frontend.');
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

export async function pushContificoBatch(_input: {
  cursor?: number;
  limit?: number;
}): Promise<{
  success: boolean;
  data: ContificoPushResult;
}> {
  throw new Error('La integración con Contifico está desconectada en el frontend.');
}
