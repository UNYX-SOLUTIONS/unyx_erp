import { Router } from 'express';
import { authenticate } from '../../middlewares/auth-middleware';
import { validate } from '../../middlewares/validate-middleware';
import * as kommoController from './kommo-controller';
import { kommoLeadIdParamSchema, kommoLeadSearchQuerySchema } from './kommo-schema';

export const kommoRoutes = Router();

kommoRoutes.use(authenticate);

kommoRoutes.get('/templates', kommoController.listTemplates);
kommoRoutes.post('/sync-templates', kommoController.syncTemplates);
kommoRoutes.get(
  '/leads/search',
  validate(kommoLeadSearchQuerySchema, 'query'),
  kommoController.searchLeads
);
kommoRoutes.get(
  '/leads/:id/contacts',
  validate(kommoLeadIdParamSchema, 'params'),
  kommoController.getLeadContacts
);
