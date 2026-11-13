import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { env } from '../../config/env';
import { asyncHandler } from '../../utils/async-handler';
import { sendSuccess } from '../../utils/api-response';
import { ApiError } from '../../utils/api-error';
import {
  forceRegenerate,
  getFeed,
  getStatus,
  recordDownload,
  rotateCredentials,
  validateBasicCredentials,
} from './meta-feed-service';

function parseBasicCredentials(
  authorization: string | undefined
): { username: string; password: string } | null {
  if (!authorization?.startsWith('Basic ')) {
    return null;
  }
  try {
    const decoded = Buffer.from(authorization.slice(6), 'base64').toString('utf8');
    const separator = decoded.indexOf(':');
    if (separator < 0) {
      return null;
    }
    return {
      username: decoded.slice(0, separator),
      password: decoded.slice(separator + 1),
    };
  } catch {
    return null;
  }
}

function unauthorized(res: Response): void {
  res.setHeader('WWW-Authenticate', 'Basic realm="ALTOSA Meta Catalog"');
  res.setHeader('Cache-Control', 'no-store');
  res.status(StatusCodes.UNAUTHORIZED).type('text/plain; charset=utf-8');
  res.send('Unauthorized');
}

function setFeedHeaders(
  res: Response,
  feed: {
    etag: string | null;
    generatedAt: Date | null;
    rows: number;
    skipped: number;
  },
  servedStale: boolean
): void {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="altosa_meta_catalog.csv"'
  );
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'Authorization');
  res.setHeader('X-Feed-Rows', String(feed.rows));
  res.setHeader('X-Feed-Skipped', String(feed.skipped));
  res.setHeader('X-Feed-Stale', servedStale ? 'true' : 'false');
  if (feed.etag) {
    res.setHeader('ETag', `"${feed.etag}"`);
  }
  if (feed.generatedAt) {
    res.setHeader('Last-Modified', feed.generatedAt.toUTCString());
    res.setHeader('X-Feed-Generated-At', feed.generatedAt.toISOString());
  }
}

export const downloadPublicFeed = asyncHandler(
  async (req: Request, res: Response) => {
    if (env.NODE_ENV === 'production' && !req.secure) {
      res.setHeader('Cache-Control', 'no-store');
      res
        .status(StatusCodes.UPGRADE_REQUIRED)
        .type('text/plain; charset=utf-8');
      res.send('HTTPS required');
      return;
    }

    const credentials = parseBasicCredentials(req.header('authorization'));
    if (
      !credentials ||
      !(await validateBasicCredentials(credentials.username, credentials.password))
    ) {
      unauthorized(res);
      return;
    }

    const { feed, servedStale } = await getFeed(false);
    if (!feed.csv) {
      throw new ApiError(
        StatusCodes.SERVICE_UNAVAILABLE,
        'Catalog temporarily unavailable',
        'META_FEED_EMPTY'
      );
    }

    setFeedHeaders(res, feed, servedStale);

    const ifNoneMatch = req.header('if-none-match');
    if (
      ifNoneMatch &&
      feed.etag &&
      ifNoneMatch
        .split(',')
        .map((tag) => tag.trim())
        .includes(`"${feed.etag}"`)
    ) {
      await recordDownload();
      res.status(StatusCodes.NOT_MODIFIED).end();
      return;
    }

    await recordDownload();
    res.status(StatusCodes.OK).send(feed.csv);
  }
);

export const getFeedStatus = asyncHandler(async (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const status = await getStatus();
  sendSuccess(res, status);
});

export const regenerateFeed = asyncHandler(async (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const status = await forceRegenerate();
  sendSuccess(res, status);
});

export const rotateFeedCredentials = asyncHandler(
  async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const credentials = await rotateCredentials();
    sendSuccess(res, credentials);
  }
);

export const downloadAdminFeed = asyncHandler(
  async (_req: Request, res: Response) => {
    const { feed, servedStale } = await getFeed(false);
    if (!feed.csv) {
      throw new ApiError(
        StatusCodes.SERVICE_UNAVAILABLE,
        'Catalog temporarily unavailable',
        'META_FEED_EMPTY'
      );
    }
    setFeedHeaders(res, feed, servedStale);
    await recordDownload();
    res.status(StatusCodes.OK).send(feed.csv);
  }
);
