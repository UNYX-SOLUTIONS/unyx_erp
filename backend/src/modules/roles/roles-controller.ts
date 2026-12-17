import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { ApiError } from '../../utils/api-error';
import { sendSuccess } from '../../utils/api-response';
import { asyncHandler } from '../../utils/async-handler';
import type {
  AssignCustomRoleInput,
  CreateCustomRoleInput,
  ListRolesQuery,
  SetRolePermissionsInput,
  UpdateCustomRoleInput,
} from './dto/roles.dto';
import * as rolesService from './roles-service';

function actor(req: Request): AuthUser {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  return req.user;
}

export const modules = asyncHandler(async (_req: Request, res: Response) => {
  sendSuccess(res, rolesService.getAvailableModules());
});

export const list = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListRolesQuery;
  const config = await rolesService.listCompanyCustomRoles(actor(req), query.companyId);
  sendSuccess(res, config);
});

export const getByKey = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListRolesQuery;
  const detail = await rolesService.getCustomRoleByKey(
    actor(req),
    req.params.key as string,
    query.companyId
  );
  sendSuccess(res, detail);
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const created = await rolesService.createCustomRole(
    actor(req),
    req.body as CreateCustomRoleInput
  );
  sendSuccess(res, created, undefined, StatusCodes.CREATED);
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const updated = await rolesService.updateCustomRole(
    actor(req),
    req.params.key as string,
    req.body as UpdateCustomRoleInput
  );
  sendSuccess(res, updated);
});

export const setPermissions = asyncHandler(async (req: Request, res: Response) => {
  const updated = await rolesService.setCustomRolePermissions(
    actor(req),
    req.params.key as string,
    req.body as SetRolePermissionsInput
  );
  sendSuccess(res, updated);
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListRolesQuery;
  const deleted = await rolesService.deleteCustomRole(
    actor(req),
    req.params.key as string,
    query.companyId
  );
  sendSuccess(res, deleted);
});

export const assignToUser = asyncHandler(async (req: Request, res: Response) => {
  const assigned = await rolesService.assignCustomRoleToUser(
    actor(req),
    req.params.userId as string,
    req.body as AssignCustomRoleInput
  );
  sendSuccess(res, assigned);
});
