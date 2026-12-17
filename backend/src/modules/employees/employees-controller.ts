import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { ApiError } from '../../utils/api-error';
import { sendSuccess } from '../../utils/api-response';
import { asyncHandler } from '../../utils/async-handler';
import type {
  CreateEmployeeInput,
  ListEmployeesQuery,
  UpdateEmployeeInput,
} from './dto/employees.dto';
import * as employeesService from './employees-service';

function actor(req: Request): AuthUser {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  return req.user;
}

export const list = asyncHandler(async (req: Request, res: Response) => {
  const current = actor(req);
  const query = req.query as unknown as ListEmployeesQuery;
  const employees = await employeesService.listEmployees(current.companyId, query);
  sendSuccess(res, employees);
});

export const getById = asyncHandler(async (req: Request, res: Response) => {
  const current = actor(req);
  const employee = await employeesService.getEmployeeById(
    current.companyId,
    req.params.id as string
  );
  sendSuccess(res, employee);
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const created = await employeesService.createEmployee(
    actor(req),
    req.body as CreateEmployeeInput
  );
  sendSuccess(res, created, undefined, StatusCodes.CREATED);
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const updated = await employeesService.updateEmployee(
    actor(req),
    req.params.id as string,
    req.body as UpdateEmployeeInput
  );
  sendSuccess(res, updated);
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const deleted = await employeesService.deleteEmployee(actor(req), req.params.id as string);
  sendSuccess(res, deleted);
});
