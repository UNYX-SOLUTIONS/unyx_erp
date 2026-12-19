import { Router } from 'express';
import { authenticate } from '../../middlewares/auth-middleware';
import { requireAnyPermission, requirePermission } from '../../middlewares/rbac-middleware';
import { validate } from '../../middlewares/validate-middleware';
import * as productsController from './products-controller';
import {
  createProductSchema,
  createVariantSchema,
  listProductsQuerySchema,
  productIdParamSchema,
  updateProductSchema,
  updateVariantSchema,
  variantParamsSchema,
} from './dto/products.dto';

export const productsRoutes = Router();

productsRoutes.use(authenticate);

productsRoutes.get(
  '/',
  requireAnyPermission('warehouses.read', 'orders.read'),
  validate(listProductsQuerySchema, 'query'),
  productsController.list
);
productsRoutes.get(
  '/:id',
  requireAnyPermission('warehouses.read', 'orders.read'),
  validate(productIdParamSchema, 'params'),
  productsController.getById
);
productsRoutes.post(
  '/',
  requirePermission('warehouses.create'),
  validate(createProductSchema),
  productsController.create
);
productsRoutes.patch(
  '/:id',
  requirePermission('warehouses.update'),
  validate(productIdParamSchema, 'params'),
  validate(updateProductSchema),
  productsController.update
);
productsRoutes.delete(
  '/:id',
  requirePermission('warehouses.delete'),
  validate(productIdParamSchema, 'params'),
  productsController.remove
);

productsRoutes.get(
  '/:id/variants',
  requireAnyPermission('warehouses.read', 'orders.read'),
  validate(productIdParamSchema, 'params'),
  productsController.listVariants
);
productsRoutes.post(
  '/:id/variants',
  requirePermission('warehouses.create'),
  validate(productIdParamSchema, 'params'),
  validate(createVariantSchema),
  productsController.addVariant
);
productsRoutes.patch(
  '/:id/variants/:variantId',
  requirePermission('warehouses.update'),
  validate(variantParamsSchema, 'params'),
  validate(updateVariantSchema),
  productsController.updateVariant
);
productsRoutes.delete(
  '/:id/variants/:variantId',
  requirePermission('warehouses.delete'),
  validate(variantParamsSchema, 'params'),
  productsController.removeVariant
);
