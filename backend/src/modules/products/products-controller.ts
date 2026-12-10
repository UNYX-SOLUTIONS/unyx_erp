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

function actor(req: Request): AuthUser {
  if (!req.user) {
    throw new ApiError(StatusCodes.UNAUTHORIZED, 'Usuario no autenticado', 'AUTH_REQUIRED');
  }
  return req.user;
}

export const list = asyncHandler(async (req: Request, res: Response) => {
  const filters = req.query as unknown as ProductListFilters;
  const { items, meta } = await productsService.listProducts(actor(req), filters);
  sendSuccess(res, items, meta);
});

export const getById = asyncHandler(async (req: Request, res: Response) => {
  const product = await productsService.getProductById(actor(req), req.params.id as string);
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
  const product = await productsService.deleteProduct(actor(req), req.params.id as string);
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
  const variant = await productsService.deleteVariant(
    actor(req),
    req.params.id as string,
    req.params.variantId as string
  );
  sendSuccess(res, variant);
});
