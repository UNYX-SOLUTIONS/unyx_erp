import { Router } from 'express';
import { authenticate, optionalAuthenticate } from '../../middlewares/auth-middleware';
import { requirePermission } from '../../middlewares/rbac-middleware';
import { validate } from '../../middlewares/validate-middleware';
import * as ordersController from './orders-controller';
import {
  archiveOrderSchema,
  createOrderSchema,
  listOrdersQuerySchema,
  orderIdParamSchema,
  updateOrderItemsSchema,
  updateOrderPaymentsSchema,
  updateOrderStatusSchema,
} from './dto/orders.dto';

export const ordersRoutes = Router();

ordersRoutes.post(
  '/',
  optionalAuthenticate,
  validate(createOrderSchema),
  ordersController.create
);

ordersRoutes.use(authenticate);

ordersRoutes.get(
  '/',
  requirePermission('orders.read'),
  validate(listOrdersQuerySchema, 'query'),
  ordersController.list
);

ordersRoutes.patch(
  '/:id/status',
  requirePermission('orders.update'),
  validate(orderIdParamSchema, 'params'),
  validate(updateOrderStatusSchema),
  ordersController.updateStatus
);

ordersRoutes.patch(
  '/:id/payments',
  requirePermission('orders.update'),
  validate(orderIdParamSchema, 'params'),
  validate(updateOrderPaymentsSchema),
  ordersController.updatePayments
);

ordersRoutes.patch(
  '/:id/items',
  requirePermission('orders.update'),
  validate(orderIdParamSchema, 'params'),
  validate(updateOrderItemsSchema),
  ordersController.updateItems
);

ordersRoutes.patch(
  '/:id/archive',
  requirePermission('orders.update'),
  validate(orderIdParamSchema, 'params'),
  validate(archiveOrderSchema),
  ordersController.archive
);

ordersRoutes.get(
  '/:id',
  requirePermission('orders.read'),
  validate(orderIdParamSchema, 'params'),
  ordersController.getById
);
