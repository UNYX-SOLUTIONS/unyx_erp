import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { asyncHandler } from '../../utils/async-handler';
import { ApiError } from '../../utils/api-error';
import { sendSuccess } from '../../utils/api-response';
import * as productsService from './products-service';
import type {
  CreateProductInput,
  CreateVariantInput,
  ProductListFilters,
  UpdateProductInput,
  UpdateVariantInput,
} from './types/products.types';

const PRODUCT_UPLOADS_DIR = path.resolve(process.cwd(), 'uploads/products');
const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+$/;
const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

function actor(req: Request): AuthUser {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  return req.user;
}

export const uploadImage = asyncHandler(async (req: Request, res: Response) => {
  actor(req);
  const file = req.file;
  if (!file) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Debes enviar un archivo de imagen.', 'UPLOAD_MISSING');
  }
  const ext = MIME_TO_EXT[file.mimetype] ?? '.jpg';
  const filename = `${crypto.randomUUID()}${ext}`;
  await fs.mkdir(PRODUCT_UPLOADS_DIR, { recursive: true });
  await fs.writeFile(path.join(PRODUCT_UPLOADS_DIR, filename), file.buffer);
  const url = `/api/v1/products/uploads/${filename}`;
  sendSuccess(res, { url, path: url }, undefined, StatusCodes.CREATED);
});

export const serveImage = asyncHandler(async (req: Request, res: Response) => {
  const rawName = String(req.params.filename ?? '');
  const filename = path.basename(rawName);
  if (!SAFE_FILENAME_RE.test(filename)) {
    throw new ApiError(StatusCodes.BAD_REQUEST, 'Nombre de archivo inválido.', 'INVALID_FILENAME');
  }
  const fullPath = path.join(PRODUCT_UPLOADS_DIR, filename);
  try {
    await fs.access(fullPath);
  } catch {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Imagen no encontrada.', 'UPLOAD_NOT_FOUND');
  }
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.sendFile(fullPath);
});

export const list = asyncHandler(async (req: Request, res: Response) => {
  const filters = req.query as unknown as ProductListFilters;
  const { items, meta } = await productsService.listProducts(actor(req), filters);
  sendSuccess(res, items, meta);
});

export const getById = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as { includeDeleted?: boolean };
  const product = await productsService.getProductById(actor(req), req.params.id as string, {
    includeDeleted: query.includeDeleted,
  });
  sendSuccess(res, product);
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const product = await productsService.createProduct(
    actor(req),
    req.body as CreateProductInput
  );
  sendSuccess(res, product, undefined, StatusCodes.CREATED);
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const product = await productsService.updateProduct(
    actor(req),
    req.params.id as string,
    req.body as UpdateProductInput
  );
  sendSuccess(res, product);
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as { permanent?: boolean };
  const product = await productsService.deleteProduct(actor(req), req.params.id as string, {
    permanent: query.permanent,
  });
  sendSuccess(res, product);
});

export const listVariants = asyncHandler(async (req: Request, res: Response) => {
  const variants = await productsService.listVariants(actor(req), req.params.id as string);
  sendSuccess(res, variants);
});

export const addVariant = asyncHandler(async (req: Request, res: Response) => {
  const variant = await productsService.addVariant(
    actor(req),
    req.params.id as string,
    req.body as CreateVariantInput
  );
  sendSuccess(res, variant, undefined, StatusCodes.CREATED);
});

export const updateVariant = asyncHandler(async (req: Request, res: Response) => {
  const variant = await productsService.updateVariant(
    actor(req),
    req.params.id as string,
    req.params.variantId as string,
    req.body as UpdateVariantInput
  );
  sendSuccess(res, variant);
});

export const removeVariant = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as { permanent?: boolean };
  const variant = await productsService.deleteVariant(
    actor(req),
    req.params.id as string,
    req.params.variantId as string,
    { permanent: query.permanent }
  );
  sendSuccess(res, variant);
});
