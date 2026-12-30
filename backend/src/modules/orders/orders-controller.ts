import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { prismaRoot } from '../../config/database';
import { runWithTenant } from '../../tenant/tenant-context';
import { asyncHandler } from '../../utils/async-handler';
import { ApiError } from '../../utils/api-error';
import { sendSuccess } from '../../utils/api-response';
import * as ordersService from './orders-service';
import type {
  ArchiveOrderInput,
  CreateOrderInput,
  ListOrdersQuery,
  UpdateOrderItemsInput,
  UpdateOrderPaymentsInput,
  UpdateOrderStatusInput,
} from './types/orders.types';

function actor(req: Request): AuthUser {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  return req.user;
}

async function resolvePublicCompanyId(req: Request, input: CreateOrderInput): Promise<string> {
  const headerCompanyId =
    typeof req.headers['x-company-id'] === 'string' ? req.headers['x-company-id'].trim() : '';
  const targetCompanyId = input.companyId?.trim() || headerCompanyId;

  if (targetCompanyId) {
    const company = await prismaRoot.company.findFirst({
      where: { id: targetCompanyId, deletedAt: null, isActive: true },
      select: { id: true },
    });
    if (!company) {
      throw new ApiError(
        StatusCodes.NOT_FOUND,
        'Compañía no encontrada o inactiva',
        'COMPANY_NOT_FOUND'
      );
    }
    return company.id;
  }

  const headerCompanySlug =
    typeof req.headers['x-company-slug'] === 'string'
      ? req.headers['x-company-slug'].trim()
      : '';
  const targetCompanySlug = input.companySlug?.trim() || headerCompanySlug;

  if (targetCompanySlug) {
    const company = await prismaRoot.company.findFirst({
      where: { slug: targetCompanySlug, deletedAt: null, isActive: true },
      select: { id: true },
    });
    if (!company) {
      throw new ApiError(
        StatusCodes.NOT_FOUND,
        'Compañía no encontrada o inactiva',
        'COMPANY_NOT_FOUND'
      );
    }
    return company.id;
  }

  const defaultCompany = await prismaRoot.company.findFirst({
    where: { deletedAt: null, isActive: true },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  if (!defaultCompany) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      'No existe una compañía activa para registrar el pedido',
      'COMPANY_NOT_FOUND'
    );
  }
  return defaultCompany.id;
}

export const create = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as CreateOrderInput;

  if (req.user) {
    const order = await ordersService.createOrder(req.user, input);
    sendSuccess(res, order, undefined, StatusCodes.CREATED);
    return;
  }

  const companyId = await resolvePublicCompanyId(req, input);
  const publicActor: AuthUser = {
    id: '',
    companyId,
    branchId: null,
    role: 'MEMBER',
    customRoleKey: null,
    isSuperAdmin: false,
    membershipId: null,
    isOwner: false,
  };

  const order = await prismaRoot.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.company_id', ${companyId}, true)`;
      return runWithTenant({ companyId, tx }, () => ordersService.createOrder(publicActor, input));
    },
    { maxWait: 5_000, timeout: 30_000 }
  );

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

export const updateItems = asyncHandler(async (req: Request, res: Response) => {
  const order = await ordersService.updateOrderItems(
    actor(req),
    req.params.id as string,
    req.body as UpdateOrderItemsInput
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
