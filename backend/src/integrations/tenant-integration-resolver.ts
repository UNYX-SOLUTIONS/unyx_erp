import type { IntegrationMode, IntegrationProvider, Prisma } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { prisma, prismaRoot } from '../config/database';
import { env } from '../config/env';
import { getTenantStore, runWithTenant } from '../tenant/tenant-context';
import { ApiError } from '../utils/api-error';

export type CatalogExecutionMode = 'local' | 'altosa';

export interface ResolvedTenantIntegration {
  id: string;
  companyId: string;
  provider: IntegrationProvider;
  mode: IntegrationMode;
  isEnabled: boolean;
  config: Prisma.JsonValue | null;
  secretRef: string | null;
}

const PROVIDER_LABELS: Record<IntegrationProvider, string> = {
  ALTOSA: 'Altosa',
  KOMMO: 'Kommo',
  CONTIFICO: 'Contifico',
  META: 'Meta',
  N8N: 'n8n',
};

/**
 * Ejecuta una consulta tenant-scoped contra Prisma respetando RLS:
 * - Si el request ya tiene una transacción tenant activa (AsyncLocalStorage), la reutiliza.
 * - Si el request omitió la transacción externa (p. ej. proxies HTTP largos), abre una
 *   transacción corta solo para esa consulta con `SET LOCAL app.company_id`.
 */
async function withTenantQuery<T>(
  companyId: string,
  operation: () => Promise<T>
): Promise<T> {
  const existingStore = getTenantStore();
  if (existingStore && existingStore.companyId === companyId) {
    return operation();
  }

  return prismaRoot.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.company_id', ${companyId}, true)`;
    return runWithTenant({ companyId, tx }, operation);
  });
}

export async function getTenantIntegration(
  companyId: string,
  provider: IntegrationProvider
): Promise<ResolvedTenantIntegration | null> {
  return withTenantQuery(companyId, () =>
    prisma.tenantIntegration.findUnique({
      where: { companyId_provider: { companyId, provider } },
      select: {
        id: true,
        companyId: true,
        provider: true,
        mode: true,
        isEnabled: true,
        config: true,
        secretRef: true,
      },
    })
  );
}

/**
 * Indica si el tenant tiene la integración dedicada con Altosa activa en BD.
 * Los tenants nuevos (ERP_NATIVE) no tienen esta fila habilitada y nunca deben
 * consultar ni escribir contra `altosa-api`.
 */
export async function hasDedicatedAltosaIntegration(companyId: string): Promise<boolean> {
  const integration = await getTenantIntegration(companyId, 'ALTOSA');
  return Boolean(
    integration &&
      integration.isEnabled &&
      integration.mode === 'EXTERNAL_DEDICATED'
  );
}

/**
 * Resuelve si el catálogo/operación de un tenant debe ejecutarse contra la BD
 * nativa del ERP (`local`) o contra `altosa-api` (`altosa`):
 * - Si `ALTOSA_INTEGRATION_MODE=local`, fuerza `local` (entorno de pruebas/dev).
 * - Si el tenant NO tiene `TenantIntegration(ALTOSA, EXTERNAL_DEDICATED, isEnabled=true)`,
 *   SIEMPRE devuelve `local` (aislamiento multi-tenant garantizado).
 * - Si el tenant SÍ tiene Altosa dedicada:
 *   - `ALTOSA_INTEGRATION_MODE=altosa` → `altosa`
 *   - `ALTOSA_INTEGRATION_MODE=auto` → `altosa` en `production`, `local` en `development`/`test`.
 */
export async function resolveTenantCatalogMode(
  companyId: string
): Promise<CatalogExecutionMode> {
  if (env.ALTOSA_INTEGRATION_MODE === 'local') {
    return 'local';
  }

  const hasAltosa = await hasDedicatedAltosaIntegration(companyId);
  if (!hasAltosa) {
    return 'local';
  }

  if (env.ALTOSA_INTEGRATION_MODE === 'altosa') {
    return 'altosa';
  }

  return env.NODE_ENV === 'production' ? 'altosa' : 'local';
}

/**
 * Valida que el tenant activo tenga habilitada una integración específica.
 */
export async function assertTenantIntegrationEnabled(
  companyId: string,
  provider: IntegrationProvider,
  options?: { requiredMode?: IntegrationMode }
): Promise<ResolvedTenantIntegration> {
  const integration = await getTenantIntegration(companyId, provider);
  const label = PROVIDER_LABELS[provider] ?? provider;

  if (!integration || !integration.isEnabled) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      `La integración con ${label} no está habilitada para esta empresa.`,
      'TENANT_INTEGRATION_DISABLED',
      { provider }
    );
  }

  if (options?.requiredMode && integration.mode !== options.requiredMode) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      `La integración con ${label} no está configurada en el modo requerido para esta empresa.`,
      'TENANT_INTEGRATION_MODE_UNSUPPORTED',
      { provider, mode: integration.mode, requiredMode: options.requiredMode }
    );
  }

  return integration;
}

/**
 * Middleware Express que restringe una ruta de integración a empresas que
 * tengan el proveedor habilitado en `tenant_integrations`.
 */
export function requireTenantIntegration(
  provider: IntegrationProvider,
  options?: { requiredMode?: IntegrationMode }
) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user?.companyId) {
        next(
          new ApiError(
            StatusCodes.UNAUTHORIZED,
            'Usuario no autenticado',
            'AUTH_REQUIRED'
          )
        );
        return;
      }

      await assertTenantIntegrationEnabled(req.user.companyId, provider, options);
      next();
    } catch (error) {
      next(error);
    }
  };
}
