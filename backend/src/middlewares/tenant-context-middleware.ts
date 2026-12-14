import type { NextFunction, Request, Response } from 'express';
import { prismaRoot } from '../config/database';
import { logger } from '../config/logger';
import { runWithTenant } from '../tenant/tenant-context';
import { verifyAccessToken } from '../utils/jwt';

class TenantRollbackError extends Error {
  constructor() {
    super('tenant transaction rollback');
    this.name = 'TenantRollbackError';
  }
}

export function tenantContextMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (
    req.originalUrl.startsWith('/api/v1/auth') ||
    req.originalUrl.startsWith('/api/v1/platform') ||
    req.originalUrl.startsWith('/api/v1/billing/webhooks') ||
    req.originalUrl.startsWith('/api/v1/integrations/contifico') ||
    req.originalUrl.startsWith('/api/v1/integrations/kommo')
  ) {
    next();
    return;
  }

  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    next();
    return;
  }

  let authUser: AuthUser;
  try {
    authUser = verifyAccessToken(header.slice('Bearer '.length));
  } catch {
    next();
    return;
  }

  if (!authUser.companyId) {
    next();
    return;
  }

  let finalized = false;
  let sending = false;
  let resolveHandlerDone!: () => void;
  let resolveOutcome!: (rollback: boolean) => void;

  const handlerDone = new Promise<void>((resolve) => {
    resolveHandlerDone = resolve;
  });
  const outcome = new Promise<boolean>((resolve) => {
    resolveOutcome = resolve;
  });

  const originalJson = res.json.bind(res);
  const originalSend = res.send.bind(res);
  const originalEnd = res.end.bind(res);

  const transactionPromise = prismaRoot.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.company_id', ${authUser.companyId}, true)`;
      await runWithTenant({ companyId: authUser.companyId, tx }, async () => {
        next();
        await handlerDone;
      });
      const rollback = await outcome;
      if (rollback) {
        throw new TenantRollbackError();
      }
    },
    { maxWait: 5_000, timeout: 30_000 }
  );

  const finalize = (send: () => void, rollback: boolean): void => {
    if (finalized) {
      return;
    }
    finalized = true;
    resolveOutcome(rollback);
    resolveHandlerDone();

    transactionPromise
      .then(() => {
        sending = true;
        try {
          send();
        } finally {
          sending = false;
        }
      })
      .catch((error: unknown) => {
        if (error instanceof TenantRollbackError) {
          sending = true;
          try {
            send();
          } finally {
            sending = false;
          }
          return;
        }

        logger.error(
          { err: error, companyId: authUser.companyId, url: req.originalUrl },
          'No se pudo confirmar la transacción tenant'
        );

        if (!res.headersSent) {
          res.statusCode = 500;
          sending = true;
          try {
            originalJson({
              success: false,
              message: 'No se pudo confirmar la operación',
              code: 'TENANT_TRANSACTION_FAILED',
            });
          } finally {
            sending = false;
          }
        }
      });
  };

  res.json = ((body: unknown) => {
    if (sending) {
      return originalJson(body);
    }
    if (finalized) {
      return res;
    }
    finalize(() => originalJson(body), res.statusCode >= 400);
    return res;
  }) as typeof res.json;

  res.send = ((body?: unknown) => {
    if (sending) {
      return originalSend(body as never);
    }
    if (finalized) {
      return res;
    }
    finalize(() => originalSend(body as never), res.statusCode >= 400);
    return res;
  }) as typeof res.send;

  res.end = ((...args: Parameters<typeof originalEnd>) => {
    if (sending) {
      return originalEnd(...args);
    }
    if (finalized) {
      return res;
    }
    finalize(() => originalEnd(...args), res.statusCode >= 400);
    return res;
  }) as typeof res.end;

  res.on('close', () => {
    if (!finalized) {
      finalized = true;
      resolveOutcome(true);
      resolveHandlerDone();
      transactionPromise.catch(() => undefined);
    }
  });

  transactionPromise.catch((error: unknown) => {
    if (error instanceof TenantRollbackError) {
      return;
    }
    if (!res.headersSent && !finalized) {
      finalized = true;
      next(error);
    } else {
      logger.error(
        { err: error, companyId: authUser.companyId, url: req.originalUrl },
        'Transacción tenant falló después de enviar la respuesta'
      );
    }
  });
}
