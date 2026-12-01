import type { CookieOptions, Request, Response } from 'express';
import { env } from '../config/env';
import { getRefreshTokenExpiry } from './jwt';

export const REFRESH_COOKIE_NAME = 'unyx_refresh_token';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';
export const IMPERSONATION_COOKIE_NAME = 'unyx_impersonation_token';
export const IMPERSONATION_COOKIE_PATH = '/api/v1';

function baseCookieOptions(path: string): CookieOptions {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE ?? env.NODE_ENV === 'production',
    sameSite: 'lax',
    path,
  };
}

export function setRefreshCookie(res: Response, refreshToken: string): void {
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...baseCookieOptions(REFRESH_COOKIE_PATH),
    expires: getRefreshTokenExpiry(refreshToken),
  });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, baseCookieOptions(REFRESH_COOKIE_PATH));
}

export function setImpersonationCookie(res: Response, refreshToken: string): void {
  res.cookie(IMPERSONATION_COOKIE_NAME, refreshToken, {
    ...baseCookieOptions(IMPERSONATION_COOKIE_PATH),
    expires: getRefreshTokenExpiry(refreshToken),
  });
}

export function clearImpersonationCookie(res: Response): void {
  res.clearCookie(IMPERSONATION_COOKIE_NAME, baseCookieOptions(IMPERSONATION_COOKIE_PATH));
}

export function readImpersonationToken(req: Request): string | null {
  const fromCookie = (req.cookies as Record<string, string | undefined> | undefined)?.[
    IMPERSONATION_COOKIE_NAME
  ];
  return fromCookie ?? null;
}

export function readRefreshToken(req: Request): string | null {
  const fromCookie = (req.cookies as Record<string, string | undefined> | undefined)?.[
    REFRESH_COOKIE_NAME
  ];
  if (fromCookie) {
    return fromCookie;
  }
  const fromBody = (req.body as { refreshToken?: unknown } | undefined)?.refreshToken;
  return typeof fromBody === 'string' && fromBody.length > 0 ? fromBody : null;
}
