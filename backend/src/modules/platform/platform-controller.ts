import type { Request, Response } from 'express';
import type { Prisma } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { sendSuccess } from '../../utils/api-response';
import { asyncHandler } from '../../utils/async-handler';
import { ApiError } from '../../utils/api-error';
import { clearImpersonationCookie, setImpersonationCookie } from '../../utils/auth-cookies';
import * as platformService from './platform-service';
import * as billingService from '../billing/billing-service';
import * as subscriptionService from '../billing/billing-subscription-service';
import { runBillingCycle } from '../billing/billing-run-service';
import { writePlatformAudit } from './platform-audit';
import type {
  CreateInvoiceInput,
  InvoiceListQuery,
  UpdateInvoiceInput,
  UpdateSubscriptionInput,
} from '../billing/billing-schema';
import type {
  CreatePlanInput,
  ImpersonateInput,
  ListAuditQuery,
  ListCompaniesQuery,
  UpdateCompanyInput,
  UpdatePlanInput,
} from './platform-schema';

function sessionMeta(req: Request) {
  return { userAgent: req.headers['user-agent'], ipAddress: req.ip };
}

function requirePlatformAdminContext(req: Request) {
  if (!req.platformAdmin) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      'No tienes acceso a la consola de plataforma',
      'PLATFORM_FORBIDDEN'
    );
  }
  return req.platformAdmin;
}

export const listCompanies = asyncHandler(async (req: Request, res: Response) => {
  const result = await platformService.listCompanies(
    req.query as unknown as ListCompaniesQuery
  );
  sendSuccess(res, result.items, result.meta);
});

export const getCompany = asyncHandler(async (req: Request, res: Response) => {
  const company = await platformService.getCompany(req.params.id as string);
  sendSuccess(res, company);
});

export const updateCompany = asyncHandler(async (req: Request, res: Response) => {
  const platformAdmin = requirePlatformAdminContext(req);
  const company = await platformService.updateCompany(
    platformAdmin,
    req.params.id as string,
    req.body as UpdateCompanyInput,
    sessionMeta(req)
  );
  sendSuccess(res, company);
});

export const listPlans = asyncHandler(async (req: Request, res: Response) => {
  const includeInactive = (req.query as { includeInactive?: boolean }).includeInactive ?? false;
  const plans = await platformService.listPlans(includeInactive);
  sendSuccess(res, plans);
});

export const createPlan = asyncHandler(async (req: Request, res: Response) => {
  const platformAdmin = requirePlatformAdminContext(req);
  const plan = await platformService.createPlan(
    platformAdmin,
    req.body as CreatePlanInput,
    sessionMeta(req)
  );
  sendSuccess(res, plan, undefined, StatusCodes.CREATED);
});

export const updatePlan = asyncHandler(async (req: Request, res: Response) => {
  const platformAdmin = requirePlatformAdminContext(req);
  const plan = await platformService.updatePlan(
    platformAdmin,
    req.params.id as string,
    req.body as UpdatePlanInput,
    sessionMeta(req)
  );
  sendSuccess(res, plan);
});

export const listAuditLogs = asyncHandler(async (req: Request, res: Response) => {
  const result = await platformService.listAuditLogs(req.query as unknown as ListAuditQuery);
  sendSuccess(res, result.items, result.meta);
});

export const listCompanyInvoices = asyncHandler(async (req: Request, res: Response) => {
  const result = await billingService.listCompanyInvoices(
    req.params.id as string,
    req.query as unknown as InvoiceListQuery
  );
  sendSuccess(res, result.items, result.meta);
});

export const createCompanyInvoice = asyncHandler(async (req: Request, res: Response) => {
  const platformAdmin = requirePlatformAdminContext(req);
  const invoice = await billingService.createCompanyInvoice(
    platformAdmin,
    req.params.id as string,
    req.body as CreateInvoiceInput,
    sessionMeta(req)
  );
  sendSuccess(res, invoice, undefined, StatusCodes.CREATED);
});

export const updateInvoice = asyncHandler(async (req: Request, res: Response) => {
  const platformAdmin = requirePlatformAdminContext(req);
  const invoice = await billingService.updateInvoice(
    platformAdmin,
    req.params.id as string,
    req.body as UpdateInvoiceInput,
    sessionMeta(req)
  );
  sendSuccess(res, invoice);
});

export const getCompanySubscription = asyncHandler(async (req: Request, res: Response) => {
  const subscription = await subscriptionService.getSubscriptionView(
    req.params.id as string
  );
  sendSuccess(res, subscription);
});

export const updateCompanySubscription = asyncHandler(
  async (req: Request, res: Response) => {
    const platformAdmin = requirePlatformAdminContext(req);
    const subscription = await subscriptionService.updatePlatformSubscription(
      platformAdmin,
      req.params.id as string,
      req.body as UpdateSubscriptionInput,
      sessionMeta(req)
    );
    sendSuccess(res, subscription);
  }
);

export const runBilling = asyncHandler(async (req: Request, res: Response) => {
  const platformAdmin = requirePlatformAdminContext(req);
  const summary = await runBillingCycle();
  await writePlatformAudit({
    platformAdmin,
    action: 'platform.billing.run',
    entity: 'BillingRun',
    metadata: summary as unknown as Prisma.InputJsonValue,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });
  sendSuccess(res, summary);
});

export const startImpersonation = asyncHandler(async (req: Request, res: Response) => {
  const platformAdmin = requirePlatformAdminContext(req);
  const result = await platformService.startImpersonation(
    platformAdmin,
    req.params.id as string,
    (req.body as ImpersonateInput).userId,
    sessionMeta(req)
  );
  setImpersonationCookie(res, result.refreshToken);
  sendSuccess(res, result.response);
});

export const endImpersonation = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  const result = await platformService.endImpersonation(req.user, sessionMeta(req));
  clearImpersonationCookie(res);
  sendSuccess(res, result);
});
