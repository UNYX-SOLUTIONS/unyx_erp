import { Router } from 'express';
import { authenticate } from '../../middlewares/auth-middleware';
import { requirePlatformAdmin } from '../../middlewares/platform-middleware';
import { validate } from '../../middlewares/validate-middleware';
import {
  createInvoiceSchema,
  invoiceIdParamSchema,
  invoiceListQuerySchema,
  updateInvoiceSchema,
  updatePlatformSubscriptionSchema,
} from '../billing/billing-schema';
import * as platformController from './platform-controller';
import {
  companyIdParamSchema,
  createPlanSchema,
  impersonateSchema,
  listAuditQuerySchema,
  listCompaniesQuerySchema,
  listPlansQuerySchema,
  planIdParamSchema,
  updateCompanySchema,
  updatePlanSchema,
} from './platform-schema';

export const platformRoutes = Router();

platformRoutes.use(authenticate);

platformRoutes.post('/impersonation/end', platformController.endImpersonation);

platformRoutes.get(
  '/companies',
  requirePlatformAdmin(),
  validate(listCompaniesQuerySchema, 'query'),
  platformController.listCompanies
);

platformRoutes.get(
  '/companies/:id',
  requirePlatformAdmin(),
  validate(companyIdParamSchema, 'params'),
  platformController.getCompany
);

platformRoutes.patch(
  '/companies/:id',
  requirePlatformAdmin(),
  validate(companyIdParamSchema, 'params'),
  validate(updateCompanySchema),
  platformController.updateCompany
);

platformRoutes.post(
  '/companies/:id/impersonate',
  requirePlatformAdmin('OWNER', 'ADMIN', 'SUPPORT'),
  validate(companyIdParamSchema, 'params'),
  validate(impersonateSchema),
  platformController.startImpersonation
);

platformRoutes.get(
  '/companies/:id/invoices',
  requirePlatformAdmin('OWNER', 'ADMIN', 'BILLING'),
  validate(companyIdParamSchema, 'params'),
  validate(invoiceListQuerySchema, 'query'),
  platformController.listCompanyInvoices
);

platformRoutes.post(
  '/companies/:id/invoices',
  requirePlatformAdmin('OWNER', 'ADMIN', 'BILLING'),
  validate(companyIdParamSchema, 'params'),
  validate(createInvoiceSchema),
  platformController.createCompanyInvoice
);

platformRoutes.patch(
  '/invoices/:id',
  requirePlatformAdmin('OWNER', 'ADMIN', 'BILLING'),
  validate(invoiceIdParamSchema, 'params'),
  validate(updateInvoiceSchema),
  platformController.updateInvoice
);

platformRoutes.get(
  '/companies/:id/subscription',
  requirePlatformAdmin('OWNER', 'ADMIN', 'BILLING'),
  validate(companyIdParamSchema, 'params'),
  platformController.getCompanySubscription
);

platformRoutes.patch(
  '/companies/:id/subscription',
  requirePlatformAdmin('OWNER', 'ADMIN', 'BILLING'),
  validate(companyIdParamSchema, 'params'),
  validate(updatePlatformSubscriptionSchema),
  platformController.updateCompanySubscription
);

platformRoutes.post(
  '/billing/run',
  requirePlatformAdmin('OWNER', 'ADMIN', 'BILLING'),
  platformController.runBilling
);

platformRoutes.get(
  '/plans',
  requirePlatformAdmin(),
  validate(listPlansQuerySchema, 'query'),
  platformController.listPlans
);

platformRoutes.post(
  '/plans',
  requirePlatformAdmin('OWNER', 'ADMIN', 'BILLING'),
  validate(createPlanSchema),
  platformController.createPlan
);

platformRoutes.patch(
  '/plans/:id',
  requirePlatformAdmin('OWNER', 'ADMIN', 'BILLING'),
  validate(planIdParamSchema, 'params'),
  validate(updatePlanSchema),
  platformController.updatePlan
);

platformRoutes.get(
  '/audit',
  requirePlatformAdmin(),
  validate(listAuditQuerySchema, 'query'),
  platformController.listAuditLogs
);
