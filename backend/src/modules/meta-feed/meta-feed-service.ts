import type { MetaCatalogFeed } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '../../config/database';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { getMetaFeedResponse } from '../../integrations/altosa/altosa-service';
import { ApiError } from '../../utils/api-error';
import {
  decryptMetaFeedSecret,
  encryptMetaFeedSecret,
  generateMetaFeedPassword,
  hashMetaFeedCsv,
  safeEqualText,
} from './meta-feed-crypto';

const FEED_ID = 'default';
const FEED_USERNAME = 'altosa_meta_feed';
const FEED_SCOPE = 'published' as const;
const GENERATION_STALE_MS = 2 * 60 * 1000;
const MAX_ERROR_LENGTH = 1000;
const EXPECTED_HEADER = [
  'id',
  'title',
  'description',
  'availability',
  'condition',
  'price',
  'link',
  'image_link',
].join(',');

export type MetaFeedPublicStatus = 'active' | 'generating' | 'error';

export interface MetaFeedStatusDto {
  feedUrl: string;
  username: string;
  password: string;
  status: MetaFeedPublicStatus;
  stale: boolean;
  lastGeneratedAt: string | null;
  lastDownloadedAt: string | null;
  rows: number;
  skipped: number;
  lastError: string | null;
  cacheTtlSeconds: number;
}

export interface MetaFeedContent {
  feed: MetaCatalogFeed;
  servedStale: boolean;
}

let regenerationPromise: Promise<MetaCatalogFeed> | null = null;

export function getMetaFeedUrl(): string {
  return `${env.APP_PUBLIC_URL.replace(/\/+$/, '')}/api/integrations/meta/catalog.csv`;
}

function truncateError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.slice(0, MAX_ERROR_LENGTH);
}

async function getOrCreateConfig(): Promise<MetaCatalogFeed> {
  const existing = await prisma.metaCatalogFeed.findUnique({
    where: { id: FEED_ID },
  });
  if (existing) {
    return existing;
  }

  await prisma.metaCatalogFeed.upsert({
    where: { id: FEED_ID },
    update: {},
    create: {
      id: FEED_ID,
      username: FEED_USERNAME,
      passwordEncrypted: encryptMetaFeedSecret(generateMetaFeedPassword()),
      scope: FEED_SCOPE,
      status: 'READY',
      stale: true,
    },
  });

  return prisma.metaCatalogFeed.findUniqueOrThrow({ where: { id: FEED_ID } });
}

async function readPassword(
  feed: MetaCatalogFeed
): Promise<{ feed: MetaCatalogFeed; password: string }> {
  try {
    return { feed, password: decryptMetaFeedSecret(feed.passwordEncrypted) };
  } catch (error) {
    logger.warn(
      { err: error },
      'No se pudo descifrar la contraseña del feed Meta; se regenera automáticamente'
    );
    const password = generateMetaFeedPassword();
    const updated = await prisma.metaCatalogFeed.update({
      where: { id: FEED_ID },
      data: { passwordEncrypted: encryptMetaFeedSecret(password) },
    });
    return { feed: updated, password };
  }
}

function toPublicStatus(
  feed: MetaCatalogFeed,
  password: string
): MetaFeedStatusDto {
  const status: MetaFeedPublicStatus =
    feed.status === 'GENERATING'
      ? 'generating'
      : feed.status === 'ERROR'
        ? 'error'
        : 'active';
  return {
    feedUrl: getMetaFeedUrl(),
    username: feed.username,
    password,
    status,
    stale: feed.stale,
    lastGeneratedAt: feed.generatedAt?.toISOString() ?? null,
    lastDownloadedAt: feed.lastDownloadedAt?.toISOString() ?? null,
    rows: feed.rows,
    skipped: feed.skipped,
    lastError: feed.lastError,
    cacheTtlSeconds: env.META_FEED_CACHE_TTL_SECONDS,
  };
}

export async function getStatus(): Promise<MetaFeedStatusDto> {
  const config = await getOrCreateConfig();
  const { feed, password } = await readPassword(config);
  return toPublicStatus(feed, password);
}

export async function validateBasicCredentials(
  username: string,
  password: string
): Promise<boolean> {
  const config = await getOrCreateConfig();
  const { feed, password: storedPassword } = await readPassword(config);
  const userOk = safeEqualText(username, feed.username);
  const passwordOk = safeEqualText(password, storedPassword);
  return userOk && passwordOk;
}

export async function markStale(): Promise<void> {
  await prisma.metaCatalogFeed.updateMany({
    where: { id: FEED_ID },
    data: { stale: true },
  });
}

export function markStaleInBackground(): void {
  void markStale().catch((error: unknown) => {
    logger.warn({ err: error }, 'No se pudo marcar el feed Meta como desactualizado');
  });
}

export async function recordDownload(): Promise<void> {
  try {
    await prisma.metaCatalogFeed.update({
      where: { id: FEED_ID },
      data: { lastDownloadedAt: new Date() },
    });
  } catch (error) {
    logger.warn({ err: error }, 'No se pudo registrar la descarga del feed Meta');
  }
}

function validateAndCountCsv(csv: string): { rows: number; etag: string } {
  const normalized = csv.replace(/^\uFEFF/, '');
  const lines = normalized.split(/\r?\n/);
  const header = (lines[0] ?? '').trim();
  const headerColumns = header.split(',').slice(0, 8).join(',').trim();
  if (headerColumns !== EXPECTED_HEADER) {
    throw new ApiError(
      StatusCodes.SERVICE_UNAVAILABLE,
      'El generador de Altosa devolvió un CSV con un encabezado inesperado.',
      'META_FEED_INVALID_HEADER'
    );
  }
  const dataLines = lines.slice(1).filter((line) => line.trim().length > 0);
  if (dataLines.length === 0) {
    throw new ApiError(
      StatusCodes.SERVICE_UNAVAILABLE,
      'El generador de Altosa devolvió un catálogo vacío; se conserva la última versión válida.',
      'META_FEED_EMPTY'
    );
  }
  return { rows: dataLines.length, etag: hashMetaFeedCsv(normalized) };
}

async function generateFeed(): Promise<MetaCatalogFeed> {
  await prisma.metaCatalogFeed.update({
    where: { id: FEED_ID },
    data: { status: 'GENERATING', lastError: null },
  });

  try {
    const generated = await getMetaFeedResponse({ scope: FEED_SCOPE });
    const { rows: csvRows, etag } = validateAndCountCsv(generated.csv);
    const rows =
      generated.rows !== null && generated.rows > 0
        ? generated.rows
        : csvRows;
    const generatedAt = generated.generatedAt
      ? new Date(generated.generatedAt)
      : new Date();

    const updated = await prisma.metaCatalogFeed.update({
      where: { id: FEED_ID },
      data: {
        csv: generated.csv,
        etag,
        scope: FEED_SCOPE,
        status: 'READY',
        stale: false,
        rows,
        skipped: Math.max(0, generated.skipped ?? 0),
        lastError: null,
        generatedAt: Number.isNaN(generatedAt.getTime()) ? new Date() : generatedAt,
      },
    });
    logger.info(
      { rows, skipped: updated.skipped, generatedAt: updated.generatedAt },
      'CSV de Meta regenerado'
    );
    return updated;
  } catch (error) {
    const lastError = truncateError(error);
    await prisma.metaCatalogFeed
      .update({
        where: { id: FEED_ID },
        data: { status: 'ERROR', stale: true, lastError },
      })
      .catch((updateError: unknown) => {
        logger.warn(
          { err: updateError },
          'No se pudo guardar el error del feed Meta'
        );
      });
    logger.warn({ err: error }, 'Falló la regeneración del CSV de Meta');
    throw new ApiError(
      StatusCodes.SERVICE_UNAVAILABLE,
      'Catalog temporarily unavailable',
      'META_FEED_GENERATION_FAILED',
      { lastError }
    );
  }
}

export async function regenerate(): Promise<MetaCatalogFeed> {
  if (regenerationPromise) {
    return regenerationPromise;
  }

  const promise = (async () => {
    await getOrCreateConfig();
    return generateFeed();
  })().finally(() => {
    if (regenerationPromise === promise) {
      regenerationPromise = null;
    }
  });
  regenerationPromise = promise;
  return promise;
}

export async function forceRegenerate(): Promise<MetaFeedStatusDto> {
  await regenerate();
  return getStatus();
}

export async function getFeed(force = false): Promise<MetaFeedContent> {
  const config = await getOrCreateConfig();
  const now = Date.now();
  const generatedAt = config.generatedAt?.getTime() ?? 0;
  const isFresh =
    Boolean(config.csv) &&
    !config.stale &&
    generatedAt > 0 &&
    now - generatedAt < env.META_FEED_CACHE_TTL_SECONDS * 1000;
  const isGenerating =
    config.status === 'GENERATING' &&
    now - config.updatedAt.getTime() < GENERATION_STALE_MS;

  if (isFresh && !force) {
    return { feed: config, servedStale: false };
  }

  if (isGenerating && !regenerationPromise) {
    if (config.csv) {
      return { feed: config, servedStale: true };
    }
    throw new ApiError(
      StatusCodes.SERVICE_UNAVAILABLE,
      'Catalog temporarily unavailable',
      'META_FEED_GENERATING'
    );
  }

  try {
    const feed = await regenerate();
    return { feed, servedStale: false };
  } catch (error) {
    if (config.csv) {
      logger.warn(
        { err: error },
        'Se sirve el último CSV válido de Meta mientras falla la regeneración'
      );
      return { feed: config, servedStale: true };
    }
    throw error;
  }
}

export async function rotateCredentials(): Promise<{
  username: string;
  password: string;
}> {
  await getOrCreateConfig();
  const password = generateMetaFeedPassword();
  const updated = await prisma.metaCatalogFeed.update({
    where: { id: FEED_ID },
    data: { passwordEncrypted: encryptMetaFeedSecret(password) },
  });
  return { username: updated.username, password };
}
