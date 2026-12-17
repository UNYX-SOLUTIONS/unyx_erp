import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { ApiError } from '../../utils/api-error';
import { sendSuccess } from '../../utils/api-response';
import { asyncHandler } from '../../utils/async-handler';
import type {
  CreateLicenseInput,
  ListLicensesQuery,
  UpdateLicenseInput,
} from './dto/licenses.dto';
import * as licensesService from './licenses-service';

function actor(req: Request): AuthUser {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  return req.user;
}

export const current = asyncHandler(async (req: Request, res: Response) => {
  const user = actor(req);
  const license = await licensesService.getCurrentLicense(user.companyId);
  sendSuccess(res, license);
});

export const list = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListLicensesQuery;
  const licenses = await licensesService.listLicenses(actor(req), query);
  sendSuccess(res, licenses);
});

export const getById = asyncHandler(async (req: Request, res: Response) => {
  const license = await licensesService.getLicenseById(actor(req), req.params.id as string);
  sendSuccess(res, license);
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const created = await licensesService.createLicense(actor(req), req.body as CreateLicenseInput);
  sendSuccess(res, created, undefined, StatusCodes.CREATED);
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const updated = await licensesService.updateLicense(
    actor(req),
    req.params.id as string,
    req.body as UpdateLicenseInput
  );
  sendSuccess(res, updated);
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const deleted = await licensesService.deleteLicense(actor(req), req.params.id as string);
  sendSuccess(res, deleted);
});
