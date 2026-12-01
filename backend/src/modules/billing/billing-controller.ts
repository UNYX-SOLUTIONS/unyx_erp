import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { sendSuccess } from '../../utils/api-response';
import { asyncHandler } from '../../utils/async-handler';
import { ApiError } from '../../utils/api-error';
import * as billingService from './billing-service';
import type { InvoiceListQuery } from './billing-schema';

export const listInvoices = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  const result = await billingService.listTenantInvoices(
    req.user.companyId,
    req.query as unknown as InvoiceListQuery
  );
  sendSuccess(res, result.items, result.meta);
});
