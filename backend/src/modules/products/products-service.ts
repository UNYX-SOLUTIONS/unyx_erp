import { StatusCodes } from 'http-status-codes';
import { Prisma, type Product, type ProductVariant } from '@prisma/client';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/api-error';
import { writeAudit } from '../../utils/audit';
import { buildPaginationMeta, getPagination } from '../../utils/pagination';
import type {
  CreateProductInput,
  CreateVariantInput,
  ProductDetailDto,
  ProductDto,
  ProductListFilters,
  ProductListResult,
  UpdateProductInput,
  UpdateVariantInput,
  VariantDto,
} from './types/products.types';

function toVariantDto(variant: ProductVariant): VariantDto {
  return {
    id: variant.id,
    productId: variant.productId,
    sku: variant.sku,
    name: variant.name,
    color: variant.color,
    colorHex: variant.colorHex,
    price: variant.price === null ? null : Number(variant.price),
    taxRate: Number(variant.taxRate ?? 15),
    stock: variant.stock,
    imageUrl: variant.imageUrl,
    description: variant.description,
    isActive: variant.isActive,
    sortOrder: variant.sortOrder,
    especificaciones: variant.especificaciones,
    attributes: variant.attributes,
    customFields: variant.customFields,
    createdAt: variant.createdAt.toISOString(),
    updatedAt: variant.updatedAt.toISOString(),
    deletedAt: variant.deletedAt ? variant.deletedAt.toISOString() : null,
  };
}

function toProductDto(product: Product, variants: ProductVariant[]): ProductDto {
  const nonDeletedVariants = variants.filter((variant) => variant.deletedAt === null);
  const effectiveVariants = product.deletedAt ? variants : nonDeletedVariants;
  const prices = effectiveVariants
    .map((variant) => variant.price)
    .filter((price): price is NonNullable<typeof price> => price !== null)
    .map((price) => Number(price));

  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    line: product.line,
    category: product.categoryName,
    subcategory: product.subcategory,
    description: product.description,
    commercialDescription: product.commercialDescription,
    keywords: product.keywords,
    thumbnailUrl:
      product.thumbnailUrl ??
      product.imageUrl ??
      effectiveVariants.find((variant) => Boolean(variant.imageUrl?.trim()))?.imageUrl ??
      null,
    sourceUrl: product.sourceUrl,
    validation: product.validation,
    syncStatus: product.syncStatus,
    isActive: product.isActive,
    variantCount: effectiveVariants.length,
    price: prices.length > 0 ? Math.min(...prices) : null,
    priceFrom: effectiveVariants.length > 1,
    primaryColor: effectiveVariants[0]?.color ?? null,
    stock: effectiveVariants.reduce((sum, variant) => sum + variant.stock, 0),
    customFields: product.customFields,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
    deletedAt: product.deletedAt ? product.deletedAt.toISOString() : null,
  };
}

function buildVariantData(input: {
  sku: string;
  name: string;
  color?: string;
  colorHex?: string;
  price?: number | null;
  taxRate?: number;
  stock?: number;
  imageUrl?: string | null;
  description?: string | null;
  isActive?: boolean;
  sortOrder?: number;
  especificaciones?: Record<string, unknown> | null;
}) {
  return {
    sku: input.sku,
    name: input.name,
    color: input.color || null,
    colorHex: input.colorHex || null,
    price: input.price ?? null,
    salePrice: input.price ?? 0,
    ...(input.taxRate !== undefined ? { taxRate: input.taxRate } : {}),
    stock: input.stock ?? 0,
    imageUrl: input.imageUrl || null,
    description: input.description || null,
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    sortOrder: input.sortOrder ?? 0,
    ...(input.especificaciones !== undefined
      ? {
          especificaciones:
            input.especificaciones === null
              ? Prisma.DbNull
              : (input.especificaciones as Prisma.InputJsonValue),
        }
      : {}),
  };
}

async function generateVariantSku(
  client: Prisma.TransactionClient,
  companyId: string,
  parentSku: string,
  startIndex: number
): Promise<string> {
  let index = startIndex;
  for (;;) {
    const candidate = `${parentSku}-V${index}`;
    const existing = await client.productVariant.findFirst({
      where: { companyId, sku: candidate },
      select: { id: true },
    });
    if (!existing) {
      return candidate;
    }
    index += 1;
  }
}

export async function listProducts(
  actor: AuthUser,
  filters: ProductListFilters
): Promise<ProductListResult> {
  const companyId = actor.companyId;
  const { skip, take, page, limit } = getPagination({
    page: filters.page,
    limit: filters.limit,
  });

  const where: Prisma.ProductWhereInput = {
    companyId,
    ...(filters.includeDeleted ? {} : { deletedAt: null }),
    ...(filters.validation ? { validation: filters.validation } : {}),
    ...(filters.syncStatus ? { syncStatus: filters.syncStatus } : {}),
    ...(filters.line ? { line: filters.line } : {}),
    ...(filters.search
      ? {
          OR: [
            { sku: { contains: filters.search, mode: 'insensitive' } },
            { name: { contains: filters.search, mode: 'insensitive' } },
            { line: { contains: filters.search, mode: 'insensitive' } },
            { categoryName: { contains: filters.search, mode: 'insensitive' } },
            {
              variants: {
                some: {
                  ...(filters.includeDeleted ? {} : { deletedAt: null }),
                  OR: [
                    { sku: { contains: filters.search, mode: 'insensitive' } },
                    { color: { contains: filters.search, mode: 'insensitive' } },
                  ],
                },
              },
            },
          ],
        }
      : {}),
  };

  const [total, products] = await prisma.$transaction([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      skip,
      take,
      include: {
        variants: {
          ...(filters.includeDeleted ? {} : { where: { deletedAt: null } }),
          orderBy: { sortOrder: 'asc' },
        },
      },
    }),
  ]);

  return {
    items: products.map((product) => ({
      ...toProductDto(product, product.variants),
      variants: product.variants.map(toVariantDto),
    })),
    meta: buildPaginationMeta(total, { skip, take, page, limit }),
  };
}

export async function getProductById(actor: AuthUser, id: string): Promise<ProductDetailDto> {
  const product = await prisma.product.findFirst({
    where: { id, companyId: actor.companyId, deletedAt: null },
    include: {
      variants: { where: { deletedAt: null }, orderBy: { sortOrder: 'asc' } },
    },
  });
  if (!product) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Producto no encontrado', 'PRODUCT_NOT_FOUND');
  }
  return {
    ...toProductDto(product, product.variants),
    variants: product.variants.map(toVariantDto),
  };
}

export async function createProduct(
  actor: AuthUser,
  input: CreateProductInput,
  _options: {
    syncExternals?: boolean;
    writeThroughMeta?: boolean;
    writeThroughContifico?: boolean;
    updateTaxonomy?: boolean;
    matchByName?: boolean;
  } = {}
): Promise<ProductDetailDto> {
  const companyId = actor.companyId;

  const existing = await prisma.product.findUnique({
    where: { companyId_sku: { companyId, sku: input.sku } },
  });
  if (existing) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      'Ya existe un producto con ese SKU',
      'PRODUCT_SKU_EXISTS'
    );
  }

  const product = await prisma.$transaction(async (tx) => {
    const created = await tx.product.create({
      data: {
        companyId,
        sku: input.sku,
        name: input.name,
        line: input.line || null,
        categoryName: input.category || null,
        subcategory: input.subcategory || null,
        description: input.description || null,
        commercialDescription: input.commercialDescription || null,
        keywords: input.keywords ?? [],
        thumbnailUrl: input.thumbnailUrl || null,
        sourceUrl: input.sourceUrl || null,
        ...(input.validation ? { validation: input.validation } : {}),
        syncStatus: input.syncStatus ?? 'SIN_SINCRONIZAR',
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        lastSyncedAt: null,
      },
    });

    if (input.variants?.length) {
      for (const [index, variant] of input.variants.entries()) {
        const sku =
          variant.sku ?? (await generateVariantSku(tx, companyId, created.sku, index + 1));
        await tx.productVariant.create({
          data: {
            companyId,
            productId: created.id,
            ...buildVariantData({
              ...variant,
              sku,
              sortOrder: variant.sortOrder ?? index,
            }),
          },
        });
      }
    } else {
      // Todo producto debe tener al menos su variante principal para que el
      // panel de detalle y Altosa muestren SKU/precio/stock.
      await tx.productVariant.create({
        data: {
          companyId,
          productId: created.id,
          sku: created.sku,
          name: 'Estándar',
          price: null,
          stock: 0,
          imageUrl: input.thumbnailUrl ?? null,
          description: input.description || null,
          sortOrder: 0,
        },
      });
    }

    return tx.product.findUniqueOrThrow({
      where: { id: created.id },
      include: { variants: { where: { deletedAt: null }, orderBy: { sortOrder: 'asc' } } },
    });
  });

  await writeAudit({
    companyId,
    userId: actor.id,
    action: 'kb-product.create',
    entity: 'Product',
    entityId: product.id,
    newValues: toProductDto(product, product.variants),
  });

  return getProductById(actor, product.id);
}

export async function updateProduct(
  actor: AuthUser,
  id: string,
  input: UpdateProductInput,
  _options: { writeThroughMeta?: boolean; writeThroughContifico?: boolean } = {}
): Promise<ProductDetailDto> {
  const companyId = actor.companyId;

  const existing = await prisma.product.findFirst({
    where: { id, companyId, deletedAt: null },
    include: { variants: { where: { deletedAt: null }, orderBy: { sortOrder: 'asc' } } },
  });
  if (!existing) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Producto no encontrado', 'PRODUCT_NOT_FOUND');
  }

  if (input.sku && input.sku !== existing.sku) {
    const duplicate = await prisma.product.findUnique({
      where: { companyId_sku: { companyId, sku: input.sku } },
    });
    if (duplicate) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        'Ya existe un producto con ese SKU',
        'PRODUCT_SKU_EXISTS'
      );
    }
  }

  const product = await prisma.product.update({
    where: { id },
    data: {
      ...(input.sku !== undefined ? { sku: input.sku } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.line !== undefined ? { line: input.line || null } : {}),
      ...(input.category !== undefined ? { categoryName: input.category || null } : {}),
      ...(input.subcategory !== undefined ? { subcategory: input.subcategory || null } : {}),
      ...(input.description !== undefined ? { description: input.description || null } : {}),
      ...(input.commercialDescription !== undefined
        ? { commercialDescription: input.commercialDescription || null }
        : {}),
      ...(input.keywords !== undefined ? { keywords: input.keywords } : {}),
      ...(input.thumbnailUrl !== undefined ? { thumbnailUrl: input.thumbnailUrl || null } : {}),
      ...(input.sourceUrl !== undefined ? { sourceUrl: input.sourceUrl || null } : {}),
      ...(input.validation !== undefined ? { validation: input.validation } : {}),
      ...(input.syncStatus !== undefined ? { syncStatus: input.syncStatus } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
    include: { variants: { where: { deletedAt: null }, orderBy: { sortOrder: 'asc' } } },
  });

  await writeAudit({
    companyId,
    userId: actor.id,
    action: 'kb-product.update',
    entity: 'Product',
    entityId: product.id,
    oldValues: toProductDto(existing, existing.variants),
    newValues: toProductDto(product, product.variants),
  });

  return getProductById(actor, id);
}

export async function deleteProduct(actor: AuthUser, id: string): Promise<ProductDto> {
  const companyId = actor.companyId;

  const existing = await prisma.product.findFirst({
    where: { id, companyId, deletedAt: null },
    include: { variants: { where: { deletedAt: null } } },
  });
  if (!existing) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Producto no encontrado', 'PRODUCT_NOT_FOUND');
  }

  const now = new Date();
  const product = await prisma.$transaction(async (tx) => {
    await tx.productVariant.updateMany({
      where: { productId: id, companyId, deletedAt: null },
      data: { isActive: false, deletedAt: now },
    });
    return tx.product.update({ where: { id }, data: { isActive: false, deletedAt: now } });
  });

  await writeAudit({
    companyId,
    userId: actor.id,
    action: 'kb-product.delete',
    entity: 'Product',
    entityId: product.id,
    oldValues: toProductDto(existing, existing.variants),
  });

  return toProductDto(product, []);
}

export async function listVariants(actor: AuthUser, productId: string): Promise<VariantDto[]> {
  const product = await prisma.product.findFirst({
    where: { id: productId, companyId: actor.companyId, deletedAt: null },
  });
  if (!product) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Producto no encontrado', 'PRODUCT_NOT_FOUND');
  }
  const variants = await prisma.productVariant.findMany({
    where: { productId, companyId: actor.companyId, deletedAt: null },
    orderBy: { sortOrder: 'asc' },
  });
  return variants.map(toVariantDto);
}

export async function addVariant(
  actor: AuthUser,
  productId: string,
  input: CreateVariantInput
): Promise<VariantDto> {
  const companyId = actor.companyId;
  const product = await prisma.product.findFirst({
    where: { id: productId, companyId, deletedAt: null },
    include: { _count: { select: { variants: true } } },
  });
  if (!product) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Producto no encontrado', 'PRODUCT_NOT_FOUND');
  }

  if (input.sku) {
    const duplicate = await prisma.productVariant.findFirst({
      where: { companyId, sku: input.sku },
      select: { id: true },
    });
    if (duplicate) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        'Ya existe una variante con ese SKU',
        'VARIANT_SKU_EXISTS'
      );
    }
  }

  const variant = await prisma.$transaction(async (tx) => {
    const sku =
      input.sku ??
      (await generateVariantSku(tx, companyId, product.sku, product._count.variants + 1));
    return tx.productVariant.create({
      data: {
        companyId,
        productId,
        ...buildVariantData({
          ...input,
          sku,
          sortOrder: input.sortOrder ?? product._count.variants,
        }),
      },
    });
  });

  await writeAudit({
    companyId,
    userId: actor.id,
    action: 'kb-variant.create',
    entity: 'ProductVariant',
    entityId: variant.id,
    newValues: toVariantDto(variant),
  });

  return toVariantDto(variant);
}

export async function updateVariant(
  actor: AuthUser,
  productId: string,
  variantId: string,
  input: UpdateVariantInput
): Promise<VariantDto> {
  const companyId = actor.companyId;
  const existing = await prisma.productVariant.findFirst({
    where: {
      id: variantId,
      productId,
      companyId,
      deletedAt: null,
      product: { companyId, deletedAt: null },
    },
    include: { product: { select: { companyId: true } } },
  });
  if (!existing) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Variante no encontrada', 'VARIANT_NOT_FOUND');
  }

  if (input.sku && input.sku !== existing.sku) {
    const duplicate = await prisma.productVariant.findFirst({
      where: { companyId, sku: input.sku },
      select: { id: true },
    });
    if (duplicate) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        'Ya existe una variante con ese SKU',
        'VARIANT_SKU_EXISTS'
      );
    }
  }

  const variant = await prisma.productVariant.update({
    where: { id: variantId },
    data: {
      ...(input.sku !== undefined ? { sku: input.sku } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.color !== undefined ? { color: input.color || null } : {}),
      ...(input.colorHex !== undefined ? { colorHex: input.colorHex || null } : {}),
      ...(input.price !== undefined ? { price: input.price, salePrice: input.price ?? 0 } : {}),
      ...(input.taxRate !== undefined ? { taxRate: input.taxRate } : {}),
      ...(input.stock !== undefined ? { stock: input.stock } : {}),
      ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl || null } : {}),
      ...(input.description !== undefined ? { description: input.description || null } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      ...(input.especificaciones !== undefined
        ? {
            especificaciones:
              input.especificaciones === null
                ? Prisma.DbNull
                : (input.especificaciones as Prisma.InputJsonValue),
          }
        : {}),
    },
  });

  await writeAudit({
    companyId,
    userId: actor.id,
    action: 'kb-variant.update',
    entity: 'ProductVariant',
    entityId: variant.id,
    oldValues: toVariantDto(existing),
    newValues: toVariantDto(variant),
  });

  return toVariantDto(variant);
}

export async function deleteVariant(
  actor: AuthUser,
  productId: string,
  variantId: string
): Promise<VariantDto> {
  const companyId = actor.companyId;
  const existing = await prisma.productVariant.findFirst({
    where: {
      id: variantId,
      productId,
      companyId,
      deletedAt: null,
      product: { companyId, deletedAt: null },
    },
    include: { product: { select: { companyId: true } } },
  });
  if (!existing) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Variante no encontrada', 'VARIANT_NOT_FOUND');
  }

  const variant = await prisma.productVariant.update({
    where: { id: variantId },
    data: { deletedAt: new Date() },
  });

  await writeAudit({
    companyId,
    userId: actor.id,
    action: 'kb-variant.delete',
    entity: 'ProductVariant',
    entityId: variant.id,
    oldValues: toVariantDto(existing),
  });

  return toVariantDto(variant);
}
