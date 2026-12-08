import type { KbProduct, KbProductVariant } from '@prisma/client';
import { prisma } from '../../config/database';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { ApiError } from '../../utils/api-error';
import { buildPaginationMeta, getPagination } from '../../utils/pagination';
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

export type IntegrationMode = 'local' | 'altosa';

const DEFAULT_LOCAL_TAX_RATE = 15;

/**
 * Resuelve si el backend opera contra la BD local del ERP o contra altosa-api.
 * En `auto`: `production` -> `altosa`; `development`/`test` -> `local`.
 */
export function resolveIntegrationMode(): IntegrationMode {
  if (env.ALTOSA_INTEGRATION_MODE === 'local') {
    return 'local';
  }
  if (env.ALTOSA_INTEGRATION_MODE === 'altosa') {
    return 'altosa';
  }
  return env.NODE_ENV === 'production' ? 'altosa' : 'local';
}

export function isLocalMode(): boolean {
  return resolveIntegrationMode() === 'local';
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
  product: KbProduct & { variants: KbProductVariant[] }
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
      id: stableNumericId(product.category ?? 'general'),
      nombre: product.category ?? product.line ?? 'General',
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
  companyId?: string
): Promise<{ data: AltosaOrderValidationResult }> {
  if (!isLocalMode()) {
    return altosaService.validateOrderItems(items);
  }

  const uniqueSkus = Array.from(new Set(items.map((item) => item.sku)));
  const variants = await prisma.kbProductVariant.findMany({
    where: {
      deletedAt: null,
      sku: { in: uniqueSkus },
      ...(companyId ? { companyId } : {}),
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

    if (!active) {
      return {
        sku: item.sku,
        requestedQuantity: item.quantity,
        status: 'INACTIVE',
        found: true,
        active: false,
        productId: stableNumericId(variant.product.id),
        variantId: stableNumericId(variant.id),
        productName: variant.product.name,
        variantName: variant.name,
        productLine: variant.product.line,
        imageUrl: variant.imageUrl ?? variant.product.thumbnailUrl,
        unitPrice,
        taxRate: DEFAULT_LOCAL_TAX_RATE,
        priceWithIva:
          unitPrice === null ? null : roundTwo(unitPrice * (1 + DEFAULT_LOCAL_TAX_RATE / 100)),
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
        productName: variant.product.name,
        variantName: variant.name,
        productLine: variant.product.line,
        imageUrl: variant.imageUrl ?? variant.product.thumbnailUrl,
        unitPrice: null,
        taxRate: DEFAULT_LOCAL_TAX_RATE,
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
      productName: variant.product.name,
      variantName: variant.name,
      productLine: variant.product.line,
      imageUrl: variant.imageUrl ?? variant.product.thumbnailUrl,
      unitPrice,
      taxRate: DEFAULT_LOCAL_TAX_RATE,
      priceWithIva: roundTwo(unitPrice * (1 + DEFAULT_LOCAL_TAX_RATE / 100)),
      stock: variant.stock,
    };
  });

  return { data: { items: validated } };
}

/**
 * Kommo se mantiene conectado a altosa-api siempre que ALTOSA_API_KEY esté configurada.
 * Solo cae a stub local si no hay API key en el entorno de pruebas.
 */
export async function getKommoLead(id: string): Promise<{ data: AltosaKommoLead }> {
  if (!isLocalMode() || Boolean(env.ALTOSA_API_KEY)) {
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
  input: AltosaKommoLeadStatusInput
): Promise<{ data: AltosaKommoLeadNotification }> {
  if (!isLocalMode() || Boolean(env.ALTOSA_API_KEY)) {
    return altosaService.notifyKommoLeadStatus(id, input);
  }

  logger.info(
    { leadId: id, orderNumber: input.orderNumber, status: input.status },
    'Modo local sin ALTOSA_API_KEY: se omite notificación de estado a Kommo'
  );

  return {
    data: {
      leadId: Number(id) || 0,
      noted: false,
      noteId: null,
    },
  };
}

export async function listProducts(query: AltosaProductsQuery, companyId?: string) {
  if (!isLocalMode()) {
    return altosaService.listProducts(query);
  }

  const pagination = getPagination({
    page: query.page,
    limit: query.pageSize,
  });

  const where = {
    deletedAt: null,
    ...(companyId ? { companyId } : {}),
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
    prisma.kbProduct.count({ where }),
    prisma.kbProduct.findMany({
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

export async function getProductById(id: number, companyId?: string) {
  if (!isLocalMode()) {
    return altosaService.getProductById(id);
  }

  const products = await prisma.kbProduct.findMany({
    where: {
      deletedAt: null,
      ...(companyId ? { companyId } : {}),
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

export async function getProductByVariantSku(sku: string, companyId?: string) {
  if (!isLocalMode()) {
    return altosaService.getProductByVariantSku(sku);
  }

  const variant = await prisma.kbProductVariant.findFirst({
    where: {
      sku,
      deletedAt: null,
      ...(companyId ? { companyId } : {}),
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

export async function listCategories(scope: 'visible' | 'admin' = 'visible', companyId?: string) {
  if (!isLocalMode()) {
    return altosaService.listCategories(scope);
  }

  const categories = await prisma.category.findMany({
    where: {
      deletedAt: null,
      ...(companyId ? { companyId } : {}),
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

export async function listLocations(activeOnly = true, companyId?: string) {
  if (!isLocalMode()) {
    return altosaService.listLocations({ active: activeOnly });
  }

  const warehouses = await prisma.warehouse.findMany({
    where: {
      deletedAt: null,
      ...(companyId ? { companyId } : {}),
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
  variant: KbProductVariant,
  product: KbProduct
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
  const products = await prisma.kbProduct.findMany({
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
  const variants = await prisma.kbProductVariant.findMany({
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
    const product = await tx.kbProduct.create({
      data: {
        companyId,
        sku: baseSku,
        name: input.nombre.trim(),
        line: input.line ?? input.category ?? null,
        category: input.category ?? null,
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

  const updated = await prisma.kbProduct.update({
    where: { id: current.id },
    data: {
      ...(input.sku !== undefined ? { sku: input.sku.trim() } : {}),
      ...(input.nombre !== undefined ? { name: input.nombre.trim() } : {}),
      ...(input.line !== undefined ? { line: input.line } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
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
    await prisma.kbProduct.delete({ where: { id: current.id } });
  } else {
    const now = new Date();
    await prisma.$transaction([
      prisma.kbProductVariant.updateMany({
        where: { productId: current.id, deletedAt: null },
        data: { deletedAt: now, isActive: false },
      }),
      prisma.kbProduct.update({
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
  const variant = await prisma.kbProductVariant.create({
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
  const updated = await prisma.kbProductVariant.update({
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
    await prisma.kbProductVariant.delete({ where: { id: current.id } });
  } else {
    await prisma.kbProductVariant.update({
      where: { id: current.id },
      data: { deletedAt: new Date(), isActive: false },
    });
  }
  return { id: variantNumericId, deleted: true };
}

