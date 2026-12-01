import type { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { ApiError } from '../utils/api-error';
import { verifyAccessToken } from '../utils/jwt';

const ALLOWED_WRITE_PATHS = new Set([
  '/api/v1/auth/refresh',
  '/api/v1/platform/impersonation/end',
]);

export function impersonationGuard(req: Request, _res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }

  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    next();
    return;
  }

  try {
    const authUser = verifyAccessToken(header.slice('Bearer '.length));
    if (!authUser.impersonationReadOnly) {
      next();
      return;
    }

    const path = req.originalUrl.split('?')[0] ?? req.originalUrl;
    if (ALLOWED_WRITE_PATHS.has(path)) {
      next();
      return;
    }

    next(
      new ApiError(
        StatusCodes.FORBIDDEN,
        'La sesión de impersonación es de solo lectura',
        'IMPERSONATION_READ_ONLY'
      )
    );
  } catch {
    next();
  }
}
