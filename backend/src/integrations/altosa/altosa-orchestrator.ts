import type { Product, ProductVariant } from '@prisma/client';
import { prisma } from '../../config/database';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { ApiError } from '../../utils/api-error';
import { buildPaginationMeta, getPagination } from '../../utils/pagination';
import {
  hasDedicatedAltosaIntegration,
  resolveTenantCatalogMode,
  type CatalogExecutionMode,
} from '../tenant-integration-resolver';
import * as altosaService from './altosa-service';
import type {
  AltosaKommoLead,
  AltosaKommoLeadNotification,
  AltosaKommoLeadStatusInput,
  AltosaOrderValidationItem,
  AltosaOrderValidationItemInput,
  AltosaOrderValidationResult,
} from './altosa-order-types';
import type {
  AltosaCreateProductBody,
  AltosaProductsQuery,
  AltosaUpdateProductBody,
  AltosaUpdateVariantBody,
  AltosaVariantBody,
} from './altosa-schema';

export type IntegrationMode = CatalogExecutionMode;

const DEFAULT_LOCAL_TAX_RATE = 15;

/**
 * Resuelve por tenant (companyId) si el backend opera contra la BD nativa del ERP
 * (`local`) o contra `altosa-api` (`altosa`), usando `TenantIntegration`.
 */
export async function resolveIntegrationModeForTenant(
  companyId: string
): Promise<IntegrationMode> {
  return resolveTenantCatalogMode(companyId);
}

export async function isLocalModeForTenant(companyId: string): Promise<boolean> {
  return (await resolveTenantCatalogMode(companyId)) === 'local';
}

async function shouldUseAltosaKommo(companyId: string): Promise<boolean> {
  if (env.ALTOSA_INTEGRATION_MODE === 'local') {
    return false;
  }
  const hasAltosa = await hasDedicatedAltosaIntegration(companyId);
  if (!hasAltosa) {
    return false;
  }
  if (env.ALTOSA_INTEGRATION_MODE === 'altosa' || env.NODE_ENV === 'production') {
    return true;
  }
  return Boolean(env.ALTOSA_API_KEY);
}

function roundTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

function stableNumericId(cuid: string): number {
  let hash = 0;
  for (let i = 0; i < cuid.length; i += 1) {
    hash = (hash * 31 + cuid.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) || 1;
}

function toAltosaEstado(isActive: boolean, validation?: string) {
  if (!isActive) {
    return { id: 2, estado: 'Inactivo', permiteRag: false };
  }
  if (validation === 'REQUIERE_CORRECCION') {
    return { id: 1, estado: 'Requiere corrección', permiteRag: true };
  }
  if (validation === 'SIN_PRECIO') {
    return { id: 1, estado: 'Sin precio', permiteRag: true };
  }
  if (validation === 'APROBADO') {
    return { id: 1, estado: 'Aprobado', permiteRag: true };
  }
  return { id: 1, estado: 'Pendiente', permiteRag: true };
}

function mapLocalProductToAltosaDto(
  product: Product & { variants: ProductVariant[] }
) {
  const productNumericId = stableNumericId(product.id);
  const estado = toAltosaEstado(product.isActive, product.validation);

  return {
    id: productNumericId,
    localId: product.id,
    sku: product.sku,
    nombre: product.name,
    descripcion: product.commercialDescription ?? product.description ?? null,
    usoRecomendado: null,
    keywords: product.keywords ?? [],
    categoria: {
      id: stableNumericId(product.categoryName ?? 'general'),
      nombre: product.categoryName ?? product.line ?? 'General',
    },
    subcategoria: {
      id: stableNumericId(product.subcategory ?? 'general'),
      nombre: product.subcategory ?? 'General',
    },
    estado,
    isActive: product.isActive,
    updatedAt: product.updatedAt.toISOString(),
    variantes: product.variants.map((variant) => {
      const unitPrice = variant.price === null ? null : Number(variant.price);
      const ivaUsd =
        unitPrice === null ? null : roundTwo(unitPrice * (DEFAULT_LOCAL_TAX_RATE / 100));
      const precioConIva =
        unitPrice === null || ivaUsd === null ? null : roundTwo(unitPrice + ivaUsd);
      const specs = (variant.especificaciones as Record<string, unknown> | null) ?? {};

      return {
        id: stableNumericId(variant.id),
        localId: variant.id,
        sku: variant.sku,
        nombre: variant.name,
        color: variant.color,
        descripcion: variant.description,
        precioUsd: unitPrice,
        porcentajeIva: DEFAULT_LOCAL_TAX_RATE,
        ivaUsd,
        precioConIva,
        imagenUrl: variant.imageUrl ?? product.thumbnailUrl,
        urlProducto: product.sourceUrl,
        material: null,
        tapizado: null,
        estructura: null,
        usoRecomendado: null,
        especificacionesAdicionales: null,
        especificaciones: {
          ...specs,
          stock: variant.stock,
        },
        apilable: null,
        proteccionUv: null,
        resistenciaIntemperie: null,
        soporteLumbar: null,
        brazos: null,
        cabecera: null,
        mecanismo: null,
        medidas: {
          anchoTotalCm: null,
          profundidadAsientoCm: null,
          alturaTotalCm: null,
          alturaAsientoCm: null,
          anchoAsientoCm: null,
          pesoKg: null,
        },
        garantia: null,
        catalogo: null,
        estado: toAltosaEstado(variant.isActive && product.isActive, product.validation),
        isActive: variant.isActive,
        updatedAt: variant.updatedAt.toISOString(),
      };
    }),
  };
}

export async function validateOrderItems(
  items: AltosaOrderValidationItemInput[],
  companyId: string
): Promise<{ data: AltosaOrderValidationResult }> {
  if (!(await isLocalModeForTenant(companyId))) {
    return altosaService.validateOrderItems(items);
  }

  const uniqueSkus = Array.from(new Set(items.map((item) => item.sku)));
  const variants = await prisma.productVariant.findMany({
    where: {
      deletedAt: null,
      sku: { in: uniqueSkus },
      companyId,
    },
    include: {
      product: true,
    },
  });

  const bySku = new Map<string, typeof variants>();
  for (const variant of variants) {
    const list = bySku.get(variant.sku) ?? [];
    list.push(variant);
    bySku.set(variant.sku, list);
  }

  const validated: AltosaOrderValidationItem[] = items.map((item) => {
    const matches = bySku.get(item.sku) ?? [];

    if (matches.length > 1) {
      return {
        sku: item.sku,
        requestedQuantity: item.quantity,
        status: 'AMBIGUOUS_SKU',
        found: true,
        active: false,
        productId: null,
        variantId: null,
        productName: null,
        variantName: null,
        productLine: null,
        imageUrl: null,
        unitPrice: null,
        taxRate: DEFAULT_LOCAL_TAX_RATE,
        priceWithIva: null,
        stock: null,
      };
    }

    const variant = matches[0];
    if (!variant || variant.product.deletedAt !== null) {
      return {
        sku: item.sku,
        requestedQuantity: item.quantity,
        status: 'NOT_FOUND',
        found: false,
        active: false,
        productId: null,
        variantId: null,
        productName: null,
        variantName: null,
        productLine: null,
        imageUrl: null,
        unitPrice: null,
        taxRate: DEFAULT_LOCAL_TAX_RATE,
        priceWithIva: null,
        stock: null,
      };
    }

    const active = variant.isActive && variant.product.isActive;
    const unitPrice = variant.price === null ? null : Number(variant.price);
    const taxRate = Number(variant.taxRate ?? DEFAULT_LOCAL_TAX_RATE);

    if (!active) {
      return {
        sku: item.sku,
        requestedQuantity: item.quantity,
        status: 'INACTIVE',
        found: true,
        active: false,
        productId: stableNumericId(variant.product.id),
        variantId: stableNumericId(variant.id),
        localProductId: variant.product.id,
        localVariantId: variant.id,
        localProductSku: variant.product.sku,
        productName: variant.product.name,
        variantName: variant.name,
        productLine: variant.product.line,
        imageUrl: variant.imageUrl ?? variant.product.thumbnailUrl,
        unitPrice,
        taxRate,
        priceWithIva:
          unitPrice === null ? null : roundTwo(unitPrice * (1 + taxRate / 100)),
        stock: variant.stock,
      };
    }

    if (unitPrice === null) {
      return {
        sku: item.sku,
        requestedQuantity: item.quantity,
        status: 'NO_PRICE',
        found: true,
        active: true,
        productId: stableNumericId(variant.product.id),
        variantId: stableNumericId(variant.id),
        localProductId: variant.product.id,
        localVariantId: variant.id,
        localProductSku: variant.product.sku,
        productName: variant.product.name,
        variantName: variant.name,
        productLine: variant.product.line,
        imageUrl: variant.imageUrl ?? variant.product.thumbnailUrl,
        unitPrice: null,
        taxRate,
        priceWithIva: null,
        stock: variant.stock,
      };
    }

    return {
      sku: item.sku,
      requestedQuantity: item.quantity,
      status: 'OK',
      found: true,
      active: true,
      productId: stableNumericId(variant.product.id),
      variantId: stableNumericId(variant.id),
      localProductId: variant.product.id,
      localVariantId: variant.id,
      localProductSku: variant.product.sku,
      productName: variant.product.name,
      variantName: variant.name,
      productLine: variant.product.line,
      imageUrl: variant.imageUrl ?? variant.product.thumbnailUrl,
      unitPrice,
      taxRate,
      priceWithIva: roundTwo(unitPrice * (1 + taxRate / 100)),
      stock: variant.stock,
    };
  });

  return { data: { items: validated } };
}

/**
 * Kommo se consulta vía `altosa-api` únicamente para tenants con integración
 * dedicada Altosa habilitada. Los tenants nativos no leen leads de Altosa.
 */
export async function getKommoLead(
  id: string,
  companyId: string
): Promise<{ data: AltosaKommoLead }> {
  if (await shouldUseAltosaKommo(companyId)) {
    return altosaService.getKommoLead(id);
  }

  return {
    data: {
      id: Number(id),
      name: null,
      statusId: null,
      pipelineId: null,
      responsibleUserId: null,
      updatedAt: null,
    },
  };
}

export async function notifyKommoLeadStatus(
  id: string,
  input: AltosaKommoLeadStatusInput,
  companyId: string
): Promise<{ data: AltosaKommoLeadNotification }> {
  if (await shouldUseAltosaKommo(companyId)) {
    return altosaService.notifyKommoLeadStatus(id, input);
  }

  logger.info(
    { companyId, leadId: id, orderNumber: input.orderNumber, status: input.status },
    'Tenant sin integración Kommo/Altosa activa: se omite notificación de estado a Kommo'
  );

  return {
    data: {
      leadId: Number(id) || 0,
      noted: false,
      noteId: null,
    },
  };
}

export async function listProducts(query: AltosaProductsQuery, companyId: string) {
  if (!(await isLocalModeForTenant(companyId))) {
    return altosaService.listProducts(query);
  }

  const pagination = getPagination({
    page: query.page,
    limit: query.pageSize,
  });

  const where = {
    deletedAt: null,
    companyId,
    ...(query.active === 'true'
      ? { isActive: true }
      : query.active === 'false'
        ? { isActive: false }
        : {}),
    ...(query.search
      ? {
          OR: [
            { sku: { contains: query.search, mode: 'insensitive' as const } },
            { name: { contains: query.search, mode: 'insensitive' as const } },
            {
              variants: {
                some: {
                  deletedAt: null,
                  sku: { contains: query.search, mode: 'insensitive' as const },
                },
              },
            },
          ],
        }
      : {}),
  };

  const [total, items] = await prisma.$transaction([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { name: 'asc' },
      include: {
        variants: {
          where: {
            deletedAt: null,
            ...(query.includeInactiveVariants ? {} : { isActive: true }),
          },
          orderBy: { sortOrder: 'asc' },
        },
      },
    }),
  ]);

  return {
    data: items.map(mapLocalProductToAltosaDto),
    meta: buildPaginationMeta(total, pagination),
  };
}

export async function getProductById(id: number, companyId: string) {
  if (!(await isLocalModeForTenant(companyId))) {
    return altosaService.getProductById(id);
  }

  const products = await prisma.product.findMany({
    where: {
      deletedAt: null,
      companyId,
    },
    include: {
      variants: {
        where: { deletedAt: null },
        orderBy: { sortOrder: 'asc' },
      },
    },
  });

  const found = products.find((product) => stableNumericId(product.id) === id);
  if (!found) {
    throw new ApiError(404, `No se encontró el producto ${id} en la base local`, 'PRODUCT_NOT_FOUND');
  }

  return { data: mapLocalProductToAltosaDto(found) };
}

export async function getProductByVariantSku(sku: string, companyId: string) {
  if (!(await isLocalModeForTenant(companyId))) {
    return altosaService.getProductByVariantSku(sku);
  }

  const variant = await prisma.productVariant.findFirst({
    where: {
      sku,
      deletedAt: null,
      companyId,
      product: { deletedAt: null },
    },
    include: {
      product: {
        include: {
          variants: {
            where: { deletedAt: null },
            orderBy: { sortOrder: 'asc' },
          },
        },
      },
    },
  });

  if (!variant) {
    throw new ApiError(404, `No se encontró el SKU ${sku} en la base local`, 'PRODUCT_NOT_FOUND');
  }

  return { data: mapLocalProductToAltosaDto(variant.product) };
}

export async function listCategories(
  scope: 'visible' | 'admin' = 'visible',
  companyId: string
) {
  if (!(await isLocalModeForTenant(companyId))) {
    return altosaService.listCategories(scope);
  }

  const categories = await prisma.category.findMany({
    where: {
      deletedAt: null,
      companyId,
      ...(scope === 'visible' ? { isActive: true } : {}),
    },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      description: true,
      isActive: true,
    },
  });

  return {
    data: categories.map((cat) => ({
      id: stableNumericId(cat.id),
      nombre: cat.name,
      descripcion: cat.description,
      isActive: cat.isActive,
    })),
  };
}

export async function listLocations(activeOnly = true, companyId: string) {
  if (!(await isLocalModeForTenant(companyId))) {
    return altosaService.listLocations({ active: activeOnly });
  }

  const warehouses = await prisma.warehouse.findMany({
    where: {
      deletedAt: null,
      branch: { companyId },
      ...(activeOnly ? { isActive: true } : {}),
    },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      code: true,
      name: true,
      city: true,
      address: true,
      isActive: true,
    },
  });

  return {
    data: warehouses.map((wh) => ({
      id: stableNumericId(wh.id),
      codigo: wh.code,
      nombre: wh.name,
      ciudad: wh.city,
      direccion: wh.address,
      isActive: wh.isActive,
    })),
  };
}

function mapVariantToAltosaDto(
  variant: ProductVariant,
  product: Product
) {
  const unitPrice = variant.price === null ? null : Number(variant.price);
  const ivaUsd =
    unitPrice === null ? null : roundTwo(unitPrice * (DEFAULT_LOCAL_TAX_RATE / 100));
  const precioConIva =
    unitPrice === null || ivaUsd === null ? null : roundTwo(unitPrice + ivaUsd);
  const specs = (variant.especificaciones as Record<string, unknown> | null) ?? {};

  return {
    id: stableNumericId(variant.id),
    localId: variant.id,
    sku: variant.sku,
    nombre: variant.name,
    color: variant.color,
    descripcion: variant.description,
    precioUsd: unitPrice,
    porcentajeIva: DEFAULT_LOCAL_TAX_RATE,
    ivaUsd,
    precioConIva,
    imagenUrl: variant.imageUrl ?? product.thumbnailUrl,
    urlProducto: product.sourceUrl,
    material: null,
    tapizado: null,
    estructura: null,
    usoRecomendado: null,
    especificacionesAdicionales: null,
    especificaciones: {
      ...specs,
      stock: variant.stock,
    },
    apilable: null,
    proteccionUv: null,
    resistenciaIntemperie: null,
    soporteLumbar: null,
    brazos: null,
    cabecera: null,
    mecanismo: null,
    medidas: {
      anchoTotalCm: null,
      profundidadAsientoCm: null,
      alturaTotalCm: null,
      alturaAsientoCm: null,
      anchoAsientoCm: null,
      pesoKg: null,
    },
    garantia: null,
    catalogo: null,
    estado: toAltosaEstado(variant.isActive && product.isActive, product.validation),
    isActive: variant.isActive,
    updatedAt: variant.updatedAt.toISOString(),
  };
}

async function findLocalProductByNumericId(companyId: string, numericId: number) {
  const products = await prisma.product.findMany({
    where: { companyId, deletedAt: null },
    include: {
      variants: {
        where: { deletedAt: null },
        orderBy: { sortOrder: 'asc' },
      },
    },
  });
  const found = products.find((p) => stableNumericId(p.id) === numericId);
  if (!found) {
    throw new ApiError(404, `Producto ${numericId} no encontrado en la base local`, 'PRODUCT_NOT_FOUND');
  }
  return found;
}

async function findLocalVariantByNumericId(companyId: string, numericId: number) {
  const variants = await prisma.productVariant.findMany({
    where: { companyId, deletedAt: null, product: { deletedAt: null } },
    include: { product: true },
  });
  const found = variants.find((v) => stableNumericId(v.id) === numericId);
  if (!found) {
    throw new ApiError(404, `Variante ${numericId} no encontrada en la base local`, 'VARIANT_NOT_FOUND');
  }
  return found;
}

export async function createLocalProduct(actor: AuthUser, input: AltosaCreateProductBody) {
  const companyId = actor.companyId;
  const baseSku =
    input.sku?.trim() ||
    `LOC-${Date.now().toString(36).toUpperCase()}`;
  const isActive = input.estadoId !== 2 && input.estadoId !== 3;

  const created = await prisma.$transaction(async (tx) => {
    const variantsInput = input.variantes ?? [];
    const product = await tx.product.create({
      data: {
        companyId,
        sku: baseSku,
        name: input.nombre.trim(),
        line: input.line ?? input.category ?? null,
        categoryName: input.category ?? null,
        subcategory: input.subcategory ?? null,
        description: input.descripcion ?? null,
        commercialDescription: input.descripcion ?? null,
        keywords: input.keywords ?? [],
        isActive,
        syncStatus: 'SIN_SINCRONIZAR',
        validation: 'APROBADO',
        variants:
          variantsInput.length > 0
            ? {
                create: variantsInput.map((v, idx) => ({
                  companyId,
                  sku: v.sku?.trim() || `${baseSku}-V${idx + 1}`,
                  name: v.nombre?.trim() || v.color?.trim() || `Variante ${idx + 1}`,
                  color: v.color ?? null,
                  price: v.precioUsd ?? null,
                  imageUrl: v.imagenUrl ?? null,
                  description: v.descripcion ?? null,
                  isActive: v.isActive ?? isActive,
                  sortOrder: idx,
                })),
              }
            : {
                create: [
                  {
                    companyId,
                    sku: `${baseSku}-V1`,
                    name: input.nombre.trim(),
                    isActive,
                    sortOrder: 0,
                  },
                ],
              },
      },
      include: {
        variants: { where: { deletedAt: null }, orderBy: { sortOrder: 'asc' } },
      },
    });
    return product;
  });

  return mapLocalProductToAltosaDto(created);
}

export async function updateLocalProduct(
  actor: AuthUser,
  numericId: number,
  input: AltosaUpdateProductBody
) {
  const current = await findLocalProductByNumericId(actor.companyId, numericId);
  const nextActive =
    input.isActive !== undefined
      ? input.isActive
      : input.estadoId !== undefined
        ? input.estadoId === 1
        : undefined;

  const updated = await prisma.product.update({
    where: { id: current.id },
    data: {
      ...(input.sku !== undefined ? { sku: input.sku.trim() } : {}),
      ...(input.nombre !== undefined ? { name: input.nombre.trim() } : {}),
      ...(input.line !== undefined ? { line: input.line } : {}),
      ...(input.category !== undefined ? { categoryName: input.category } : {}),
      ...(input.subcategory !== undefined ? { subcategory: input.subcategory } : {}),
      ...(input.descripcion !== undefined
        ? { description: input.descripcion, commercialDescription: input.descripcion }
        : {}),
      ...(input.keywords !== undefined ? { keywords: input.keywords } : {}),
      ...(nextActive !== undefined ? { isActive: nextActive } : {}),
    },
    include: {
      variants: { where: { deletedAt: null }, orderBy: { sortOrder: 'asc' } },
    },
  });

  return mapLocalProductToAltosaDto(updated);
}

export async function deleteLocalProduct(
  actor: AuthUser,
  numericId: number,
  permanent = false
) {
  const current = await findLocalProductByNumericId(actor.companyId, numericId);

  if (permanent) {
    await prisma.product.delete({ where: { id: current.id } });
  } else {
    const now = new Date();
    await prisma.$transaction([
      prisma.productVariant.updateMany({
        where: { productId: current.id, deletedAt: null },
        data: { deletedAt: now, isActive: false },
      }),
      prisma.product.update({
        where: { id: current.id },
        data: { deletedAt: now, isActive: false },
      }),
    ]);
  }

  return { id: numericId, deleted: true };
}

export async function createLocalVariant(
  actor: AuthUser,
  productNumericId: number,
  input: AltosaVariantBody
) {
  const product = await findLocalProductByNumericId(actor.companyId, productNumericId);
  const nextIndex = product.variants.length + 1;
  const variant = await prisma.productVariant.create({
    data: {
      companyId: actor.companyId,
      productId: product.id,
      sku: input.sku?.trim() || `${product.sku}-V${nextIndex}`,
      name: input.nombre?.trim() || input.color?.trim() || `Variante ${nextIndex}`,
      color: input.color ?? null,
      price: input.precioUsd ?? null,
      imageUrl: input.imagenUrl ?? null,
      description: input.descripcion ?? null,
      isActive: input.isActive ?? true,
      sortOrder: nextIndex,
    },
  });
  return mapVariantToAltosaDto(variant, product);
}

export async function updateLocalVariant(
  actor: AuthUser,
  variantNumericId: number,
  input: AltosaUpdateVariantBody
) {
  const current = await findLocalVariantByNumericId(actor.companyId, variantNumericId);
  const updated = await prisma.productVariant.update({
    where: { id: current.id },
    data: {
      ...(input.sku !== undefined ? { sku: input.sku.trim() } : {}),
      ...(input.nombre !== undefined ? { name: input.nombre.trim() } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
      ...(input.precioUsd !== undefined ? { price: input.precioUsd } : {}),
      ...(input.imagenUrl !== undefined ? { imageUrl: input.imagenUrl } : {}),
      ...(input.descripcion !== undefined ? { description: input.descripcion } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });
  return mapVariantToAltosaDto(updated, current.product);
}

export async function deleteLocalVariant(
  actor: AuthUser,
  variantNumericId: number,
  permanent = false
) {
  const current = await findLocalVariantByNumericId(actor.companyId, variantNumericId);
  if (permanent) {
    await prisma.productVariant.delete({ where: { id: current.id } });
  } else {
    await prisma.productVariant.update({
      where: { id: current.id },
      data: { deletedAt: new Date(), isActive: false },
    });
  }
  return { id: variantNumericId, deleted: true };
}

