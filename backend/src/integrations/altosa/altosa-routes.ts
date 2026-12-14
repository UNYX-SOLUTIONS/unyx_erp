import { Router } from 'express';
import multer from 'multer';
import { StatusCodes } from 'http-status-codes';
import { ApiError } from '../../utils/api-error';
import { authenticate } from '../../middlewares/auth-middleware';
import { requirePermission } from '../../middlewares/rbac-middleware';
import { validate } from '../../middlewares/validate-middleware';
import { requireTenantIntegration } from '../tenant-integration-resolver';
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

// Datos de catálogo: requieren sesión del ERP.
// El enrutamiento multi-tenant (BD nativa del ERP vs altosa-api) se resuelve
// por empresa vía TenantIntegration. Los endpoints exclusivos de altosa-api
// quedan protegidos por `requireAltosaDedicated`.
const requireAltosaDedicated = requireTenantIntegration('ALTOSA', {
  requiredMode: 'EXTERNAL_DEDICATED',
});

altosaRoutes.use(authenticate);

altosaRoutes.get(
  '/products',
  requirePermission('products.read'),
  validate(altosaProductsQuerySchema, 'query'),
  altosaController.listProducts
);
altosaRoutes.get(
  '/products/sku/:sku',
  requirePermission('products.read'),
  validate(altosaSkuParamSchema, 'params'),
  altosaController.getProductBySku
);
altosaRoutes.get(
  '/products/:id',
  requirePermission('products.read'),
  validate(altosaIdParamSchema, 'params'),
  altosaController.getProductById
);
altosaRoutes.post(
  '/products',
  requirePermission('products.create'),
  validate(altosaCreateProductBodySchema),
  altosaController.createProduct
);
altosaRoutes.patch(
  '/products/:id',
  requirePermission('products.update'),
  validate(altosaIdParamSchema, 'params'),
  validate(altosaUpdateProductBodySchema),
  altosaController.updateProduct
);
altosaRoutes.delete(
  '/products/:id',
  requirePermission('products.delete'),
  validate(altosaIdParamSchema, 'params'),
  validate(altosaPermanentDeleteQuerySchema, 'query'),
  altosaController.deleteProduct
);
altosaRoutes.post(
  '/products/:id/variants',
  requirePermission('products.create'),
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
  requirePermission('products.delete'),
  validate(altosaIdParamSchema, 'params'),
  validate(altosaVariantProductQuerySchema, 'query'),
  altosaController.deleteVariant
);

altosaRoutes.get(
  '/meta/catalog/search',
  requireAltosaDedicated,
  requirePermission('products.read'),
  validate(altosaMetaCatalogSearchQuerySchema, 'query'),
  altosaController.searchMetaCatalog
);
altosaRoutes.get(
  '/meta/catalog/item',
  requireAltosaDedicated,
  requirePermission('products.read'),
  validate(altosaMetaCatalogItemQuerySchema, 'query'),
  altosaController.getMetaCatalogItem
);
altosaRoutes.get(
  '/meta-feed.csv',
  requireAltosaDedicated,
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
  requireAltosaDedicated,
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
  requireAltosaDedicated,
  requirePermission('products.update'),
  validate(altosaExternalRepairBodySchema),
  altosaController.repairExternalMapping
);

altosaRoutes.get(
  '/categories',
  requirePermission('products.read'),
  altosaController.listCategories
);
altosaRoutes.post(
  '/categories',
  requireAltosaDedicated,
  requirePermission('products.update'),
  validate(altosaCategoryCreateBodySchema),
  altosaController.createCategory
);
altosaRoutes.patch(
  '/categories/:id',
  requireAltosaDedicated,
  requirePermission('products.update'),
  validate(altosaIdParamSchema, 'params'),
  validate(altosaCategoryUpdateBodySchema),
  altosaController.updateCategory
);
altosaRoutes.delete(
  '/categories/:id',
  requireAltosaDedicated,
  requirePermission('products.update'),
  validate(altosaIdParamSchema, 'params'),
  altosaController.deleteCategory
);
altosaRoutes.post(
  '/subcategories',
  requireAltosaDedicated,
  requirePermission('products.update'),
  validate(altosaSubcategoryCreateBodySchema),
  altosaController.createSubcategory
);
altosaRoutes.patch(
  '/subcategories/:id',
  requireAltosaDedicated,
  requirePermission('products.update'),
  validate(altosaIdParamSchema, 'params'),
  validate(altosaSubcategoryUpdateBodySchema),
  altosaController.updateSubcategory
);
altosaRoutes.delete(
  '/subcategories/:id',
  requireAltosaDedicated,
  requirePermission('products.update'),
  validate(altosaIdParamSchema, 'params'),
  altosaController.deleteSubcategory
);
altosaRoutes.get(
  '/catalogs',
  requirePermission('products.read'),
  validate(altosaAllActiveQuerySchema, 'query'),
  altosaController.listCatalogs
);
altosaRoutes.post(
  '/catalogs',
  requireAltosaDedicated,
  requirePermission('products.update'),
  validate(altosaCatalogCreateBodySchema),
  altosaController.createCatalog
);
altosaRoutes.patch(
  '/catalogs/:id',
  requireAltosaDedicated,
  requirePermission('products.update'),
  validate(altosaIdParamSchema, 'params'),
  validate(altosaCatalogUpdateBodySchema),
  altosaController.updateCatalog
);
altosaRoutes.get(
  '/locations',
  requirePermission('products.read'),
  validate(altosaActiveQuerySchema, 'query'),
  altosaController.listLocations
);
altosaRoutes.get(
  '/warranties',
  requirePermission('products.read'),
  validate(altosaWarrantiesQuerySchema, 'query'),
  altosaController.listWarranties
);
altosaRoutes.post(
  '/warranties',
  requireAltosaDedicated,
  requirePermission('products.create'),
  validate(altosaWarrantyCreateBodySchema),
  altosaController.createWarranty
);
altosaRoutes.patch(
  '/warranties/:id',
  requireAltosaDedicated,
  requirePermission('products.update'),
  validate(altosaIdParamSchema, 'params'),
  validate(altosaWarrantyUpdateBodySchema),
  altosaController.updateWarranty
);
altosaRoutes.delete(
  '/warranties/:id',
  requireAltosaDedicated,
  requirePermission('products.update'),
  validate(altosaIdParamSchema, 'params'),
  altosaController.deleteWarranty
);
altosaRoutes.get(
  '/documents',
  requirePermission('products.read'),
  validate(altosaDocumentsQuerySchema, 'query'),
  altosaController.listDocuments
);

// Subida de imágenes de variantes (pasa directo a altosa-api).
altosaRoutes.post(
  '/uploads/variants',
  requireAltosaDedicated,
  requirePermission('products.update'),
  imageUpload.single('file'),
  altosaController.uploadVariantImage
);
