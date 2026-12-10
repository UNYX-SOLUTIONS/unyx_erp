import { Router } from 'express';
import { authenticate } from '../../middlewares/auth-middleware';
import { requirePermission } from '../../middlewares/rbac-middleware';
import { validate } from '../../middlewares/validate-middleware';
import * as warehousesController from './warehouses-controller';
import {
  createWarehouseSchema,
  listWarehousesQuerySchema,
  updateWarehouseSchema,
  updateWarehouseStatusSchema,
  warehouseIdParamSchema,
} from './dto/warehouses.dto';

export const warehousesRoutes = Router();

warehousesRoutes.use(authenticate);

warehousesRoutes.get(
  '/options',
  requirePermission('warehouses.read'),
  warehousesController.options
);

warehousesRoutes.get(
  '/',
  requirePermission('warehouses.read'),
  validate(listWarehousesQuerySchema, 'query'),
  warehousesController.list
);

warehousesRoutes.get(
  '/:id',
  requirePermission('warehouses.read'),
  validate(warehouseIdParamSchema, 'params'),
  warehousesController.getById
);

warehousesRoutes.post(
  '/',
  requirePermission('warehouses.create'),
  validate(createWarehouseSchema),
  warehousesController.create
);

warehousesRoutes.patch(
  '/:id',
  requirePermission('warehouses.update'),
  validate(warehouseIdParamSchema, 'params'),
  validate(updateWarehouseSchema),
  warehousesController.update
);

warehousesRoutes.patch(
  '/:id/status',
  requirePermission('warehouses.update'),
  validate(warehouseIdParamSchema, 'params'),
  validate(updateWarehouseStatusSchema),
  warehousesController.updateStatus
);

warehousesRoutes.delete(
  '/:id',
  requirePermission('warehouses.delete'),
  validate(warehouseIdParamSchema, 'params'),
  warehousesController.remove
);
