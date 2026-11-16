import { Router } from 'express';
import multer from 'multer';
import { StatusCodes } from 'http-status-codes';
import { ApiError } from '../../utils/api-error';
import { authenticate } from '../../middlewares/auth-middleware';
import { requirePermission } from '../../middlewares/rbac-middleware';
import { validate } from '../../middlewares/validate-middleware';
import * as altosaController from './altosa-controller';
import {
  altosaActiveQuerySchema,
  altosaAllActiveQuerySchema,
  altosaCatalogCreateBodySchema,
  altosaCatalogUpdateBodySchema,
  altosaCategoryCreateBodySchema,
  altosaCategoryUpdateBodySchema,
  altosaCreateProductBodySchema,
  altosaDocumentsQuerySchema,
  altosaExternalHealthQuerySchema,
  altosaExternalImportBodySchema,
  altosaExternalPendingQuerySchema,
  altosaExternalRepairBodySchema,
  altosaIdParamSchema,
  altosaMetaCatalogItemQuerySchema,
  altosaMetaCatalogSearchQuerySchema,
  altosaMetaFeedQuerySchema,
  altosaPermanentDeleteQuerySchema,
  altosaProductsQuerySchema,
  altosaSkuParamSchema,
  altosaSubcategoryCreateBodySchema,
  altosaSubcategoryUpdateBodySchema,
  altosaUpdateProductBodySchema,
  altosaUpdateVariantBodySchema,
  altosaVariantBodySchema,
  altosaVariantProductQuerySchema,
  altosaWarrantiesQuerySchema,
  altosaWarrantyCreateBodySchema,
  altosaWarrantyUpdateBodySchema,
} from './altosa-schema';

export const altosaRoutes = Router();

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

// Datos del cliente Altosa (solo lectura): requieren sesión del ERP.
// El navegador nunca habla con altosa-api: todo pasa por aquí (patrón BFF).
altosaRoutes.use(authenticate);

altosaRoutes.get(
  '/products',
  validate(altosaProductsQuerySchema, 'query'),
  altosaController.listProducts
);
altosaRoutes.get(
  '/products/sku/:sku',
  validate(altosaSkuParamSchema, 'params'),
  altosaController.getProductBySku
);
altosaRoutes.get(
  '/products/:id',
  validate(altosaIdParamSchema, 'params'),
  altosaController.getProductById
);
altosaRoutes.post(
  '/products',
  validate(altosaCreateProductBodySchema),
  altosaController.createProduct
);
altosaRoutes.patch(
  '/products/:id',
  validate(altosaIdParamSchema, 'params'),
  validate(altosaUpdateProductBodySchema),
  altosaController.updateProduct
);
altosaRoutes.delete(
  '/products/:id',
  validate(altosaIdParamSchema, 'params'),
  validate(altosaPermanentDeleteQuerySchema, 'query'),
  altosaController.deleteProduct
);
altosaRoutes.post(
  '/products/:id/variants',
  validate(altosaIdParamSchema, 'params'),
  validate(altosaVariantBodySchema),
  altosaController.createVariant
);
altosaRoutes.patch(
  '/variants/:id',
  requirePermission('products.update'),
  validate(altosaIdParamSchema, 'params'),
  validate(altosaVariantProductQuerySchema, 'query'),
  validate(altosaUpdateVariantBodySchema),
  altosaController.updateVariant
);
altosaRoutes.delete(
  '/variants/:id',
  validate(altosaIdParamSchema, 'params'),
  validate(altosaVariantProductQuerySchema, 'query'),
  altosaController.deleteVariant
);

altosaRoutes.get(
  '/meta/catalog/search',
  requirePermission('products.read'),
  validate(altosaMetaCatalogSearchQuerySchema, 'query'),
  altosaController.searchMetaCatalog
);
altosaRoutes.get(
  '/meta/catalog/item',
  requirePermission('products.read'),
  validate(altosaMetaCatalogItemQuerySchema, 'query'),
  altosaController.getMetaCatalogItem
);
altosaRoutes.get(
  '/meta-feed.csv',
  requirePermission('products.read'),
  validate(altosaMetaFeedQuerySchema, 'query'),
  altosaController.downloadMetaFeed
);

altosaRoutes.get(
  '/external/pending',
  requirePermission('products.read'),
  validate(altosaExternalPendingQuerySchema, 'query'),
  altosaController.getExternalPending
);
altosaRoutes.post(
  '/external/import',
  requirePermission('products.create'),
  validate(altosaExternalImportBodySchema),
  altosaController.importExternalItems
);
altosaRoutes.get(
  '/external/health',
  requirePermission('products.read'),
  validate(altosaExternalHealthQuerySchema, 'query'),
  altosaController.getExternalHealth
);
altosaRoutes.post(
  '/external/repair',
  requirePermission('products.update'),
  validate(altosaExternalRepairBodySchema),
  altosaController.repairExternalMapping
);

altosaRoutes.get('/categories', altosaController.listCategories);
altosaRoutes.post(
  '/categories',
  requirePermission('products.update'),
  validate(altosaCategoryCreateBodySchema),
  altosaController.createCategory
);
altosaRoutes.patch(
  '/categories/:id',
  requirePermission('products.update'),
  validate(altosaIdParamSchema, 'params'),
  validate(altosaCategoryUpdateBodySchema),
  altosaController.updateCategory
);
altosaRoutes.delete(
  '/categories/:id',
  requirePermission('products.update'),
  validate(altosaIdParamSchema, 'params'),
  altosaController.deleteCategory
);
altosaRoutes.post(
  '/subcategories',
  requirePermission('products.update'),
  validate(altosaSubcategoryCreateBodySchema),
  altosaController.createSubcategory
);
altosaRoutes.patch(
  '/subcategories/:id',
  requirePermission('products.update'),
  validate(altosaIdParamSchema, 'params'),
  validate(altosaSubcategoryUpdateBodySchema),
  altosaController.updateSubcategory
);
altosaRoutes.delete(
  '/subcategories/:id',
  requirePermission('products.update'),
  validate(altosaIdParamSchema, 'params'),
  altosaController.deleteSubcategory
);
altosaRoutes.get(
  '/catalogs',
  validate(altosaAllActiveQuerySchema, 'query'),
  altosaController.listCatalogs
);
altosaRoutes.post(
  '/catalogs',
  requirePermission('products.update'),
  validate(altosaCatalogCreateBodySchema),
  altosaController.createCatalog
);
altosaRoutes.patch(
  '/catalogs/:id',
  requirePermission('products.update'),
  validate(altosaIdParamSchema, 'params'),
  validate(altosaCatalogUpdateBodySchema),
  altosaController.updateCatalog
);
altosaRoutes.get(
  '/locations',
  validate(altosaActiveQuerySchema, 'query'),
  altosaController.listLocations
);
altosaRoutes.get(
  '/warranties',
  validate(altosaWarrantiesQuerySchema, 'query'),
  altosaController.listWarranties
);
altosaRoutes.post(
  '/warranties',
  requirePermission('products.create'),
  validate(altosaWarrantyCreateBodySchema),
  altosaController.createWarranty
);
altosaRoutes.patch(
  '/warranties/:id',
  requirePermission('products.update'),
  validate(altosaIdParamSchema, 'params'),
  validate(altosaWarrantyUpdateBodySchema),
  altosaController.updateWarranty
);
altosaRoutes.delete(
  '/warranties/:id',
  requirePermission('products.update'),
  validate(altosaIdParamSchema, 'params'),
  altosaController.deleteWarranty
);
altosaRoutes.get(
  '/documents',
  validate(altosaDocumentsQuerySchema, 'query'),
  altosaController.listDocuments
);

// Subida de imágenes de variantes (pasa directo a altosa-api).
altosaRoutes.post(
  '/uploads/variants',
  imageUpload.single('file'),
  altosaController.uploadVariantImage
);
