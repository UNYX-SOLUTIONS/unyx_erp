import { Router } from 'express';
import { authenticate } from '../../middlewares/auth-middleware';
import { requirePermission } from '../../middlewares/rbac-middleware';
import { validate } from '../../middlewares/validate-middleware';
import { requireTenantIntegration } from '../tenant-integration-resolver';
import * as kommoController from './kommo-controller';
import { kommoLeadIdParamSchema, kommoLeadSearchQuerySchema } from './kommo-schema';

export const kommoRoutes = Router();

kommoRoutes.use(
  authenticate,
  requireTenantIntegration('ALTOSA', { requiredMode: 'EXTERNAL_DEDICATED' })
);

kommoRoutes.get('/templates', requirePermission('products.read'), kommoController.listTemplates);
kommoRoutes.post(
  '/sync-templates',
  requirePermission('products.update'),
  kommoController.syncTemplates
);
kommoRoutes.get(
  '/leads/search',
  requirePermission('orders.read'),
  validate(kommoLeadSearchQuerySchema, 'query'),
  kommoController.searchLeads
);
kommoRoutes.get(
  '/leads/:id/contacts',
  requirePermission('orders.read'),
  validate(kommoLeadIdParamSchema, 'params'),
  kommoController.getLeadContacts
);
