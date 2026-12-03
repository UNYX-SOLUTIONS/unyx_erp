import { Router } from 'express';
import { authenticate } from '../../middlewares/auth-middleware';
import { requireRole } from '../../middlewares/rbac-middleware';
import { validate } from '../../middlewares/validate-middleware';
import * as billingController from './billing-controller';
import {
  invoiceListQuerySchema,
  tenantSubscriptionUpdateSchema,
} from './billing-schema';

export const billingRoutes = Router();

billingRoutes.use(authenticate, requireRole('OWNER'));

billingRoutes.get(
  '/invoices',
  validate(invoiceListQuerySchema, 'query'),
  billingController.listInvoices
);

billingRoutes.get('/subscription', billingController.getSubscription);

billingRoutes.patch(
  '/subscription',
  validate(tenantSubscriptionUpdateSchema),
  billingController.updateSubscription
);
