import { StatusCodes } from 'http-status-codes';
import { Prisma, type Product, type ProductVariant } from '@prisma/client';
import { prisma } from '../../config/database';
import {
  ensureVariantContificoProduct,
  isContificoConfigured,
  resolveContificoCategoryId,
  resolveVariantContificoProduct,
  updateContificoProduct,
  type ContificoSyncMeta,
} from '../../integrations/contifico/contifico-client';
import { registerInventoryMovement } from '../warehouses/warehouse-inventory.service';
import { ApiError } from '../../utils/api-error';
import { logger } from '../../config/logger';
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
  WarehouseStockSummaryDto,
} from './types/products.types';

async function loadWarehouseStocksForVariants(
  companyId: string,
  variants: Array<{ id: string; sku: string }>
): Promise<Map<string, WarehouseStockSummaryDto[]>> {
  const result = new Map<string, WarehouseStockSummaryDto[]>();
  if (variants.length === 0) {
    return result;
  }
  const variantIds = variants.map((v) => v.id);
  const variantSkus = variants.map((v) => v.sku).filter(Boolean);
  const skuToVariantId = new Map(variants.map((v) => [v.sku, v.id]));

  const rows = await prisma.stock.findMany({
    where: {
      companyId,
      OR: [
        { variantId: { in: variantIds } },
        ...(variantSkus.length > 0 ? [{ variantSku: { in: variantSkus } }] : []),
      ],
    },
    include: {
      warehouse: { select: { id: true, code: true, name: true } },
    },
  });

  const grouped = new Map<string, Map<string, WarehouseStockSummaryDto>>();
  for (const row of rows) {
    const vId = row.variantId ?? (row.variantSku ? skuToVariantId.get(row.variantSku) : null);
    if (!vId) continue;
    let perWh = grouped.get(vId);
    if (!perWh) {
      perWh = new Map();
      grouped.set(vId, perWh);
    }
    const existing = perWh.get(row.warehouseId);
    const qty = Math.trunc(Number(row.quantity));
    const reserved = Math.trunc(Number(row.reserved));
    const unavailable = Math.trunc(Number(row.unavailable));
    if (existing) {
      existing.quantity += qty;
      existing.reserved += reserved;
      existing.unavailable += unavailable;
    } else {
      perWh.set(row.warehouseId, {
        warehouseId: row.warehouse.id,
        warehouseCode: row.warehouse.code,
        warehouseName: row.warehouse.name,
        quantity: qty,
        reserved,
        unavailable,
      });
    }
  }

  for (const [vId, perWh] of Array.from(grouped.entries())) {
    result.set(
      vId,
      Array.from(perWh.values()).sort((a, b) => a.warehouseCode.localeCompare(b.warehouseCode))
    );
  }
  return result;
}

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

  const allVariants = products.flatMap((product) =>
    product.variants.map((variant) => ({ id: variant.id, sku: variant.sku }))
  );
  const stockByVariant = await loadWarehouseStocksForVariants(
    actor.companyId,
    allVariants
  );

  return {
    items: products.map((product) => ({
      ...toProductDto(product, product.variants),
      variants: product.variants.map((variant) => ({
        ...toVariantDto(variant),
        warehouseStocks: stockByVariant.get(variant.id) ?? [],
      })),
    })),
    meta: buildPaginationMeta(total, { skip, take, page, limit }),
  };
}

export async function getProductById(
  actor: AuthUser,
  id: string,
  options: { includeDeleted?: boolean } = {}
): Promise<ProductDetailDto> {
  const includeDeleted = Boolean(options.includeDeleted);
  const product = await prisma.product.findFirst({
    where: {
      id,
      companyId: actor.companyId,
      ...(includeDeleted ? {} : { deletedAt: null }),
    },
    include: {
      variants: {
        ...(includeDeleted ? {} : { where: { deletedAt: null } }),
        orderBy: { sortOrder: 'asc' },
      },
    },
  });
  if (!product) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Producto no encontrado', 'PRODUCT_NOT_FOUND');
  }
  const stockByVariant = await loadWarehouseStocksForVariants(
    actor.companyId,
    product.variants.map((v) => ({ id: v.id, sku: v.sku }))
  );
  return {
    ...toProductDto(product, product.variants),
    variants: product.variants.map((v) => ({
      ...toVariantDto(v),
      warehouseStocks: stockByVariant.get(v.id) ?? [],
    })),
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

  if (isContificoConfigured()) {
    let anySynced = false;
    for (const v of product.variants) {
      try {
        const res = await ensureVariantContificoProduct({
          id: v.id,
          sku: v.sku,
          name: v.name || product.name,
          price: v.price === null ? 0 : Number(v.price),
          taxRate: Number(v.taxRate ?? 15),
          description: v.description ?? product.description,
          categoryName: product.categoryName ?? product.line,
          isActive: v.isActive,
          customFields: v.customFields,
        });
        if (res.contificoProductId) anySynced = true;
      } catch (error) {
        logger.warn(
          { err: error, productId: product.id, sku: v.sku },
          'Error creando producto/variante en Contífico'
        );
      }
    }
    if (anySynced) {
      await prisma.product.update({
        where: { id: product.id },
        data: { syncStatus: 'SINCRONIZADO', lastSyncedAt: new Date() },
      });
    }
  }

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
    where: { id, companyId },
    include: { variants: { orderBy: { sortOrder: 'asc' } } },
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

  const isReactivating = input.isActive === true && existing.deletedAt !== null;
  const isInactivating = input.isActive === false;

  const product = await prisma.$transaction(async (tx) => {
    const updated = await tx.product.update({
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
        ...(isReactivating ? { deletedAt: null } : {}),
      },
      include: { variants: { orderBy: { sortOrder: 'asc' } } },
    });

    if (isReactivating) {
      await tx.productVariant.updateMany({
        where: { productId: id, companyId },
        data: { isActive: true, deletedAt: null },
      });
    } else if (isInactivating) {
      await tx.productVariant.updateMany({
        where: { productId: id, companyId, deletedAt: null },
        data: { isActive: false },
      });
    }

    return updated;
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

  const productMetaChanged =
    input.name !== undefined ||
    input.category !== undefined ||
    input.line !== undefined ||
    input.description !== undefined ||
    input.isActive !== undefined;

  if (productMetaChanged && isContificoConfigured()) {
    let anySynced = false;
    const categoryChanged = input.category !== undefined || input.line !== undefined;
    const categoriaId = categoryChanged
      ? await resolveContificoCategoryId(product.categoryName ?? product.line)
      : undefined;
    const targetVariants =
      isReactivating || isInactivating
        ? product.variants
        : product.variants.filter((v) => v.deletedAt === null);

    for (const v of targetVariants) {
      try {
        const ensured = await ensureVariantContificoProduct({
          id: v.id,
          sku: v.sku,
          name: v.name || product.name,
          price: v.price === null ? 0 : Number(v.price),
          taxRate: Number(v.taxRate ?? 15),
          description: v.description ?? product.description,
          categoryName: product.categoryName ?? product.line,
          isActive: v.isActive,
          customFields: v.customFields,
        });
        if (!ensured.contificoProductId) continue;

        const patch: Record<string, unknown> = {};
        if (input.isActive !== undefined) patch.estado = input.isActive ? 'A' : 'I';
        if (categoriaId) patch.categoria_id = categoriaId;
        if (input.description !== undefined) patch.descripcion = input.description || '';
        if (product.variants.length === 1 && input.name !== undefined) {
          patch.nombre = input.name;
        }
        if (Object.keys(patch).length > 0) {
          await updateContificoProduct(ensured.contificoProductId, patch);
        }
        anySynced = true;
      } catch (error) {
        logger.warn(
          { err: error, productId: product.id, sku: v.sku },
          'Error actualizando producto/variante en Contífico'
        );
      }
    }
    if (anySynced) {
      await prisma.product.update({
        where: { id: product.id },
        data: { syncStatus: 'SINCRONIZADO', lastSyncedAt: new Date() },
      });
    }
  }

  return getProductById(actor, id, { includeDeleted: true });
}

export async function deleteProduct(
  actor: AuthUser,
  id: string,
  options: { permanent?: boolean } = {}
): Promise<ProductDto> {
  const companyId = actor.companyId;
  const permanent = Boolean(options.permanent);

  const existing = await prisma.product.findFirst({
    where: { id, companyId, ...(permanent ? {} : { deletedAt: null }) },
    include: { variants: true },
  });
  if (!existing) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Producto no encontrado', 'PRODUCT_NOT_FOUND');
  }

  if (permanent) {
    try {
      await prisma.$transaction(async (tx) => {
        await tx.productVariant.deleteMany({ where: { productId: id, companyId } });
        await tx.product.delete({ where: { id } });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw new ApiError(
          StatusCodes.CONFLICT,
          'No se puede eliminar permanentemente porque tiene movimientos, pedidos o stock asociado.',
          'PRODUCT_HAS_REFERENCES'
        );
      }
      throw error;
    }

    await writeAudit({
      companyId,
      userId: actor.id,
      action: 'kb-product.permanent_delete',
      entity: 'Product',
      entityId: existing.id,
      oldValues: toProductDto(existing, existing.variants),
    });

    return toProductDto(existing, existing.variants);
  }

  const now = new Date();
  const product = await prisma.$transaction(async (tx) => {
    await tx.productVariant.updateMany({
      where: { productId: id, companyId, deletedAt: null },
      data: { isActive: false, deletedAt: now },
    });
    return tx.product.update({
      where: { id },
      data: { isActive: false, deletedAt: now },
      include: { variants: { orderBy: { sortOrder: 'asc' } } },
    });
  });

  await writeAudit({
    companyId,
    userId: actor.id,
    action: 'kb-product.delete',
    entity: 'Product',
    entityId: product.id,
    oldValues: toProductDto(existing, existing.variants),
  });

  if (isContificoConfigured()) {
    for (const v of existing.variants) {
      try {
        const resolved = await resolveVariantContificoProduct({
          id: v.id,
          sku: v.sku,
          customFields: v.customFields,
        });
        if (resolved.contificoProductId) {
          await updateContificoProduct(resolved.contificoProductId, { estado: 'I' });
        }
      } catch (error) {
        logger.warn(
          { err: error, productId: id, sku: v.sku },
          'Error inactivando variante en Contífico tras anular producto'
        );
      }
    }
  }

  return toProductDto(product, product.variants);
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

  let contificoSync: ContificoSyncMeta | undefined;
  if (isContificoConfigured()) {
    try {
      const ensured = await ensureVariantContificoProduct({
        id: variant.id,
        sku: variant.sku,
        name: variant.name || product.name,
        price: variant.price === null ? 0 : Number(variant.price),
        taxRate: Number(variant.taxRate ?? 15),
        description: variant.description ?? product.description,
        categoryName: product.categoryName ?? product.line,
        isActive: variant.isActive,
        customFields: variant.customFields,
      });
      if (ensured.contificoProductId) {
        contificoSync = {
          synced: true,
          status: 'SYNCED',
          externalId: ensured.contificoProductId,
          externalCode: variant.sku,
          message: ensured.created
            ? 'Variante creada en Contífico.'
            : 'Variante vinculada con Contífico.',
        };
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.warn(
        { err: error, productId, sku: variant.sku },
        'Error creando variante en Contífico'
      );
      contificoSync = {
        synced: false,
        status: 'ERROR',
        message,
      };
    }
  }

  return {
    ...toVariantDto(variant),
    ...(contificoSync ? { contificoSync } : {}),
  };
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
      product: { companyId },
    },
    include: {
      product: {
        select: { companyId: true, name: true, categoryName: true, line: true },
      },
    },
  });
  if (!existing) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Variante no encontrada', 'VARIANT_NOT_FOUND');
  }

  if (input.sku && input.sku !== existing.sku) {
    const duplicate = await prisma.productVariant.findFirst({
      where: { companyId, sku: input.sku, id: { not: variantId } },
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

  let nextSpecs: Prisma.InputJsonValue | typeof Prisma.DbNull | undefined = undefined;
  if (input.especificaciones === null) {
    nextSpecs = Prisma.DbNull;
  } else if (input.especificaciones !== undefined || input.stock !== undefined) {
    const currentSpecs =
      existing.especificaciones &&
      typeof existing.especificaciones === 'object' &&
      !Array.isArray(existing.especificaciones)
        ? (existing.especificaciones as Record<string, unknown>)
        : {};
    const merged: Record<string, unknown> = {
      ...currentSpecs,
      ...(input.especificaciones ?? {}),
      ...(input.stock !== undefined ? { stock: input.stock } : {}),
    };
    nextSpecs = merged as Prisma.InputJsonValue;
  }

  const isReactivating = input.isActive === true && existing.deletedAt !== null;

  const shouldAdjustStockDirectly =
    input.stock !== undefined && !input.warehouseStocks && input.stock !== existing.stock;

  const variant = await prisma.productVariant.update({
    where: { id: variantId },
    data: {
      ...(input.sku !== undefined ? { sku: input.sku } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.color !== undefined ? { color: input.color || null } : {}),
      ...(input.colorHex !== undefined ? { colorHex: input.colorHex || null } : {}),
      ...(input.price !== undefined ? { price: input.price, salePrice: input.price ?? 0 } : {}),
      ...(input.taxRate !== undefined ? { taxRate: input.taxRate } : {}),
      ...(input.stock !== undefined && !input.warehouseStocks && !shouldAdjustStockDirectly
        ? { stock: input.stock }
        : {}),
      ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl || null } : {}),
      ...(input.description !== undefined ? { description: input.description || null } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(isReactivating ? { deletedAt: null } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      ...(nextSpecs !== undefined ? { especificaciones: nextSpecs } : {}),
    },
  });

  let lastContificoSync: ContificoSyncMeta | undefined;

  if (input.warehouseStocks && input.warehouseStocks.length > 0) {
    const currentStocks = await prisma.stock.findMany({
      where: {
        companyId,
        OR: [{ variantId: variant.id }, { variantSku: variant.sku }],
      },
      select: { warehouseId: true, quantity: true },
    });
    const currentQtyByWarehouse = new Map<string, number>();
    for (const row of currentStocks) {
      currentQtyByWarehouse.set(
        row.warehouseId,
        (currentQtyByWarehouse.get(row.warehouseId) ?? 0) + Math.trunc(Number(row.quantity))
      );
    }

    for (const entry of input.warehouseStocks) {
      const targetQty = Math.max(0, Math.trunc(Number(entry.quantity) || 0));
      const existingQty = currentQtyByWarehouse.get(entry.warehouseId) ?? 0;
      const delta = targetQty - existingQty;
      if (delta === 0) continue;

      const movRes = await registerInventoryMovement(actor, {
        type: 'ADJUSTMENT',
        variantId: variant.id,
        variantSku: variant.sku,
        productName: variant.name,
        variantName: variant.name,
        quantity: delta,
        warehouseId: entry.warehouseId,
        reference: `PROD-${variant.sku}`,
        notes: 'Ajuste de stock desde edición de producto',
        reason: 'Edición de producto',
      });
      if (movRes.contificoSync) {
        lastContificoSync = movRes.contificoSync;
      }
    }
  } else if (shouldAdjustStockDirectly && input.stock !== undefined) {
    const existingRow = await prisma.stock.findFirst({
      where: {
        companyId,
        OR: [{ variantId: variant.id }, { variantSku: variant.sku }],
      },
      select: { warehouseId: true },
    });
    const fallbackWh = existingRow
      ? null
      : (await prisma.warehouse.findFirst({
          where: { branch: { companyId }, deletedAt: null, isActive: true, isDefault: true },
          select: { id: true },
        })) ??
        (await prisma.warehouse.findFirst({
          where: { branch: { companyId }, deletedAt: null, isActive: true },
          orderBy: { code: 'asc' },
          select: { id: true },
        }));
    const targetWhId = existingRow?.warehouseId ?? fallbackWh?.id ?? null;
    if (targetWhId) {
      const movRes = await registerInventoryMovement(actor, {
        type: 'ADJUSTMENT',
        variantId: variant.id,
        variantSku: variant.sku,
        productName: variant.name,
        variantName: variant.name,
        quantity: input.stock - existing.stock,
        warehouseId: targetWhId,
        reference: `PROD-${variant.sku}`,
        notes: 'Ajuste directo de stock desde edición de producto',
        reason: 'Edición de producto',
      });
      if (movRes.contificoSync) {
        lastContificoSync = movRes.contificoSync;
      }
    } else {
      await prisma.productVariant.update({
        where: { id: variantId },
        data: { stock: input.stock },
      });
    }
  }

  // Reconciliar stock total en variante si se editaron bodegas o stock
  const refreshedVariant =
    input.warehouseStocks || shouldAdjustStockDirectly
      ? await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } })
      : variant;

  const metadataChanged =
    input.sku !== undefined ||
    input.name !== undefined ||
    input.price !== undefined ||
    input.taxRate !== undefined ||
    input.description !== undefined ||
    input.isActive !== undefined;

  if (metadataChanged && isContificoConfigured()) {
    try {
      const ensured = await ensureVariantContificoProduct({
        id: refreshedVariant.id,
        sku: refreshedVariant.sku,
        name: refreshedVariant.name,
        price: refreshedVariant.price === null ? 0 : Number(refreshedVariant.price),
        taxRate: Number(refreshedVariant.taxRate ?? 15),
        description: refreshedVariant.description ?? '',
        categoryName: existing.product.categoryName ?? existing.product.line,
        isActive: refreshedVariant.isActive,
        customFields: refreshedVariant.customFields,
      });
      if (ensured.contificoProductId) {
        const remotePatch: Record<string, unknown> = {};
        if (input.sku !== undefined) remotePatch.codigo = refreshedVariant.sku;
        if (input.name !== undefined) remotePatch.nombre = refreshedVariant.name;
        if (input.price !== undefined && refreshedVariant.price !== null) {
          remotePatch.pvp1 = Number(refreshedVariant.price);
        }
        if (input.taxRate !== undefined) {
          remotePatch.porcentaje_iva = Math.trunc(Number(refreshedVariant.taxRate));
        }
        if (input.description !== undefined) {
          remotePatch.descripcion = refreshedVariant.description ?? '';
        }
        if (input.isActive !== undefined) {
          remotePatch.estado = refreshedVariant.isActive ? 'A' : 'I';
        }
        if (!ensured.created && Object.keys(remotePatch).length > 0) {
          await updateContificoProduct(ensured.contificoProductId, remotePatch);
        }
        await prisma.product.update({
          where: { id: productId },
          data: { syncStatus: 'SINCRONIZADO', lastSyncedAt: new Date() },
        });
        if (!lastContificoSync) {
          lastContificoSync = {
            synced: true,
            status: 'SYNCED',
            externalId: ensured.contificoProductId,
            externalCode: refreshedVariant.sku,
          };
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.warn(
        { err: error, variantId: refreshedVariant.id, sku: refreshedVariant.sku },
        'Error sincronizando metadatos de variante en Contífico'
      );
      if (!lastContificoSync) {
        lastContificoSync = {
          synced: false,
          status: 'ERROR',
          message,
        };
      }
    }
  }

  const stockMap = await loadWarehouseStocksForVariants(companyId, [
    { id: refreshedVariant.id, sku: refreshedVariant.sku },
  ]);

  await writeAudit({
    companyId,
    userId: actor.id,
    action: 'kb-variant.update',
    entity: 'ProductVariant',
    entityId: refreshedVariant.id,
    oldValues: toVariantDto(existing),
    newValues: toVariantDto(refreshedVariant),
  });

  return {
    ...toVariantDto(refreshedVariant),
    warehouseStocks: stockMap.get(refreshedVariant.id) ?? [],
    ...(lastContificoSync ? { contificoSync: lastContificoSync } : {}),
  };
}

export async function deleteVariant(
  actor: AuthUser,
  productId: string,
  variantId: string,
  options: { permanent?: boolean } = {}
): Promise<VariantDto> {
  const companyId = actor.companyId;
  const permanent = Boolean(options.permanent);
  const existing = await prisma.productVariant.findFirst({
    where: {
      id: variantId,
      productId,
      companyId,
      ...(permanent ? {} : { deletedAt: null }),
      product: { companyId },
    },
    include: {
      product: {
        select: { companyId: true, name: true, categoryName: true, line: true },
      },
    },
  });
  if (!existing) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Variante no encontrada', 'VARIANT_NOT_FOUND');
  }

  if (permanent) {
    try {
      await prisma.productVariant.delete({ where: { id: variantId } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw new ApiError(
          StatusCodes.CONFLICT,
          'No se puede eliminar permanentemente la variante porque tiene movimientos, pedidos o stock asociado.',
          'VARIANT_HAS_REFERENCES'
        );
      }
      throw error;
    }

    await writeAudit({
      companyId,
      userId: actor.id,
      action: 'kb-variant.permanent_delete',
      entity: 'ProductVariant',
      entityId: existing.id,
      oldValues: toVariantDto(existing),
    });

    return toVariantDto(existing);
  }

  const variant = await prisma.productVariant.update({
    where: { id: variantId },
    data: { isActive: false, deletedAt: new Date() },
  });

  await writeAudit({
    companyId,
    userId: actor.id,
    action: 'kb-variant.delete',
    entity: 'ProductVariant',
    entityId: variant.id,
    oldValues: toVariantDto(existing),
  });

  if (isContificoConfigured()) {
    try {
      const resolved = await resolveVariantContificoProduct({
        id: existing.id,
        sku: existing.sku,
        customFields: existing.customFields,
      });
      if (resolved.contificoProductId) {
        await updateContificoProduct(resolved.contificoProductId, { estado: 'I' });
      }
    } catch (error) {
      logger.warn(
        { err: error, variantId: existing.id, sku: existing.sku },
        'Error inactivando variante en Contífico'
      );
    }
  }

  return toVariantDto(variant);
}
