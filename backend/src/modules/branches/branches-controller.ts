import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { ApiError } from '../../utils/api-error';
import { sendSuccess } from '../../utils/api-response';
import { asyncHandler } from '../../utils/async-handler';
import type {
  CreateBranchInput,
  ListBranchesQuery,
  UpdateBranchInput,
} from './dto/branches.dto';
import * as branchesService from './branches-service';

function actor(req: Request): AuthUser {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  return req.user;
}

export const list = asyncHandler(async (req: Request, res: Response) => {
  const current = actor(req);
  const query = req.query as unknown as ListBranchesQuery;
  const branches = await branchesService.listBranches(current.companyId, query);
  sendSuccess(res, branches);
});

export const getById = asyncHandler(async (req: Request, res: Response) => {
  const current = actor(req);
  const branch = await branchesService.getBranchById(current.companyId, req.params.id as string);
  sendSuccess(res, branch);
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const created = await branchesService.createBranch(actor(req), req.body as CreateBranchInput);
  sendSuccess(res, created, undefined, StatusCodes.CREATED);
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const updated = await branchesService.updateBranch(
    actor(req),
    req.params.id as string,
    req.body as UpdateBranchInput
  );
  sendSuccess(res, updated);
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const deleted = await branchesService.deleteBranch(actor(req), req.params.id as string);
  sendSuccess(res, deleted);
});
