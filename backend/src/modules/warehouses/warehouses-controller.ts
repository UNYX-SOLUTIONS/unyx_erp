import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { ApiError } from '../../utils/api-error';
import { sendSuccess } from '../../utils/api-response';
import { asyncHandler } from '../../utils/async-handler';
import { buildPaginationMeta } from '../../utils/pagination';
import * as warehousesService from './warehouses-service';

function actor(req: Request): AuthUser {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  return req.user;
}

export const list = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as {
    page?: number;
    limit?: number;
    search?: string;
    city?: string;
    status?: 'ACTIVE' | 'MAINTENANCE' | 'INACTIVE';
  };
  const result = await warehousesService.listWarehouses(actor(req), query);

  const page = result.page ?? 1;
  const limit = result.limit ?? 10;
  const pagination = {
    page,
    limit,
    skip: (page - 1) * limit,
    take: limit,
  };

  sendSuccess(
    res,
    { items: result.items, summary: result.summary },
    buildPaginationMeta(result.total, pagination)
  );
});

export const options = asyncHandler(async (req: Request, res: Response) => {
  const result = await warehousesService.getWarehouseOptions(actor(req));
  sendSuccess(res, result);
});

export const getById = asyncHandler(async (req: Request, res: Response) => {
  const warehouse = await warehousesService.getWarehouseById(actor(req), String(req.params.id));
  sendSuccess(res, warehouse);
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const warehouse = await warehousesService.createWarehouse(actor(req), req.body);
  sendSuccess(res, warehouse, undefined, StatusCodes.CREATED);
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const warehouse = await warehousesService.updateWarehouse(
    actor(req),
    String(req.params.id),
    req.body
  );
  sendSuccess(res, warehouse);
});

export const updateStatus = asyncHandler(async (req: Request, res: Response) => {
  const warehouse = await warehousesService.updateWarehouseStatus(
    actor(req),
    String(req.params.id),
    req.body.status
  );
  sendSuccess(res, warehouse);
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const deleted = await warehousesService.deleteWarehouse(actor(req), String(req.params.id));
  sendSuccess(res, deleted);
});

export const syncContifico = asyncHandler(async (req: Request, res: Response) => {
  const result = await warehousesService.syncWarehousesFromContifico(actor(req));
  sendSuccess(res, result);
});
