import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { ApiError } from '../../utils/api-error';
import { sendSuccess } from '../../utils/api-response';
import { asyncHandler } from '../../utils/async-handler';
import type {
  AddCompanyMemberInput,
  CreateBranchInput,
  CreateCompanyInput,
  ListCompaniesQuery,
  UpdateCompanyInput,
} from './dto/companies.dto';
import * as companiesService from './companies-service';

function actor(req: Request): AuthUser {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  return req.user;
}

export const list = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListCompaniesQuery;
  const { items, meta } = await companiesService.listCompanies(actor(req), query);
  sendSuccess(res, items, meta);
});

export const getById = asyncHandler(async (req: Request, res: Response) => {
  const company = await companiesService.getCompanyById(
    actor(req),
    req.params.id as string
  );
  sendSuccess(res, company);
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const created = await companiesService.createCompany(
    actor(req),
    req.body as CreateCompanyInput
  );
  sendSuccess(res, created, undefined, StatusCodes.CREATED);
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const updated = await companiesService.updateCompany(
    actor(req),
    req.params.id as string,
    req.body as UpdateCompanyInput
  );
  sendSuccess(res, updated);
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const deleted = await companiesService.deleteCompany(
    actor(req),
    req.params.id as string
  );
  sendSuccess(res, deleted);
});

export const listBranches = asyncHandler(async (req: Request, res: Response) => {
  const branches = await companiesService.listCompanyBranches(
    actor(req),
    req.params.id as string
  );
  sendSuccess(res, branches);
});

export const createBranch = asyncHandler(async (req: Request, res: Response) => {
  const created = await companiesService.createCompanyBranch(
    actor(req),
    req.params.id as string,
    req.body as CreateBranchInput
  );
  sendSuccess(res, created, undefined, StatusCodes.CREATED);
});

export const listMembers = asyncHandler(async (req: Request, res: Response) => {
  const members = await companiesService.listCompanyMembers(
    actor(req),
    req.params.id as string
  );
  sendSuccess(res, members);
});

export const addMember = asyncHandler(async (req: Request, res: Response) => {
  const member = await companiesService.addCompanyMember(
    actor(req),
    req.params.id as string,
    req.body as AddCompanyMemberInput
  );
  sendSuccess(res, member, undefined, StatusCodes.CREATED);
});

export const removeMember = asyncHandler(async (req: Request, res: Response) => {
  const removed = await companiesService.removeCompanyMember(
    actor(req),
    req.params.id as string,
    req.params.userId as string
  );
  sendSuccess(res, removed);
});
