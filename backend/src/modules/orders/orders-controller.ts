import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { asyncHandler } from '../../utils/async-handler';
import { ApiError } from '../../utils/api-error';
import { sendSuccess } from '../../utils/api-response';
import * as ordersService from './orders-service';
import type {
  ArchiveOrderInput,
  CreateOrderInput,
  ListOrdersQuery,
  UpdateOrderPaymentsInput,
  UpdateOrderStatusInput,
} from './types/orders.types';

function actor(req: Request): AuthUser {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  return req.user;
}

export const create = asyncHandler(async (req: Request, res: Response) => {
  const order = await ordersService.createOrder(actor(req), req.body as CreateOrderInput);
  sendSuccess(res, order, undefined, StatusCodes.CREATED);
});

export const list = asyncHandler(async (req: Request, res: Response) => {
  const filters = req.query as unknown as ListOrdersQuery;
  const { items, meta } = await ordersService.listOrders(actor(req), filters);
  sendSuccess(res, items, meta);
});

export const getById = asyncHandler(async (req: Request, res: Response) => {
  const order = await ordersService.getOrderById(actor(req), req.params.id as string);
  sendSuccess(res, order);
});

export const updateStatus = asyncHandler(async (req: Request, res: Response) => {
  const order = await ordersService.updateOrderStatus(
    actor(req),
    req.params.id as string,
    req.body as UpdateOrderStatusInput
  );
  sendSuccess(res, order);
});

export const updatePayments = asyncHandler(async (req: Request, res: Response) => {
  const order = await ordersService.updateOrderPayments(
    actor(req),
    req.params.id as string,
    req.body as UpdateOrderPaymentsInput
  );
  sendSuccess(res, order);
});

export const archive = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as ArchiveOrderInput;
  const order = await ordersService.setOrderArchived(
    actor(req),
    req.params.id as string,
    input.archived
  );
  sendSuccess(res, order);
});
