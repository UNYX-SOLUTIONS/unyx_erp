import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { ApiError } from '../../utils/api-error';
import { asyncHandler } from '../../utils/async-handler';
import { sendSuccess } from '../../utils/api-response';
import * as altosaService from './altosa-service';
import * as altosaOrchestrator from './altosa-orchestrator';
import * as altosaExternalService from './altosa-external-service';
import * as altosaWriteThrough from './altosa-write-through';
import { altosaCategoriesQuerySchema } from './altosa-schema';
import { markStaleInBackground } from '../../modules/meta-feed/meta-feed-service';
import type {
  AltosaActiveQuery,
  AltosaAllActiveQuery,
  AltosaCatalogCreateBody,
  AltosaCatalogUpdateBody,
  AltosaCategoryCreateBody,
  AltosaCategoryUpdateBody,
  AltosaCreateProductBody,
  AltosaDocumentsQuery,
  AltosaExternalHealthQuery,
  AltosaExternalImportItem,
  AltosaExternalPendingQuery,
  AltosaExternalRepairBody,
  AltosaMetaCatalogItemQuery,
  AltosaMetaCatalogSearchQuery,
  AltosaMetaFeedQuery,
  AltosaProductsQuery,
  AltosaSubcategoryCreateBody,
  AltosaSubcategoryUpdateBody,
  AltosaUpdateProductBody,
  AltosaUpdateVariantBody,
  AltosaVariantBody,
  AltosaWarrantiesQuery,
  AltosaWarrantyCreateBody,
  AltosaWarrantyUpdateBody,
} from './altosa-schema';

function actor(req: Request): AuthUser {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  return req.user;
}

export const listProducts = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as AltosaProductsQuery;
  const { data, meta } = await altosaOrchestrator.listProducts(query, actor(req).companyId);
  sendSuccess(res, data, meta);
});

export const getProductById = asyncHandler(async (req: Request, res: Response) => {
  const { data } = await altosaOrchestrator.getProductById(
    Number(req.params.id),
    actor(req).companyId
  );
  sendSuccess(res, data);
});

export const getProductBySku = asyncHandler(async (req: Request, res: Response) => {
  const { data } = await altosaOrchestrator.getProductByVariantSku(
    String(req.params.sku),
    actor(req).companyId
  );
  sendSuccess(res, data);
});

export const listCategories = asyncHandler(
  async (req: Request, res: Response) => {
    const { scope } = altosaCategoriesQuerySchema.parse(req.query);
    const { data } = await altosaOrchestrator.listCategories(scope, actor(req).companyId);
    sendSuccess(res, data);
  }
);

export const createCategory = asyncHandler(
  async (req: Request, res: Response) => {
    const input = req.body as AltosaCategoryCreateBody;
    const { data } = await altosaService.createCategory(input);
    markStaleInBackground();
    sendSuccess(res, data, undefined, StatusCodes.CREATED);
  }
);

export const updateCategory = asyncHandler(
  async (req: Request, res: Response) => {
    const input = req.body as AltosaCategoryUpdateBody;
    const { data } = await altosaService.updateCategory(
      Number(req.params.id),
      input
    );
    markStaleInBackground();
    sendSuccess(res, data);
  }
);

export const deleteCategory = asyncHandler(
  async (req: Request, res: Response) => {
    const { data } = await altosaService.deleteCategory(Number(req.params.id));
    markStaleInBackground();
    sendSuccess(res, data);
  }
);

export const createSubcategory = asyncHandler(
  async (req: Request, res: Response) => {
    const input = req.body as AltosaSubcategoryCreateBody;
    const { data } = await altosaService.createSubcategory(input);
    markStaleInBackground();
    sendSuccess(res, data, undefined, StatusCodes.CREATED);
  }
);

export const updateSubcategory = asyncHandler(
  async (req: Request, res: Response) => {
    const input = req.body as AltosaSubcategoryUpdateBody;
    const { data } = await altosaService.updateSubcategory(
      Number(req.params.id),
      input
    );
    markStaleInBackground();
    sendSuccess(res, data);
  }
);

export const deleteSubcategory = asyncHandler(
  async (req: Request, res: Response) => {
    const { data } = await altosaService.deleteSubcategory(
      Number(req.params.id)
    );
    markStaleInBackground();
    sendSuccess(res, data);
  }
);

export const listCatalogs = asyncHandler(async (req: Request, res: Response) => {
  if (await altosaOrchestrator.isLocalModeForTenant(actor(req).companyId)) {
    sendSuccess(res, []);
    return;
  }
  const query = req.query as unknown as AltosaAllActiveQuery;
  const { data } = await altosaService.listCatalogs(query);
  sendSuccess(res, data);
});

export const createCatalog = asyncHandler(async (req: Request, res: Response) => {
  const { data } = await altosaService.createCatalog(
    req.body as AltosaCatalogCreateBody
  );
  sendSuccess(res, data, undefined, StatusCodes.CREATED);
});

export const updateCatalog = asyncHandler(async (req: Request, res: Response) => {
  const { data } = await altosaService.updateCatalog(
    Number(req.params.id),
    req.body as AltosaCatalogUpdateBody
  );
  sendSuccess(res, data);
});

export const listLocations = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as AltosaActiveQuery;
  const { data } = await altosaOrchestrator.listLocations(
    query.active ?? true,
    actor(req).companyId
  );
  sendSuccess(res, data);
});

export const listWarranties = asyncHandler(async (req: Request, res: Response) => {
  if (await altosaOrchestrator.isLocalModeForTenant(actor(req).companyId)) {
    sendSuccess(res, []);
    return;
  }
  const query = req.query as unknown as AltosaWarrantiesQuery;
  const { data } = await altosaService.listWarranties(query);
  sendSuccess(res, data);
});

export const createWarranty = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as AltosaWarrantyCreateBody;
  const { data } = await altosaService.createWarranty(input);
  sendSuccess(res, data, undefined, StatusCodes.CREATED);
});

export const updateWarranty = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as AltosaWarrantyUpdateBody;
  const { data } = await altosaService.updateWarranty(
    Number(req.params.id),
    input
  );
  sendSuccess(res, data);
});

export const deleteWarranty = asyncHandler(async (req: Request, res: Response) => {
  const { data } = await altosaService.deleteWarranty(Number(req.params.id));
  sendSuccess(res, data);
});

export const listDocuments = asyncHandler(async (req: Request, res: Response) => {
  if (await altosaOrchestrator.isLocalModeForTenant(actor(req).companyId)) {
    sendSuccess(res, []);
    return;
  }
  const query = req.query as unknown as AltosaDocumentsQuery;
  const { data, meta } = await altosaService.listDocuments(query);
  sendSuccess(res, data, meta);
});

// ---------------------------------------------------------------------------
// Escritura
// ---------------------------------------------------------------------------

export const createProduct = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as AltosaCreateProductBody;
  const currentUser = actor(req);
  if (await altosaOrchestrator.isLocalModeForTenant(currentUser.companyId)) {
    const data = await altosaOrchestrator.createLocalProduct(currentUser, input);
    sendSuccess(res, data, undefined, StatusCodes.CREATED);
    return;
  }
  const data = await altosaWriteThrough.createProduct(currentUser, input);
  sendSuccess(res, data, undefined, StatusCodes.CREATED);
});

export const updateProduct = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as AltosaUpdateProductBody;
  const currentUser = actor(req);
  if (await altosaOrchestrator.isLocalModeForTenant(currentUser.companyId)) {
    const data = await altosaOrchestrator.updateLocalProduct(
      currentUser,
      Number(req.params.id),
      input
    );
    sendSuccess(res, data);
    return;
  }
  const data = await altosaWriteThrough.updateProduct(
    currentUser,
    Number(req.params.id),
    input
  );
  sendSuccess(res, data);
});

export const deleteProduct = asyncHandler(async (req: Request, res: Response) => {
  const currentUser = actor(req);
  if (await altosaOrchestrator.isLocalModeForTenant(currentUser.companyId)) {
    const data = await altosaOrchestrator.deleteLocalProduct(
      currentUser,
      Number(req.params.id),
      req.query.permanent === 'true'
    );
    sendSuccess(res, data);
    return;
  }
  const data = await altosaWriteThrough.deleteProduct(
    currentUser,
    Number(req.params.id),
    req.query.permanent === 'true'
  );
  sendSuccess(res, data);
});

export const createVariant = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as AltosaVariantBody;
  const currentUser = actor(req);
  if (await altosaOrchestrator.isLocalModeForTenant(currentUser.companyId)) {
    const data = await altosaOrchestrator.createLocalVariant(
      currentUser,
      Number(req.params.id),
      input
    );
    sendSuccess(res, data, undefined, StatusCodes.CREATED);
    return;
  }
  const { data } = await altosaService.createVariant(Number(req.params.id), {
    ...input,
    // Una variante nueva del ERP se crea también como producto plano en
    // Contifico y, si aplica, se publica en Meta. La lógica vive en Altosa.
    writeThroughMeta: true,
    writeThroughContifico: true,
  });
  markStaleInBackground();
  sendSuccess(res, data, undefined, StatusCodes.CREATED);
});

export const updateVariant = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as AltosaUpdateVariantBody;
  const currentUser = actor(req);
  if (await altosaOrchestrator.isLocalModeForTenant(currentUser.companyId)) {
    const data = await altosaOrchestrator.updateLocalVariant(
      currentUser,
      Number(req.params.id),
      input
    );
    sendSuccess(res, data);
    return;
  }
  const query = req.query as unknown as { productId?: number };
  const data = await altosaWriteThrough.updateVariant(
    currentUser,
    Number(req.params.id),
    input,
    query.productId,
    {
      userId: currentUser.id,
      companyId: currentUser.companyId,
      ipAddress: req.ip,
      userAgent: req.get('user-agent') ?? undefined,
    }
  );
  sendSuccess(res, data);
});

export const deleteVariant = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as { productId?: number; permanent?: string };
  const currentUser = actor(req);
  if (await altosaOrchestrator.isLocalModeForTenant(currentUser.companyId)) {
    const data = await altosaOrchestrator.deleteLocalVariant(
      currentUser,
      Number(req.params.id),
      query.permanent === 'true'
    );
    sendSuccess(res, data);
    return;
  }
  const data = await altosaWriteThrough.deleteVariant(
    currentUser,
    Number(req.params.id),
    query.productId,
    query.permanent === 'true'
  );
  sendSuccess(res, data);
});

export const uploadVariantImage = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Archivo requerido (campo "file").', 'UPLOAD_MISSING_FILE');
  }
  const { data } = await altosaService.uploadVariantImage(req.file);
  markStaleInBackground();
  sendSuccess(res, data, undefined, StatusCodes.CREATED);
});

export const searchMetaCatalog = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as AltosaMetaCatalogSearchQuery;
  const { data } = await altosaService.searchMetaCatalog(query);
  sendSuccess(res, data);
});

export const getMetaCatalogItem = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as AltosaMetaCatalogItemQuery;
  const { data } = await altosaService.getMetaCatalogItem(query);
  sendSuccess(res, data);
});

export const downloadMetaFeed = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as AltosaMetaFeedQuery;
  const csv = await altosaService.getMetaFeed(query);
  res.status(StatusCodes.OK);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="altosa-meta-catalog.csv"'
  );
  res.setHeader('Cache-Control', 'no-store');
  res.send(csv);
});

export const getExternalPending = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as AltosaExternalPendingQuery;
  const data = await altosaExternalService.getExternalPending(query, actor(req).companyId);
  sendSuccess(res, data);
});

export const importExternalItems = asyncHandler(async (req: Request, res: Response) => {
  const { items } = req.body as { items: AltosaExternalImportItem[] };
  const data = await altosaExternalService.importExternalItems(items);
  markStaleInBackground();
  sendSuccess(res, data, undefined, StatusCodes.CREATED);
});

export const getExternalHealth = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as AltosaExternalHealthQuery;
  const data = await altosaExternalService.getExternalHealth(query, actor(req).companyId);
  sendSuccess(res, data);
});

export const repairExternalMapping = asyncHandler(
  async (req: Request, res: Response) => {
    const input = req.body as AltosaExternalRepairBody;
    const data = await altosaExternalService.repairExternalMapping(input);
    sendSuccess(res, data);
  }
);
