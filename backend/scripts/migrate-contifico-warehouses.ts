/**
 * Script idempotente para importar las bodegas desde Contífico API v2
 * y guardarlas asociadas a la compañía Unyx Demo (u otra indicada por flags).
 *
 * Guarda únicamente: id (ID exacto de Contífico), code (código requerido) y name (nombre).
 * El resto de campos opcionales quedan vacíos (null / 0).
 *
 * Variables de entorno:
 *   DATABASE_URL       Conexión PostgreSQL del ERP (requerida)
 *   CONTIFICO_API_KEY  API Key de Contífico (header Authorization sin Bearer)
 *   CONTIFICO_API_URL  Base URL opcional (default: https://api.contifico.com/sistema/api)
 *
 * Fallback (si no existe CONTIFICO_API_KEY):
 *   ALTOSA_API_URL + ALTOSA_API_KEY -> GET /api/v1/contifico/warehouses
 *
 * Uso:
 *   pnpm --filter backend migrate:contifico:warehouses
 *   pnpm --filter backend migrate:contifico:warehouses -- --dry-run
 *   pnpm --filter backend migrate:contifico:warehouses -- --company-slug=unyx-demo
 *   pnpm --filter backend migrate:contifico:warehouses -- --company-id=<ID>
 */
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
import { PrismaClient } from '@prisma/client';

const DEFAULT_CONTIFICO_API_URL = 'https://api.contifico.com/sistema/api';
const DEFAULT_COMPANY_SLUG = 'unyx-demo';
const DEFAULT_COMPANY_NAME = 'Unyx Demo';
const REQUEST_TIMEOUT_MS = 30_000;
const MAX_PAGINATION_PAGES = 50;

interface ContificoWarehouseRaw {
  id: string | number;
  codigo?: string | null;
  nombre?: string | null;
}

interface CliOptions {
  dryRun: boolean;
  companyId?: string;
  companySlug: string;
}

interface Stats {
  fetched: number;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
}

function parseCliOptions(argv: string[]): CliOptions {
  let dryRun = false;
  let companyId: string | undefined;
  let companySlug = DEFAULT_COMPANY_SLUG;

  for (const arg of argv) {
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg.startsWith('--company-id=')) {
      const value = arg.slice('--company-id='.length).trim();
      if (value) companyId = value;
    } else if (arg.startsWith('--company-slug=')) {
      const value = arg.slice('--company-slug='.length).trim();
      if (value) companySlug = value;
    }
  }

  return { dryRun, companyId, companySlug };
}

function normalizeCode(raw: ContificoWarehouseRaw, contificoId: string): string {
  const explicit = (raw.codigo ?? '').trim();
  const cleaned = explicit
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);

  return cleaned || contificoId.slice(0, 30);
}

function extractWarehouseArray(payload: unknown): ContificoWarehouseRaw[] {
  if (Array.isArray(payload)) {
    return payload as ContificoWarehouseRaw[];
  }
  if (payload && typeof payload === 'object') {
    const record = payload as Record<string, unknown>;
    if (Array.isArray(record.results)) {
      return record.results as ContificoWarehouseRaw[];
    }
    if (Array.isArray(record.data)) {
      return record.data as ContificoWarehouseRaw[];
    }
  }
  return [];
}

async function fetchJsonWithTimeout(
  url: string,
  headers: Record<string, string>
): Promise<{ status: number; ok: boolean; data: unknown; text: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    const text = await response.text();
    let data: unknown = null;
    try {
      data = JSON.parse(text) as unknown;
    } catch {
      data = null;
    }
    return { status: response.status, ok: response.ok, data, text };
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeContificoRoot(rawUrl: string): string {
  return rawUrl
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/bodega$/i, '')
    .replace(/\/(v1|v2)$/i, '');
}

async function fetchContificoWarehouses(): Promise<{
  warehouses: ContificoWarehouseRaw[];
  source: string;
}> {
  const contificoApiKey = process.env.CONTIFICO_API_KEY?.trim();
  const baseRoot = normalizeContificoRoot(
    process.env.CONTIFICO_API_URL?.trim() || DEFAULT_CONTIFICO_API_URL
  );

  if (contificoApiKey) {
    const initialEndpoint = `${baseRoot}/v2/bodega/`;
    console.log(`Consultando bodegas directo en Contífico (v2): ${initialEndpoint}`);

    const collected: ContificoWarehouseRaw[] = [];
    let nextUrl: string | null = initialEndpoint;
    let page = 0;

    while (nextUrl && page < MAX_PAGINATION_PAGES) {
      page += 1;
      const response = await fetchJsonWithTimeout(nextUrl, {
        Authorization: contificoApiKey,
        Accept: 'application/json',
      });

      if (!response.ok) {
        throw new Error(
          `Contífico respondió con HTTP ${response.status}: ${response.text.slice(0, 300)}`
        );
      }

      const items = extractWarehouseArray(response.data);
      collected.push(...items);

      if (
        response.data &&
        typeof response.data === 'object' &&
        !Array.isArray(response.data)
      ) {
        const record = response.data as Record<string, unknown>;
        nextUrl =
          typeof record.next === 'string' && record.next.trim()
            ? record.next.trim()
            : null;
      } else {
        nextUrl = null;
      }
    }

    return {
      warehouses: collected,
      source: initialEndpoint,
    };
  }

  const altosaUrl = process.env.ALTOSA_API_URL?.trim();
  const altosaKey = process.env.ALTOSA_API_KEY?.trim();

  if (altosaUrl && altosaKey) {
    const endpoint = new URL('/api/v1/contifico/warehouses', altosaUrl).toString();
    console.log(
      `CONTIFICO_API_KEY no definida; intentando fallback en Altosa API: ${endpoint}`
    );
    const response = await fetchJsonWithTimeout(endpoint, {
      'x-api-key': altosaKey,
      Accept: 'application/json',
    });

    if (response.ok) {
      return {
        warehouses: extractWarehouseArray(response.data),
        source: endpoint,
      };
    }

    throw new Error(
      `No se pudieron obtener bodegas: falta CONTIFICO_API_KEY en backend/.env y el fallback ${endpoint} respondió HTTP ${response.status}.`
    );
  }

  throw new Error(
    'Falta CONTIFICO_API_KEY en backend/.env (y tampoco están configurados ALTOSA_API_URL/ALTOSA_API_KEY para el fallback).'
  );
}

async function resolveTargetCompany(prisma: PrismaClient, options: CliOptions) {
  if (options.companyId) {
    const byId = await prisma.company.findFirst({
      where: { id: options.companyId, deletedAt: null },
      select: { id: true, name: true, slug: true },
    });
    if (!byId) {
      throw new Error(`No se encontró la compañía con ID "${options.companyId}".`);
    }
    return byId;
  }

  const bySlug = await prisma.company.findFirst({
    where: { slug: options.companySlug, deletedAt: null },
    select: { id: true, name: true, slug: true },
  });
  if (bySlug) {
    return bySlug;
  }

  const byName = await prisma.company.findFirst({
    where: {
      name: { equals: DEFAULT_COMPANY_NAME, mode: 'insensitive' },
      deletedAt: null,
    },
    select: { id: true, name: true, slug: true },
  });
  if (byName) {
    return byName;
  }

  throw new Error(
    `No se encontró la compañía objetivo (slug="${options.companySlug}" ni nombre="${DEFAULT_COMPANY_NAME}").`
  );
}

async function main() {
  const options = parseCliOptions(process.argv.slice(2));
  const prisma = new PrismaClient();

  try {
    const { warehouses, source } = await fetchContificoWarehouses();
    const company = await resolveTargetCompany(prisma, options);

    console.log(
      `Compañía destino: ${company.name} (slug=${company.slug}, id=${company.id})`
    );
    console.log(`Fuente: ${source} (${warehouses.length} bodegas encontradas)`);
    if (options.dryRun) {
      console.log('MODO DRY-RUN: no se escribirán cambios en la base de datos.');
    }

    const stats: Stats = {
      fetched: warehouses.length,
      created: 0,
      updated: 0,
      skipped: 0,
      failed: 0,
    };

    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.company_id', ${company.id}, true)`;

      let branch =
        (await tx.branch.findFirst({
          where: { companyId: company.id, code: 'SUC-01', deletedAt: null },
          select: { id: true, code: true, name: true },
        })) ??
        (await tx.branch.findFirst({
          where: { companyId: company.id, deletedAt: null },
          orderBy: { createdAt: 'asc' },
          select: { id: true, code: true, name: true },
        }));

      if (!branch) {
        if (options.dryRun) {
          console.log('[DRY-RUN] Se crearía sucursal SUC-01 "Sede Central"');
          branch = { id: 'dry-run-branch', code: 'SUC-01', name: 'Sede Central' };
        } else {
          branch = await tx.branch.create({
            data: {
              companyId: company.id,
              code: 'SUC-01',
              name: 'Sede Central',
              isActive: true,
            },
            select: { id: true, code: true, name: true },
          });
        }
      }

      console.log(`Sucursal destino: ${branch.name} (${branch.code})`);

      for (const raw of warehouses) {
        try {
          if (raw.id === undefined || raw.id === null || String(raw.id).trim() === '') {
            console.warn('Bodega omitida: no tiene id en Contífico:', raw);
            stats.skipped += 1;
            continue;
          }

          const contificoId = String(raw.id).trim();
          const code = normalizeCode(raw, contificoId);
          const name = (raw.nombre ?? '').trim() || code;

          if (options.dryRun && branch.id === 'dry-run-branch') {
            console.log(`[DRY-RUN] CREATE id=${contificoId} code=${code} name="${name}"`);
            stats.created += 1;
            continue;
          }

          const existingById = await tx.warehouse.findUnique({
            where: { id: contificoId },
          });

          const existingByCode =
            existingById ??
            (await tx.warehouse.findUnique({
              where: { branchId_code: { branchId: branch.id, code } },
            }));

          const minimalData = {
            branchId: branch.id,
            code,
            name,
            responsibleUserId: null,
            createdById: null,
            description: null,
            city: null,
            address: null,
            phone: null,
            email: null,
            capacityM2: 0,
            occupiedM2: 0,
            zonesCount: 0,
            status: 'ACTIVE' as const,
            isDefault: false,
            isActive: true,
            deletedAt: null,
          };

          if (existingByCode) {
            if (options.dryRun) {
              console.log(
                `[DRY-RUN] UPDATE id=${existingByCode.id} code=${code} name="${name}"`
              );
              stats.updated += 1;
              continue;
            }

            await tx.warehouse.update({
              where: { id: existingByCode.id },
              data: minimalData,
            });
            console.log(`ACTUALIZADA: id=${existingByCode.id} code=${code} name="${name}"`);
            stats.updated += 1;
          } else {
            if (options.dryRun) {
              console.log(`[DRY-RUN] CREATE id=${contificoId} code=${code} name="${name}"`);
              stats.created += 1;
              continue;
            }

            await tx.warehouse.create({
              data: {
                id: contificoId,
                ...minimalData,
              },
            });
            console.log(`CREADA: id=${contificoId} code=${code} name="${name}"`);
            stats.created += 1;
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          console.error(`ERROR procesando bodega ${String(raw.id)} (${raw.nombre}): ${message}`);
          stats.failed += 1;
        }
      }
    });

    console.log('\n=== Resumen de migración de bodegas Contífico ===');
    console.log(JSON.stringify({ company: company.name, ...stats }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`\nERROR FATAL: ${message}`);
  process.exit(1);
});
