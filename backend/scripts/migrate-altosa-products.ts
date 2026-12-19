/**
 * Script de migración idempotente: Altosa (API HTTP) -> ERP (Category, Product, ProductVariant).
 *
 * Migra únicamente productos y variantes ACTIVOS hacia la compañía Altosa en nuestra BD,
 * respetando la relación padre-hijo (productId), categorías (categoryId), campos
 * personalizados (customFields.altosa) y aislamiento multi-tenant / RLS (set_config).
 *
 * Variables de entorno requeridas:
 *   DATABASE_URL      Conexión PostgreSQL de nuestra BD ERP
 *   ALTOSA_API_URL    URL base del API de Altosa (ej. https://api.altosamobiliario.com)
 *   ALTOSA_API_KEY    API key interna de Altosa (header x-api-key)
 *
 * Variables de entorno opcionales:
 *   ALTOSA_COMPANY_ID    ID explícito de la empresa Altosa en companies
 *   ALTOSA_COMPANY_SLUG  Slug explícito de la empresa Altosa en companies
 *
 * Uso:
 *   pnpm --filter backend migrate:altosa:products
 *   pnpm --filter backend migrate:altosa:products -- --dry-run
 *   pnpm --filter backend migrate:altosa:products -- --skip-existing
 *   pnpm --filter backend migrate:altosa:products -- --company-slug=altosa --batch-size=25 --limit=10
 */
import 'dotenv/config';
import {
  Prisma,
  PrismaClient,
  type KbSyncStatus,
  type KbValidationStatus,
} from '@prisma/client';

const PAGE_SIZE = 100;
const REQUEST_TIMEOUT_MS = 30_000;
const MAX_RETRY_ATTEMPTS = 3;
const RETRY_BASE_DELAY_MS = 500;
const DEFAULT_BATCH_SIZE = 25;

// ---------------------------------------------------------------------------
// Tipos del API de Altosa (alineados con altosa.mappers.ts)
// ---------------------------------------------------------------------------

interface AltosaEstadoDto {
  id: number;
  estado: string;
  permiteRag: boolean;
}

interface AltosaGarantiaDto {
  id: number;
  meses: number | null;
  especial: string | null;
  observaciones: string | null;
}

interface AltosaCatalogoDto {
  id: number;
  keyword: string | null;
  archivo: string | null;
  driveUrl: string | null;
  paginas: number | null;
}

interface AltosaMedidasDto {
  anchoTotalCm?: number | null;
  profundidadAsientoCm?: number | null;
  alturaTotalCm?: string | number | null;
  alturaAsientoCm?: string | number | null;
  anchoAsientoCm?: number | null;
  pesoKg?: number | null;
}

interface AltosaVariantDto {
  id: number;
  sku: string | null;
  nombre?: string | null;
  color: string | null;
  descripcion: string | null;
  descripcionContifico?: string | null;
  precioUsd: number | null;
  porcentajeIva?: number | null;
  ivaUsd?: number | null;
  precioConIva?: number | null;
  imagenUrl: string | null;
  urlProducto: string | null;
  material: string | null;
  tapizado: string | null;
  estructura: string | null;
  usoRecomendado: string | null;
  especificacionesAdicionales: string | null;
  especificaciones?: { stock?: number | string; [key: string]: unknown } | null;
  apilable: string | null;
  proteccionUv: string | null;
  resistenciaIntemperie: string | null;
  soporteLumbar: string | null;
  brazos: string | null;
  cabecera: string | null;
  mecanismo: string | null;
  medidas?: AltosaMedidasDto | null;
  garantia?: AltosaGarantiaDto | null;
  catalogo?: AltosaCatalogoDto | null;
  estado?: AltosaEstadoDto | null;
  isActive: boolean;
  kommoTemplateId?: string | null;
  metaRetailerId?: string | null;
  metaMappingLocked?: boolean;
  contificoId?: string | null;
  contificoSku?: string | null;
  contificoMappingLocked?: boolean;
  updatedAt?: string;
}

interface AltosaProductDto {
  id: number;
  nombre: string;
  descripcion: string | null;
  usoRecomendado: string | null;
  keywords?: string[] | null;
  categoria?: { id: number; nombre: string } | null;
  subcategoria?: { id: number; nombre: string } | null;
  estado?: AltosaEstadoDto | null;
  isActive: boolean;
  kommoTemplateId?: string | null;
  updatedAt?: string;
  variantes?: AltosaVariantDto[];
}

interface AltosaPaginationMeta {
  page?: number;
  pageSize?: number;
  total?: number;
  totalPages?: number;
}

interface AltosaApiResponse<T> {
  success: boolean;
  data: T;
  meta?: AltosaPaginationMeta;
  message?: string;
  code?: string;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

interface CliOptions {
  help: boolean;
  dryRun: boolean;
  skipExisting: boolean;
  companyId?: string;
  companySlug?: string;
  batchSize: number;
  limit?: number;
}

function printHelp(): void {
  console.log(`Uso:
  pnpm --filter backend migrate:altosa:products -- [opciones]
  node dist/scripts/migrate-altosa-products.js [opciones]

Opciones:
  --help, -h               Muestra esta ayuda y termina.
  --dry-run                Simula la migración sin escribir en la base de datos.
  --skip-existing          Solo inserta registros nuevos; no actualiza los existentes.
  --company-id=<id>        ID exacto de la empresa destino (fallback: ALTOSA_COMPANY_ID).
  --company-slug=<slug>    Slug exacto de la empresa destino (fallback: ALTOSA_COMPANY_SLUG).
  --batch-size=<n>         Tamaño de lote para logs de progreso (por defecto: ${DEFAULT_BATCH_SIZE}).
  --limit=<n>              Limita la migración a los primeros N productos activos.

Variables de entorno requeridas:
  DATABASE_URL             URL de PostgreSQL destino (ERP).
  ALTOSA_API_URL           URL base del API de Altosa.
  ALTOSA_API_KEY           API key interna de Altosa (header x-api-key).`);
}

function parsePositiveInt(raw: string, flagName: string): number {
  if (!/^\d+$/.test(raw)) {
    throw new Error(`Valor inválido para ${flagName}: "${raw}". Debe ser un entero positivo.`);
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`Valor inválido para ${flagName}: "${raw}". Debe ser mayor que 0.`);
  }
  return parsed;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    help: false,
    dryRun: false,
    skipExisting: false,
    companyId: process.env.ALTOSA_COMPANY_ID?.trim() || undefined,
    companySlug: process.env.ALTOSA_COMPANY_SLUG?.trim() || undefined,
    batchSize: DEFAULT_BATCH_SIZE,
  };

  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--skip-existing') {
      options.skipExisting = true;
    } else if (arg.startsWith('--company-id=')) {
      const value = arg.slice('--company-id='.length).trim();
      if (!value) {
        throw new Error('La opción --company-id requiere un valor.');
      }
      options.companyId = value;
    } else if (arg.startsWith('--company-slug=')) {
      const value = arg.slice('--company-slug='.length).trim();
      if (!value) {
        throw new Error('La opción --company-slug requiere un valor.');
      }
      options.companySlug = value;
    } else if (arg.startsWith('--batch-size=')) {
      options.batchSize = parsePositiveInt(arg.slice('--batch-size='.length).trim(), '--batch-size');
    } else if (arg.startsWith('--limit=')) {
      options.limit = parsePositiveInt(arg.slice('--limit='.length).trim(), '--limit');
    } else {
      throw new Error(`Opción desconocida: "${arg}". Usa --help para ver las opciones válidas.`);
    }
  }

  return options;
}

// ---------------------------------------------------------------------------
// Paleta de colores y utilidades de transformación
// ---------------------------------------------------------------------------

const PALETTE_COLOR_HEX: Array<{ name: string; hex: string }> = [
  // Neutros
  { name: 'Blanco', hex: '#FFFFFF' },
  { name: 'Blanco Roto', hex: '#F7F3EA' },
  { name: 'Marfil', hex: '#F4ECD8' },
  { name: 'Crema', hex: '#EFE3CE' },
  { name: 'Perla', hex: '#E8E5DF' },
  { name: 'Gris Claro', hex: '#D6D3D1' },
  { name: 'Gris', hex: '#9CA3AF' },
  { name: 'Gris Oscuro', hex: '#6B7280' },
  { name: 'Grafito', hex: '#374151' },
  { name: 'Negro', hex: '#111827' },
  // Tierras
  { name: 'Arena', hex: '#D9C7A7' },
  { name: 'Beige', hex: '#D8C3A5' },
  { name: 'Taupe', hex: '#8B7D6B' },
  { name: 'Camel', hex: '#C19A6B' },
  { name: 'Terracota', hex: '#C26D4B' },
  { name: 'Cobre', hex: '#B87333' },
  { name: 'Mostaza', hex: '#D4A017' },
  { name: 'Rosa Palo', hex: '#D8A7A7' },
  { name: 'Borgoña', hex: '#6E1F2B' },
  // Maderas
  { name: 'Natural', hex: '#D2B48C' },
  { name: 'Roble', hex: '#B08968' },
  { name: 'Nogal', hex: '#7B5544' },
  { name: 'Wengue', hex: '#3B2A22' },
  { name: 'Caoba', hex: '#6A2E1F' },
  { name: 'Chocolate', hex: '#4E342E' },
  { name: 'Cognac', hex: '#9A4B2E' },
  { name: 'Marrón', hex: '#6B4F3A' },
  // Fríos
  { name: 'Azul Marino', hex: '#1E3A5F' },
  { name: 'Azul Petróleo', hex: '#1F4E5F' },
  { name: 'Azul Acero', hex: '#6B8CAE' },
  { name: 'Celeste', hex: '#A9C7D8' },
  { name: 'Verde Oliva', hex: '#6B7A3A' },
  { name: 'Verde Salvia', hex: '#9CAF88' },
  { name: 'Verde Bosque', hex: '#2F4F3E' },
  { name: 'Plateado', hex: '#C0C0C0' },
  { name: 'Dorado', hex: '#C9A227' },
];

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

const NORMALIZED_COLOR_HEX_MAP = new Map<string, string>(
  PALETTE_COLOR_HEX.map((entry) => [normalizeText(entry.name), entry.hex])
);

function resolveColorHex(label?: string | null): string | null {
  if (!label || !label.trim()) {
    return null;
  }
  return NORMALIZED_COLOR_HEX_MAP.get(normalizeText(label)) ?? null;
}

function slugify(value: string, fallback = 'general'): string {
  const slug = normalizeText(value)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return slug || fallback;
}

function trimOrNull(value: string | null | undefined): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function clampDecimal14_4(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) {
    return null;
  }
  const clamped = Math.max(0, Math.min(value, 9_999_999_999.9999));
  return Math.round(clamped * 10_000) / 10_000;
}

function normalizeTaxRate(value: number | null | undefined): number {
  const num = toFiniteNumber(value);
  if (num === null) {
    return 15;
  }
  const clamped = Math.max(0, Math.min(num, 100));
  return Math.round(clamped * 100) / 100;
}

function parseAdditionalSpecs(raw: string | null | undefined): Record<string, unknown> {
  if (!raw || !raw.trim()) {
    return {};
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function parseStock(variant: AltosaVariantDto): number {
  const fromSpecs = variant.especificaciones?.stock;
  const fallback =
    fromSpecs !== undefined
      ? fromSpecs
      : parseAdditionalSpecs(variant.especificacionesAdicionales).stock;
  const numeric = toFiniteNumber(fallback);
  if (numeric === null) {
    return 0;
  }
  return Math.max(0, Math.trunc(numeric));
}

function normalizeValidation(value: string | null | undefined): KbValidationStatus {
  const text = (value ?? '').toLowerCase();
  if (text.includes('inactiv') || text.includes('anulad')) {
    return 'PENDIENTE';
  }
  if (text.includes('activo') || text.includes('aprob')) {
    return 'APROBADO';
  }
  if (text.includes('correc') || text.includes('incomplet')) {
    return 'REQUIERE_CORRECCION';
  }
  if (text.includes('sin precio') || text.includes('sin_precio')) {
    return 'SIN_PRECIO';
  }
  return 'PENDIENTE';
}

function aggregateValidation(states: Array<string | null | undefined>): KbValidationStatus {
  const statuses = states.map((state) => normalizeValidation(state));
  if (statuses.includes('REQUIERE_CORRECCION')) {
    return 'REQUIERE_CORRECCION';
  }
  if (statuses.includes('PENDIENTE')) {
    return 'PENDIENTE';
  }
  if (statuses.includes('SIN_PRECIO')) {
    return 'SIN_PRECIO';
  }
  return 'APROBADO';
}

function isProductActive(product: AltosaProductDto): boolean {
  const estadoId = product.estado?.id;
  return product.isActive === true && estadoId !== 2 && estadoId !== 3;
}

function isVariantActive(variant: AltosaVariantDto): boolean {
  const estadoId = variant.estado?.id;
  return variant.isActive === true && estadoId !== 2 && estadoId !== 3;
}

function buildKeywords(product: AltosaProductDto, activeVariants: AltosaVariantDto[]): string[] {
  if (Array.isArray(product.keywords) && product.keywords.length > 0) {
    const cleaned = product.keywords
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter((item) => item.length > 0);
    if (cleaned.length > 0) {
      return Array.from(new Set(cleaned));
    }
  }

  const parts = new Set<string>();
  const add = (value: string | null | undefined) => {
    const cleaned = trimOrNull(value);
    if (cleaned) {
      parts.add(cleaned);
    }
  };

  add(product.nombre);
  add(product.categoria?.nombre);
  add(product.subcategoria?.nombre);
  add(product.usoRecomendado);
  for (const variante of activeVariants) {
    add(variante.nombre);
    add(variante.color);
  }
  return Array.from(parts);
}

function buildSpecsJson(
  variant: AltosaVariantDto
): Prisma.InputJsonValue | typeof Prisma.DbNull {
  const entries: Record<string, unknown> = {};

  if (variant.especificaciones && typeof variant.especificaciones === 'object') {
    for (const [key, value] of Object.entries(variant.especificaciones)) {
      if (value !== undefined && value !== null && value !== '') {
        entries[key] = value;
      }
    }
  }

  const medidas = variant.medidas;
  const numericEntries: Array<[string, number | null | undefined]> = [
    ['ancho_total_cm', medidas?.anchoTotalCm],
    ['profundidad_asiento_cm', medidas?.profundidadAsientoCm],
    ['ancho_asiento_cm', medidas?.anchoAsientoCm],
    ['peso_kg', medidas?.pesoKg],
    ['garantia_meses', variant.garantia?.meses],
  ];
  for (const [key, value] of numericEntries) {
    const num = toFiniteNumber(value);
    if (num !== null) {
      entries[key] = num;
    }
  }

  const textEntries: Array<[string, string | number | null | undefined]> = [
    ['altura_total_cm', medidas?.alturaTotalCm],
    ['altura_asiento_cm', medidas?.alturaAsientoCm],
    ['material', variant.material],
    ['tapizado', variant.tapizado],
    ['estructura', variant.estructura],
    ['mecanismo', variant.mecanismo],
    ['proteccion_uv', variant.proteccionUv],
    ['resistencia_intemperie', variant.resistenciaIntemperie],
    ['apilable', variant.apilable],
    ['brazos', variant.brazos],
    ['soporte_lumbar', variant.soporteLumbar],
    ['cabecera', variant.cabecera],
    ['uso_recomendado', variant.usoRecomendado],
    ['especificaciones_adicionales', variant.especificacionesAdicionales],
    ['garantia_especial', variant.garantia?.especial],
    ['garantia_observaciones', variant.garantia?.observaciones],
    ['catalogo_keyword', variant.catalogo?.keyword],
    ['catalogo_archivo', variant.catalogo?.archivo],
    ['catalogo_drive_url', variant.catalogo?.driveUrl],
    ['imagen_url', variant.imagenUrl],
    ['url_producto', variant.urlProducto],
  ];
  for (const [key, value] of textEntries) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      entries[key] = String(value);
    } else if (typeof value === 'string') {
      const cleaned = trimOrNull(value);
      if (cleaned) {
        entries[key] = cleaned;
      }
    }
  }

  return Object.keys(entries).length > 0
    ? (entries as Prisma.InputJsonValue)
    : Prisma.DbNull;
}

function buildAttributesJson(
  variant: AltosaVariantDto
): Prisma.InputJsonValue | typeof Prisma.DbNull {
  const attrs: Record<string, unknown> = {};

  const color = trimOrNull(variant.color);
  const material = trimOrNull(variant.material);
  const tapizado = trimOrNull(variant.tapizado);
  const estructura = trimOrNull(variant.estructura);

  if (color) attrs.color = color;
  if (material) attrs.material = material;
  if (tapizado) attrs.tapizado = tapizado;
  if (estructura) attrs.estructura = estructura;

  const medidas = variant.medidas;
  if (medidas) {
    const cleanedMedidas: Record<string, string | number> = {};
    const anchoTotalCm = toFiniteNumber(medidas.anchoTotalCm);
    const profundidadAsientoCm = toFiniteNumber(medidas.profundidadAsientoCm);
    const anchoAsientoCm = toFiniteNumber(medidas.anchoAsientoCm);
    const pesoKg = toFiniteNumber(medidas.pesoKg);

    if (anchoTotalCm !== null) cleanedMedidas.anchoTotalCm = anchoTotalCm;
    if (profundidadAsientoCm !== null) {
      cleanedMedidas.profundidadAsientoCm = profundidadAsientoCm;
    }
    if (anchoAsientoCm !== null) cleanedMedidas.anchoAsientoCm = anchoAsientoCm;
    if (pesoKg !== null) cleanedMedidas.pesoKg = pesoKg;

    if (medidas.alturaTotalCm !== null && medidas.alturaTotalCm !== undefined) {
      const alturaTotal = String(medidas.alturaTotalCm).trim();
      if (alturaTotal) cleanedMedidas.alturaTotalCm = alturaTotal;
    }
    if (medidas.alturaAsientoCm !== null && medidas.alturaAsientoCm !== undefined) {
      const alturaAsiento = String(medidas.alturaAsientoCm).trim();
      if (alturaAsiento) cleanedMedidas.alturaAsientoCm = alturaAsiento;
    }

    if (Object.keys(cleanedMedidas).length > 0) {
      attrs.medidas = cleanedMedidas;
    }
  }

  return Object.keys(attrs).length > 0
    ? (attrs as Prisma.InputJsonValue)
    : Prisma.DbNull;
}

function mergeCustomFields(
  existingCustomFields: Prisma.JsonValue | null | undefined,
  altosaPayload: Record<string, unknown>
): Prisma.InputJsonValue {
  const base =
    existingCustomFields &&
    typeof existingCustomFields === 'object' &&
    !Array.isArray(existingCustomFields)
      ? { ...(existingCustomFields as Record<string, unknown>) }
      : {};
  base.altosa = altosaPayload;
  return base as Prisma.InputJsonValue;
}

// ---------------------------------------------------------------------------
// Cliente HTTP standalone hacia Altosa API
// ---------------------------------------------------------------------------

function getAltosaConfig(): { apiUrl: string; apiKey: string } {
  const apiUrl = trimOrNull(process.env.ALTOSA_API_URL);
  const apiKey = trimOrNull(process.env.ALTOSA_API_KEY);

  const missing: string[] = [];
  if (!apiUrl) missing.push('ALTOSA_API_URL');
  if (!apiKey) missing.push('ALTOSA_API_KEY');
  if (!trimOrNull(process.env.DATABASE_URL)) missing.push('DATABASE_URL');

  if (missing.length > 0) {
    throw new Error(
      `Faltan variables de entorno requeridas: ${missing.join(', ')}. ` +
        `Configúralas en backend/.env o pásalas al ejecutar el comando.`
    );
  }

  return {
    apiUrl: apiUrl as string,
    apiKey: apiKey as string,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchAltosaPage(
  apiUrl: string,
  apiKey: string,
  page: number
): Promise<AltosaApiResponse<AltosaProductDto[]>> {
  const url = new URL('/api/v1/products', apiUrl);
  url.searchParams.set('page', String(page));
  url.searchParams.set('pageSize', String(PAGE_SIZE));
  url.searchParams.set('active', 'true');
  url.searchParams.set('withVariants', 'true');
  url.searchParams.set('includeInactiveVariants', 'false');

  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_RETRY_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'x-api-key': apiKey,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });

      if (response.status >= 500) {
        const bodyText = await response.text().catch(() => '');
        throw new Error(
          `HTTP ${response.status} desde Altosa API en página ${page}: ${bodyText.slice(0, 200)}`
        );
      }

      const body = (await response.json().catch(() => null)) as
        | AltosaApiResponse<AltosaProductDto[]>
        | null;

      if (!response.ok || !body?.success || !Array.isArray(body.data)) {
        const detail = body?.message ?? `HTTP ${response.status}`;
        const err = new Error(`Error del API de Altosa en página ${page}: ${detail}`);
        // Errores 4xx no se reintentan.
        if (response.status >= 400 && response.status < 500) {
          throw Object.assign(err, { noRetry: true });
        }
        throw err;
      }

      return body;
    } catch (error) {
      lastError = error;
      if (
        error &&
        typeof error === 'object' &&
        'noRetry' in error &&
        (error as { noRetry?: boolean }).noRetry
      ) {
        throw error;
      }
      if (attempt === MAX_RETRY_ATTEMPTS) {
        break;
      }
      const delayMs = RETRY_BASE_DELAY_MS * 2 ** (attempt - 1);
      const message = error instanceof Error ? error.message : String(error);
      console.warn(
        `[Aviso] Reintento ${attempt}/${MAX_RETRY_ATTEMPTS - 1} en página ${page} tras ${delayMs}ms (${message})`
      );
      await sleep(delayMs);
    } finally {
      clearTimeout(timeout);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`No se pudo consultar la página ${page} del API de Altosa.`);
}

async function fetchAllActiveProductsFromApi(
  apiUrl: string,
  apiKey: string
): Promise<AltosaProductDto[]> {
  const all: AltosaProductDto[] = [];
  let page = 1;

  for (;;) {
    const response = await fetchAltosaPage(apiUrl, apiKey, page);
    all.push(...response.data);

    const totalPages = response.meta?.totalPages ?? 1;
    console.log(
      `[API] Página ${page}/${totalPages} recibida (${response.data.length} productos, acumulado: ${all.length})`
    );

    if (page >= totalPages) {
      break;
    }
    page += 1;
  }

  return all;
}

// ---------------------------------------------------------------------------
// Resolución multi-tenant de la empresa Altosa
// ---------------------------------------------------------------------------

interface ResolvedCompany {
  id: string;
  name: string;
  slug: string;
}

async function resolveAltosaCompany(
  prisma: PrismaClient,
  options: CliOptions
): Promise<ResolvedCompany> {
  if (options.companyId) {
    const byId = await prisma.company.findFirst({
      where: { id: options.companyId, deletedAt: null },
      select: { id: true, name: true, slug: true },
    });
    if (byId) {
      return byId;
    }
    const available = await prisma.company.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, slug: true },
      orderBy: { createdAt: 'asc' },
    });
    throw new Error(
      `No se encontró una empresa activa con id="${options.companyId}".\n` +
        `Empresas disponibles:\n${available.map((c) => `  - ${c.name} (slug: ${c.slug}, id: ${c.id})`).join('\n') || '  (ninguna)'}`
    );
  }

  if (options.companySlug) {
    const bySlug = await prisma.company.findFirst({
      where: {
        slug: { equals: options.companySlug, mode: 'insensitive' },
        deletedAt: null,
      },
      select: { id: true, name: true, slug: true },
    });
    if (bySlug) {
      return bySlug;
    }
    const available = await prisma.company.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, slug: true },
      orderBy: { createdAt: 'asc' },
    });
    throw new Error(
      `No se encontró una empresa activa con slug="${options.companySlug}".\n` +
        `Empresas disponibles:\n${available.map((c) => `  - ${c.name} (slug: ${c.slug}, id: ${c.id})`).join('\n') || '  (ninguna)'}`
    );
  }

  const exactSlug = await prisma.company.findFirst({
    where: {
      slug: { equals: 'altosa', mode: 'insensitive' },
      deletedAt: null,
    },
    select: { id: true, name: true, slug: true },
  });
  if (exactSlug) {
    return exactSlug;
  }

  const fuzzy = await prisma.company.findFirst({
    where: {
      deletedAt: null,
      OR: [
        { slug: { contains: 'altosa', mode: 'insensitive' } },
        { name: { contains: 'altosa', mode: 'insensitive' } },
        { legalName: { contains: 'altosa', mode: 'insensitive' } },
      ],
    },
    select: { id: true, name: true, slug: true },
    orderBy: { createdAt: 'asc' },
  });
  if (fuzzy) {
    return fuzzy;
  }

  const available = await prisma.company.findMany({
    where: { deletedAt: null },
    select: { id: true, name: true, slug: true },
    orderBy: { createdAt: 'asc' },
  });
  const listText =
    available.length > 0
      ? available.map((c) => `  - ${c.name} (slug: ${c.slug}, id: ${c.id})`).join('\n')
      : '  (ninguna empresa registrada)';

  throw new Error(
    `No se encontró automáticamente la empresa "Altosa" en la tabla companies.\n` +
      `Empresas disponibles:\n${listText}\n` +
      `Vuelve a ejecutar indicando --company-id=<id> o --company-slug=<slug>.`
  );
}

// ---------------------------------------------------------------------------
// Proceso de migración
// ---------------------------------------------------------------------------

interface MigrationCounters {
  apiProductsRead: number;
  inactiveProductsIgnored: number;
  activeProductsProcessed: number;
  inactiveVariantsIgnored: number;
  activeVariantsProcessed: number;
  categoriesCreated: number;
  categoriesReused: number;
  productsCreated: number;
  productsUpdated: number;
  productsSkipped: number;
  productsFailed: number;
  variantsCreated: number;
  variantsUpdated: number;
  variantsSkipped: number;
  variantsFailed: number;
  productsWithoutVariants: number;
}

interface FailureDetail {
  altosaProductId: number;
  name: string;
  variantCount: number;
  error: string;
}

interface ProductTxResult {
  categoryAction: 'created' | 'reused' | 'none';
  categorySlug: string | null;
  categoryId: string | null;
  productAction: 'created' | 'updated' | 'skipped';
  variantsCreated: number;
  variantsUpdated: number;
  variantsSkipped: number;
  assignedVariantSkus: string[];
  skuWarnings: string[];
}

async function resolveCategoryInTx(
  tx: Prisma.TransactionClient,
  companyId: string,
  rawCategoryName: string | null | undefined,
  categoryCache: Map<string, string>,
  dryRun: boolean
): Promise<{ id: string | null; slug: string | null; action: 'created' | 'reused' | 'none' }> {
  const categoryName = trimOrNull(rawCategoryName);
  if (!categoryName) {
    return { id: null, slug: null, action: 'none' };
  }

  const slug = slugify(categoryName);
  const cachedId = categoryCache.get(slug);
  if (cachedId) {
    return { id: cachedId, slug, action: 'reused' };
  }

  const existing = await tx.category.findUnique({
    where: { companyId_slug: { companyId, slug } },
    select: { id: true, name: true, isActive: true, deletedAt: true },
  });

  if (existing) {
    if (!dryRun && (!existing.isActive || existing.deletedAt !== null || existing.name !== categoryName)) {
      await tx.category.update({
        where: { id: existing.id },
        data: { name: categoryName, isActive: true, deletedAt: null },
      });
    }
    return { id: existing.id, slug, action: 'reused' };
  }

  if (dryRun) {
    return { id: null, slug, action: 'created' };
  }

  const created = await tx.category.create({
    data: {
      companyId,
      name: categoryName,
      slug,
      isActive: true,
    },
    select: { id: true },
  });

  return { id: created.id, slug, action: 'created' };
}

async function migrateSingleProduct(
  prisma: PrismaClient,
  companyId: string,
  product: AltosaProductDto,
  activeVariants: AltosaVariantDto[],
  options: CliOptions,
  syncTimestamp: Date,
  categoryCache: Map<string, string>,
  usedVariantSkus: Set<string>
): Promise<ProductTxResult> {
  const parentSku = `ALT-${product.id}`;
  const productSourceKey = `altosa:product:${product.id}`;

  const activePrices = activeVariants
    .map((variant) => clampDecimal14_4(toFiniteNumber(variant.precioUsd)))
    .filter((price): price is number => price !== null);
  const minSalePrice = activePrices.length > 0 ? Math.min(...activePrices) : 0;

  const firstImage =
    activeVariants
      .map((variant) => trimOrNull(variant.imagenUrl))
      .find((url): url is string => url !== null) ?? null;
  const firstSourceUrl =
    activeVariants
      .map((variant) => trimOrNull(variant.urlProducto))
      .find((url): url is string => url !== null) ?? null;

  const categoryName = trimOrNull(product.categoria?.nombre);
  const subcategoryName = trimOrNull(product.subcategoria?.nombre);
  const keywords = buildKeywords(product, activeVariants);
  const validation = aggregateValidation([
    product.estado?.estado,
    ...activeVariants.map((variant) => variant.estado?.estado),
  ]);

  const productAltosaMeta: Record<string, unknown> = {
    productId: product.id,
    categoryId: product.categoria?.id ?? null,
    subcategoryId: product.subcategoria?.id ?? null,
    estadoId: product.estado?.id ?? null,
    estado: product.estado?.estado ?? null,
    permiteRag: product.estado?.permiteRag ?? null,
    kommoTemplateId: product.kommoTemplateId ?? null,
    updatedAt: product.updatedAt ?? null,
  };

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.company_id', ${companyId}, true)`;

    const categoryResult = await resolveCategoryInTx(
      tx,
      companyId,
      categoryName,
      categoryCache,
      options.dryRun
    );

    const existingProduct =
      (await tx.product.findFirst({
        where: { companyId, sourceRowKey: productSourceKey },
      })) ??
      (await tx.product.findUnique({
        where: { companyId_sku: { companyId, sku: parentSku } },
      }));

    let parentId: string | null = existingProduct?.id ?? null;
    let productAction: 'created' | 'updated' | 'skipped';

    const commonProductData = {
      name: product.nombre.trim(),
      line: categoryName,
      categoryName,
      subcategory: subcategoryName,
      categoryId: categoryResult.id,
      description: trimOrNull(product.usoRecomendado),
      commercialDescription: trimOrNull(product.descripcion),
      keywords,
      salePrice: minSalePrice,
      imageUrl: firstImage,
      thumbnailUrl: firstImage,
      sourceUrl: firstSourceUrl,
      validation,
      syncStatus: 'SINCRONIZADO' as KbSyncStatus,
      sourceRowKey: productSourceKey,
      lastSyncedAt: syncTimestamp,
      isActive: true,
      deletedAt: null,
      customFields: mergeCustomFields(existingProduct?.customFields, productAltosaMeta),
    };

    if (!existingProduct) {
      productAction = 'created';
      if (!options.dryRun) {
        const created = await tx.product.create({
          data: {
            companyId,
            sku: parentSku,
            ...commonProductData,
          },
          select: { id: true },
        });
        parentId = created.id;
      }
    } else if (options.skipExisting) {
      productAction = 'skipped';
    } else {
      productAction = 'updated';
      if (!options.dryRun) {
        const updated = await tx.product.update({
          where: { id: existingProduct.id },
          data: commonProductData,
          select: { id: true },
        });
        parentId = updated.id;
      }
    }

    let variantsCreated = 0;
    let variantsUpdated = 0;
    let variantsSkipped = 0;
    const assignedVariantSkus: string[] = [];
    const skuWarnings: string[] = [];

    for (let index = 0; index < activeVariants.length; index += 1) {
      const variante = activeVariants[index];
      if (!variante) {
        continue;
      }

      const variantSourceKey = `altosa:variant:${variante.id}`;
      const baseSku = trimOrNull(variante.sku) ?? `${parentSku}-V${index + 1}`;

      const existingBySourceKey = await tx.productVariant.findFirst({
        where: { companyId, sourceRowKey: variantSourceKey },
      });

      let existingVariant = existingBySourceKey;
      let resolvedSku = baseSku;

      if (!existingVariant) {
        const bySku = await tx.productVariant.findUnique({
          where: { companyId_sku: { companyId, sku: baseSku } },
        });

        const sameLogicalVariant =
          bySku !== null &&
          (bySku.sourceRowKey === null ||
            bySku.sourceRowKey === variantSourceKey ||
            (parentId !== null && bySku.productId === parentId && !bySku.sourceRowKey?.startsWith('altosa:variant:')));

        if (sameLogicalVariant && bySku) {
          existingVariant = bySku;
          resolvedSku = bySku.sku;
        } else if (bySku !== null) {
          resolvedSku = `${baseSku}-ALT${variante.id}`;
          skuWarnings.push(
            `SKU duplicado "${baseSku}" (Altosa variante ${variante.id} en producto ${product.id}); se asignó "${resolvedSku}".`
          );
        }
      } else {
        // Si la variante ya existe por sourceRowKey, preservar/actualizar al SKU base salvo colisión.
        if (existingVariant.sku !== baseSku) {
          const conflicting = await tx.productVariant.findUnique({
            where: { companyId_sku: { companyId, sku: baseSku } },
            select: { id: true },
          });
          if (!conflicting || conflicting.id === existingVariant.id) {
            resolvedSku = baseSku;
          } else {
            resolvedSku = existingVariant.sku;
            skuWarnings.push(
              `SKU "${baseSku}" en uso por otra variante; variante Altosa ${variante.id} conserva "${existingVariant.sku}".`
            );
          }
        }
      }

      if (usedVariantSkus.has(resolvedSku)) {
        const candidate = `${resolvedSku}-ALT${variante.id}`;
        if (resolvedSku !== candidate) {
          skuWarnings.push(
            `Colisión de SKU en lote "${resolvedSku}" (Altosa variante ${variante.id}); se ajustó a "${candidate}".`
          );
          resolvedSku = candidate;
        }
      }

      const rawPrice = clampDecimal14_4(toFiniteNumber(variante.precioUsd));
      const variantAltosaMeta: Record<string, unknown> = {
        variantId: variante.id,
        estadoId: variante.estado?.id ?? null,
        estado: variante.estado?.estado ?? null,
        permiteRag: variante.estado?.permiteRag ?? null,
        ivaUsd: toFiniteNumber(variante.ivaUsd),
        precioConIva: toFiniteNumber(variante.precioConIva),
        descripcionContifico: trimOrNull(variante.descripcionContifico),
        contificoId: trimOrNull(variante.contificoId),
        contificoSku: trimOrNull(variante.contificoSku),
        contificoMappingLocked: variante.contificoMappingLocked ?? false,
        metaRetailerId: trimOrNull(variante.metaRetailerId),
        metaMappingLocked: variante.metaMappingLocked ?? false,
        kommoTemplateId: trimOrNull(variante.kommoTemplateId),
        garantiaId: variante.garantia?.id ?? null,
        catalogoId: variante.catalogo?.id ?? null,
        urlProducto: trimOrNull(variante.urlProducto),
        updatedAt: variante.updatedAt ?? null,
      };

      const variantData = {
        sku: resolvedSku,
        name:
          trimOrNull(variante.nombre) ??
          trimOrNull(variante.color) ??
          `Variante ${index + 1}`,
        color: trimOrNull(variante.color),
        colorHex: resolveColorHex(variante.color),
        price: rawPrice,
        salePrice: rawPrice ?? 0,
        taxRate: normalizeTaxRate(variante.porcentajeIva),
        stock: parseStock(variante),
        imageUrl: trimOrNull(variante.imagenUrl),
        description: trimOrNull(variante.descripcion),
        isActive: true,
        deletedAt: null,
        sortOrder: index,
        sourceRowKey: variantSourceKey,
        especificaciones: buildSpecsJson(variante),
        attributes: buildAttributesJson(variante),
        customFields: mergeCustomFields(existingVariant?.customFields, variantAltosaMeta),
      };

      if (!existingVariant) {
        variantsCreated += 1;
        if (!options.dryRun && parentId) {
          await tx.productVariant.create({
            data: {
              companyId,
              productId: parentId,
              ...variantData,
            },
          });
        }
      } else if (options.skipExisting) {
        variantsSkipped += 1;
      } else {
        variantsUpdated += 1;
        if (!options.dryRun && parentId) {
          await tx.productVariant.update({
            where: { id: existingVariant.id },
            data: {
              productId: parentId,
              ...variantData,
            },
          });
        }
      }

      assignedVariantSkus.push(resolvedSku);
    }

    return {
      categoryAction: categoryResult.action,
      categorySlug: categoryResult.slug,
      categoryId: categoryResult.id,
      productAction,
      variantsCreated,
      variantsUpdated,
      variantsSkipped,
      assignedVariantSkus,
      skuWarnings,
    };
  });
}

async function run(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }

  const { apiUrl, apiKey } = getAltosaConfig();
  const prisma = new PrismaClient();

  try {
    const modeLabel = options.dryRun
      ? 'DRY-RUN (simulación, sin cambios en BD)'
      : options.skipExisting
        ? 'SKIP-EXISTING (solo inserciones)'
        : 'UPSERT (inserciones y actualizaciones)';

    const company = await resolveAltosaCompany(prisma, options);
    console.log(`=== Migración de productos Altosa -> ERP ===`);
    console.log(`Modo:       ${modeLabel}`);
    console.log(`Origen API: ${apiUrl}`);
    console.log(`Empresa:    ${company.name} (slug: ${company.slug}, id: ${company.id})`);
    console.log(`Filtro:     Solo productos y variantes ACTIVOS`);
    console.log(`Lote:       ${options.batchSize} productos/lote`);
    if (options.limit) {
      console.log(`Límite:     Primeros ${options.limit} productos activos`);
    }
    console.log('');

    const rawProducts = await fetchAllActiveProductsFromApi(apiUrl, apiKey);

    const counters: MigrationCounters = {
      apiProductsRead: rawProducts.length,
      inactiveProductsIgnored: 0,
      activeProductsProcessed: 0,
      inactiveVariantsIgnored: 0,
      activeVariantsProcessed: 0,
      categoriesCreated: 0,
      categoriesReused: 0,
      productsCreated: 0,
      productsUpdated: 0,
      productsSkipped: 0,
      productsFailed: 0,
      variantsCreated: 0,
      variantsUpdated: 0,
      variantsSkipped: 0,
      variantsFailed: 0,
      productsWithoutVariants: 0,
    };

    const filteredActive: Array<{
      product: AltosaProductDto;
      activeVariants: AltosaVariantDto[];
    }> = [];

    for (const product of rawProducts) {
      if (!isProductActive(product)) {
        counters.inactiveProductsIgnored += 1;
        continue;
      }

      const rawVariants = Array.isArray(product.variantes) ? product.variantes : [];
      const activeVariants = rawVariants.filter((variant) => {
        if (!isVariantActive(variant)) {
          counters.inactiveVariantsIgnored += 1;
          return false;
        }
        return true;
      });

      filteredActive.push({ product, activeVariants });
    }

    const targets = options.limit ? filteredActive.slice(0, options.limit) : filteredActive;
    const totalBatches = Math.max(1, Math.ceil(targets.length / options.batchSize));
    const syncTimestamp = new Date();
    const categoryCache = new Map<string, string>();
    const dryRunSeenCategories = new Set<string>();
    const usedVariantSkus = new Set<string>();
    const failures: FailureDetail[] = [];

    console.log(
      `\nProductos activos seleccionados: ${targets.length} ` +
        `(${counters.inactiveProductsIgnored} productos inactivos ignorados, ` +
        `${counters.inactiveVariantsIgnored} variantes inactivas ignoradas)\n`
    );

    for (let start = 0; start < targets.length; start += options.batchSize) {
      const batchIndex = Math.floor(start / options.batchSize) + 1;
      const batch = targets.slice(start, start + options.batchSize);

      for (const entry of batch) {
        const { product, activeVariants } = entry;
        counters.activeProductsProcessed += 1;
        counters.activeVariantsProcessed += activeVariants.length;

        if (activeVariants.length === 0) {
          counters.productsWithoutVariants += 1;
        }

        try {
          const result = await migrateSingleProduct(
            prisma,
            company.id,
            product,
            activeVariants,
            options,
            syncTimestamp,
            categoryCache,
            usedVariantSkus
          );

          for (const warning of result.skuWarnings) {
            console.warn(`  [SKU] ${warning}`);
          }

          for (const sku of result.assignedVariantSkus) {
            usedVariantSkus.add(sku);
          }

          if (result.categorySlug) {
            if (result.categoryId) {
              if (!categoryCache.has(result.categorySlug)) {
                categoryCache.set(result.categorySlug, result.categoryId);
                if (result.categoryAction === 'created') {
                  counters.categoriesCreated += 1;
                } else if (result.categoryAction === 'reused') {
                  counters.categoriesReused += 1;
                }
              }
            } else if (options.dryRun && !dryRunSeenCategories.has(result.categorySlug)) {
              dryRunSeenCategories.add(result.categorySlug);
              if (result.categoryAction === 'created') {
                counters.categoriesCreated += 1;
              } else if (result.categoryAction === 'reused') {
                counters.categoriesReused += 1;
              }
            }
          }

          if (result.productAction === 'created') counters.productsCreated += 1;
          else if (result.productAction === 'updated') counters.productsUpdated += 1;
          else counters.productsSkipped += 1;

          counters.variantsCreated += result.variantsCreated;
          counters.variantsUpdated += result.variantsUpdated;
          counters.variantsSkipped += result.variantsSkipped;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          counters.productsFailed += 1;
          counters.variantsFailed += activeVariants.length;
          failures.push({
            altosaProductId: product.id,
            name: product.nombre,
            variantCount: activeVariants.length,
            error: message,
          });
          console.error(
            `  [ERROR] Producto Altosa #${product.id} ("${product.nombre}") falló: ${message}`
          );
        }
      }

      console.log(
        `[Lote ${batchIndex}/${totalBatches}] ` +
          `Procesados: ${counters.activeProductsProcessed}/${targets.length} | ` +
          `Productos (+${counters.productsCreated} / ~${counters.productsUpdated} / =${counters.productsSkipped} / x${counters.productsFailed}) | ` +
          `Variantes (+${counters.variantsCreated} / ~${counters.variantsUpdated} / =${counters.variantsSkipped} / x${counters.variantsFailed})`
      );
    }

    const prefix = options.dryRun ? '[DRY-RUN] ' : '';
    console.log(`\n=== ${prefix}Resumen final de migración ===`);
    console.log(`Empresa destino:    ${company.name} (id: ${company.id})`);
    console.log(`Origen (API):`);
    console.log(`  Productos leídos:            ${counters.apiProductsRead}`);
    console.log(`  Productos activos:           ${counters.activeProductsProcessed} (${counters.productsWithoutVariants} sin variantes activas)`);
    console.log(`  Productos inactivos omit.:   ${counters.inactiveProductsIgnored}`);
    console.log(`  Variantes activas:           ${counters.activeVariantsProcessed}`);
    console.log(`  Variantes inactivas omit.:   ${counters.inactiveVariantsIgnored}`);
    console.log(`Categorías (categories):`);
    console.log(`  Creadas:                     ${counters.categoriesCreated}`);
    console.log(`  Reutilizadas:                ${counters.categoriesReused}`);
    console.log(`Productos (products):`);
    console.log(`  Insertados:                  ${counters.productsCreated}`);
    console.log(`  Actualizados:                ${counters.productsUpdated}`);
    console.log(`  Omitidos (sin cambios):      ${counters.productsSkipped}`);
    console.log(`  Fallidos:                    ${counters.productsFailed}`);
    console.log(`Variantes (product_variants):`);
    console.log(`  Insertadas:                  ${counters.variantsCreated}`);
    console.log(`  Actualizadas:                ${counters.variantsUpdated}`);
    console.log(`  Omitidas (sin cambios):      ${counters.variantsSkipped}`);
    console.log(`  Fallidas:                    ${counters.variantsFailed}`);

    if (failures.length > 0) {
      console.error(`\nDetalle de fallos (${failures.length}):`);
      for (const failure of failures) {
        console.error(
          `  - Altosa #${failure.altosaProductId} "${failure.name}" (${failure.variantCount} variantes): ${failure.error}`
        );
      }
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
}

run().catch((error: unknown) => {
  console.error('\nERROR FATAL:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
