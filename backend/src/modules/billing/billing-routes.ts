import { Router } from 'express';
import { authenticate } from '../../middlewares/auth-middleware';
import { requireRole } from '../../middlewares/rbac-middleware';
import { validate } from '../../middlewares/validate-middleware';
import * as billingController from './billing-controller';
import { invoiceListQuerySchema } from './billing-schema';

export const billingRoutes = Router();

billingRoutes.use(authenticate, requireRole('OWNER'));

billingRoutes.get(
  '/invoices',
  validate(invoiceListQuerySchema, 'query'),
  billingController.listInvoices
);
