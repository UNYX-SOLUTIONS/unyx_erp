import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { asyncHandler } from '../../utils/async-handler';
import { ApiError } from '../../utils/api-error';
import { sendSuccess } from '../../utils/api-response';
import type {
  CreateUserInput,
  UpdateUserCompanyInput,
  UpdateUserInput,
  UpsertUserEmployeeInput,
} from './dto/users.dto';
import * as usersService from './users-service';

export const list = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  const users = await usersService.listCompanyUsers(req.user.companyId);
  sendSuccess(res, users);
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  const created = await usersService.createCompanyUser(
    req.user,
    req.body as CreateUserInput
  );
  sendSuccess(res, created, undefined, StatusCodes.CREATED);
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  const updated = await usersService.updateCompanyUser(
    req.user,
    req.params.id as string,
    req.body as UpdateUserInput
  );
  sendSuccess(res, updated);
});

export const assignCompany = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  const updated = await usersService.assignUserCompany(
    req.user,
    req.params.id as string,
    req.body as UpdateUserCompanyInput
  );
  sendSuccess(res, updated);
});

export const upsertEmployee = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  const employee = await usersService.upsertUserEmployee(
    req.user,
    req.params.id as string,
    req.body as UpsertUserEmployeeInput
  );
  sendSuccess(res, employee);
});
