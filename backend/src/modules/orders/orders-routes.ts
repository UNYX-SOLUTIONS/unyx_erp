import { Router } from 'express';
import { authenticate } from '../../middlewares/auth-middleware';
import { requirePermission } from '../../middlewares/rbac-middleware';
import { validate } from '../../middlewares/validate-middleware';
import * as ordersController from './orders-controller';
import { createOrderSchema, listOrdersQuerySchema, orderIdParamSchema } from './orders-schema';

export const ordersRoutes = Router();

ordersRoutes.use(authenticate);

ordersRoutes.get(
  '/',
  requirePermission('orders.read'),
  validate(listOrdersQuerySchema, 'query'),
  ordersController.list
);

ordersRoutes.post(
  '/',
  requirePermission('orders.create'),
  validate(createOrderSchema),
  ordersController.create
);

ordersRoutes.get(
  '/:id',
  requirePermission('orders.read'),
  validate(orderIdParamSchema, 'params'),
  ordersController.getById
);
