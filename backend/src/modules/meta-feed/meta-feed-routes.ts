import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { authenticate } from '../../middlewares/auth-middleware';
import { requireRole } from '../../middlewares/rbac-middleware';
import { requireTenantIntegration } from '../../integrations/tenant-integration-resolver';
import { buildErrorBody } from '../../utils/api-response';
import {
  downloadAdminFeed,
  downloadPublicFeed,
  getFeedStatus,
  regenerateFeed,
  rotateFeedCredentials,
} from './meta-feed-controller';

const feedRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: buildErrorBody(
    'Demasiadas solicitudes al feed, intente más tarde',
    'RATE_LIMITED'
  ),
});

/**
 * Feed público para Meta Commerce Manager. Se monta fuera de /api/v1 en
 * /api/integrations/meta/catalog.csv para que la URL sea estable y no dependa
 * de la versión interna del API.
 */
export const metaFeedPublicRoutes = Router();

metaFeedPublicRoutes.get(
  '/catalog.csv',
  feedRateLimiter,
  downloadPublicFeed
);

/** Endpoints administrativos: JWT del ERP + tenant Altosa habilitado + rol OWNER/ADMIN. */
export const metaFeedAdminRoutes = Router();

metaFeedAdminRoutes.use(
  authenticate,
  requireTenantIntegration('ALTOSA', { requiredMode: 'EXTERNAL_DEDICATED' }),
  requireRole('OWNER', 'ADMIN')
);

metaFeedAdminRoutes.get('/feed/status', getFeedStatus);
metaFeedAdminRoutes.post('/feed/regenerate', regenerateFeed);
metaFeedAdminRoutes.post('/feed/credentials/rotate', rotateFeedCredentials);
metaFeedAdminRoutes.get('/feed/download', downloadAdminFeed);
