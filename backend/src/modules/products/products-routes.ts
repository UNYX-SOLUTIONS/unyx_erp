import { Router } from 'express';
import multer from 'multer';
import { StatusCodes } from 'http-status-codes';
import { ApiError } from '../../utils/api-error';
import { authenticate } from '../../middlewares/auth-middleware';
import { requireAnyPermission, requirePermission } from '../../middlewares/rbac-middleware';
import { validate } from '../../middlewares/validate-middleware';
import * as productsController from './products-controller';
import {
  createProductSchema,
  createVariantSchema,
  deleteProductQuerySchema,
  listProductsQuerySchema,
  productDetailQuerySchema,
  productIdParamSchema,
  updateProductSchema,
  updateVariantSchema,
  variantParamsSchema,
} from './dto/products.dto';

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    if (!ALLOWED_IMAGE_MIME.has(file.mimetype)) {
      callback(
        new ApiError(
          StatusCodes.BAD_REQUEST,
          'Formato no permitido. Usa JPG, PNG, WEBP o GIF.',
          'UPLOAD_INVALID_TYPE'
        )
      );
      return;
    }
    callback(null, true);
  },
});

export const productsRoutes = Router();

// Público para poder renderizar <img src="/api/v1/products/uploads/..." /> desde el navegador.
productsRoutes.get('/uploads/:filename', productsController.serveImage);

productsRoutes.use(authenticate);

productsRoutes.post(
  '/uploads/image',
  requirePermission('warehouses.update'),
  imageUpload.single('file'),
  productsController.uploadImage
);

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
  validate(productDetailQuerySchema, 'query'),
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
  validate(deleteProductQuerySchema, 'query'),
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
  validate(deleteProductQuerySchema, 'query'),
  productsController.removeVariant
);
