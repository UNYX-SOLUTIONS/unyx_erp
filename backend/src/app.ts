import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import { env } from './config/env';
import { logger } from './config/logger';
import { apiRateLimiter } from './middlewares/rate-limit-middleware';
import { errorHandler } from './middlewares/error-middleware';
import { notFoundHandler } from './middlewares/not-found-middleware';
import { tenantContextMiddleware } from './middlewares/tenant-context-middleware';
import { impersonationGuard } from './middlewares/impersonation-guard-middleware';
import { metaFeedPublicRoutes } from './modules/meta-feed/meta-feed-routes';
import { router } from './routes';

export const app = express();

app.set('trust proxy', env.TRUST_PROXY ? 1 : false);

app.use(helmet());
app.use(
  cors({
    origin:
      env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
    credentials: true,
  })
);
app.use(apiRateLimiter());
app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      (req as unknown as { rawBody?: Buffer }).rawBody = Buffer.from(buf);
    },
  })
);
app.use(cookieParser());
app.use(compression());
app.use(pinoHttp({ logger, redact: ['req.headers.authorization', 'req.headers.cookie'] }));

app.use('/api/integrations/meta', metaFeedPublicRoutes);
app.use('/api/v1', impersonationGuard);
app.use('/api/v1', tenantContextMiddleware);
app.use('/api/v1', router);

app.use(notFoundHandler);
app.use(errorHandler);
