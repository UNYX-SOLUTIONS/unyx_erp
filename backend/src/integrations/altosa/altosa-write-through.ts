import { StatusCodes } from 'http-status-codes';
import type { KbSyncStatus } from '@prisma/client';
import { prisma } from '../../config/database';
import { logger } from '../../config/logger';
import { ApiError } from '../../utils/api-error';
import { writeAudit } from '../../utils/audit';
import * as productsService from '../../modules/products/products-service';
import { markStaleInBackground } from '../../modules/meta-feed/meta-feed-service';
import { syncLocalProductToAltosa } from './altosa-local-sync';
import type { CreateVariantInput } from '../../modules/products/products-types';
import * as altosaService from './altosa-service';
import type {
  AltosaCreateProductBody,
  AltosaUpdateProductBody,
  AltosaUpdateVariantBody,
} from './altosa-schema';

interface AltosaVariantRaw {
  id: number;
  sku: string | null;
  nombre?: string | null;
  color?: string | null;
  metaRetailerId?: string | null;
  metaMappingLocked?: boolean | null;
  contificoId?: string | null;
  contificoSku?: string | null;
}

interface AltosaProductRaw {
  id: number;
  isActive?: boolean;
  variantes?: AltosaVariantRaw[];
}

export interface AltosaMetaMappingAuditContext {
  userId?: string;
  companyId?: string;
  ipAddress?: string;
  userAgent?: string;
}

type MetaMappingAction = 'assign' | 'clear' | 'unlock';

function normalizeMetaRetailerId(value: string | null | undefined): string | null {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

function resolveMetaMappingAction(input: AltosaUpdateVariantBody): MetaMappingAction | null {
  if (input.metaRetailerId !== undefined) {
    if (normalizeMetaRetailerId(input.metaRetailerId) === null) {
      return input.metaMappingLocked === false ? 'unlock' : 'clear';
    }
    return 'assign';
  }
  return input.metaMappingLocked === false ? 'unlock' : null;
}

async function recordMetaMappingAudit(params: {
  context?: AltosaMetaMappingAuditContext;
  variantId: number;
  sku: string | null;
  action: MetaMappingAction;
  oldValue: { metaRetailerId: string | null; metaMappingLocked: boolean | null };
  newValue: { metaRetailerId: string | null; metaMappingLocked: boolean | null };
}): Promise<void> {
  const { context, variantId, sku, action, oldValue, newValue } = params;
  const timestamp = new Date().toISOString();

  logger.info(
    {
      audit: 'altosa.meta-mapping',
      userId: context?.userId ?? null,
      variantId,
      sku,
      oldValue,
      newValue,
      action,
      timestamp,
    },
    'Mapeo de catálogo Meta actualizado'
  );

  if (!context?.companyId) {
    return;
  }

  try {
    await writeAudit({
      companyId: context.companyId,
      userId: context.userId,
      action: `altosa.meta-mapping.${action}`,
      entity: 'AltosaProductVariant',
      entityId: String(variantId),
      oldValues: oldValue,
      newValues: newValue,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  } catch (error) {
    logger.error(
      { err: error, variantId },
      'No se pudo registrar la auditoría del mapeo Meta'
    );
  }
}

function asProduct(data: unknown): AltosaProductRaw {
  return data as AltosaProductRaw;
}

async function getAltosaProduct(id: number): Promise<AltosaProductRaw> {
  const { data } = await altosaService.getProductById(id);
  return asProduct(data);
}

function primarySku(product: AltosaProductRaw): string | null {
  return product.variantes?.find((variant) => Boolean(variant.sku))?.sku ?? null;
}

async function findLocalProductBySku(companyId: string, sku: string) {
  const byProductSku = await prisma.kbProduct.findUnique({
    where: { companyId_sku: { companyId, sku } },
    include: { variants: { where: { deletedAt: null }, orderBy: { sortOrder: 'asc' } } },
  });
  if (byProductSku) {
    return byProductSku;
  }

  const variant = await prisma.kbProductVariant.findFirst({
    where: {
      sku,
      deletedAt: null,
      product: { companyId, deletedAt: null },
    },
    include: {
      product: {
        include: {
          variants: { where: { deletedAt: null }, orderBy: { sortOrder: 'asc' } },
        },
      },
    },
  });

  return variant?.product ?? null;
}

function mapVariantCreate(
  variants: AltosaCreateProductBody['variantes']
): CreateVariantInput[] | undefined {
  if (!variants?.length) {
    return undefined;
  }
  return variants.map((variant, index) => ({
    ...(variant.sku ? { sku: variant.sku } : {}),
    name: variant.nombre || variant.color || variant.sku || `Variante ${index + 1}`,
    color: variant.color,
    price: variant.precioUsd ?? null,
    stock: 0,
    imageUrl: variant.imagenUrl || undefined,
    description: variant.descripcion,
    isActive: true,
    sortOrder: index,
  }));
}

export async function createProduct(
  actor: AuthUser,
  input: AltosaCreateProductBody
): Promise<unknown> {
  const sku =
    input.sku?.trim() ||
    input.variantes?.find((variant) => variant.sku)?.sku ||
    `ERP-${Date.now()}`;
  const variants = mapVariantCreate(input.variantes);

  await productsService.createProduct(
    actor,
    {
      sku,
      name: input.nombre,
      line: input.line || input.category || input.subcategory || undefined,
      category: input.category || input.line || input.subcategory || undefined,
      subcategory: input.subcategory,
      description: input.usoRecomendado,
      commercialDescription: input.descripcion,
      keywords: input.keywords ?? [],
      isActive: true,
      ...(variants ? { variants } : {}),
    },
    // El alta desde el ERP valida/duplica y publica la primera variante en
    // Meta/Contifico dentro de Altosa. El sync masivo de Contifico no usa
    // estos flags.
    {
      updateTaxonomy: true,
      matchByName: false,
      syncExternals: true,
      writeThroughMeta: true,
      writeThroughContifico: true,
    }
  );

  const lookupSku = variants?.[0]?.sku || sku;
  const lookup = await altosaService.getProductByVariantSku(lookupSku);
  const lookupData = lookup.data as
    | { producto?: { id?: number }; id?: number }
    | undefined;
  const productId = lookupData?.producto?.id ?? lookupData?.id;

  if (!productId) {
    throw new Error(`Altosa no devolvió el producto creado para el SKU ${lookupSku}.`);
  }

  const altosaPostCreateUpdate: {
    keywords?: string[];
    kommoTemplateId?: string;
  } = {
    ...(input.keywords !== undefined ? { keywords: input.keywords } : {}),
    ...(input.kommoTemplateId ? { kommoTemplateId: input.kommoTemplateId } : {}),
  };
  if (Object.keys(altosaPostCreateUpdate).length > 0) {
    await altosaService.updateProduct(productId, altosaPostCreateUpdate);
  }

  const { data } = await altosaService.getProductById(productId);
  markStaleInBackground();
  return data;
}

export async function updateProduct(
  actor: AuthUser,
  altosaId: number,
  input: AltosaUpdateProductBody
): Promise<unknown> {
  const current = await getAltosaProduct(altosaId);
  const sku = primarySku(current);
  const local = sku ? await findLocalProductBySku(actor.companyId, sku) : null;

  if (
    input.sku !== undefined &&
    sku &&
    input.sku !== sku &&
    current.variantes?.some(
      (variant) => variant.contificoId || variant.metaRetailerId
    )
  ) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      'El SKU de un producto con variantes mapeadas a Contifico/Meta no se puede cambiar desde el ERP. Cámbialo en el catálogo externo o quita el mapeo primero.',
      'EXTERNAL_PRODUCT_SKU_LOCKED'
    );
  }

  if (!local) {
    const { data } = await altosaService.updateProduct(altosaId, input);
    markStaleInBackground();
    return data;
  }

  await productsService.updateProduct(actor, local.id, {
    ...(input.sku !== undefined ? { sku: input.sku } : {}),
    ...(input.nombre !== undefined ? { name: input.nombre } : {}),
    ...(input.line !== undefined ? { line: input.line } : {}),
    ...(input.category !== undefined ? { category: input.category } : {}),
    ...(input.subcategory !== undefined ? { subcategory: input.subcategory } : {}),
    ...(input.usoRecomendado !== undefined
      ? { description: input.usoRecomendado ?? undefined }
      : {}),
    ...(input.descripcion !== undefined
      ? { commercialDescription: input.descripcion ?? undefined }
      : {}),
    ...(input.keywords !== undefined ? { keywords: input.keywords } : {}),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
  });

  await syncLocalProductToAltosa(local.id, { updateTaxonomy: true });

  if (
    input.nombre !== undefined ||
    input.descripcion !== undefined ||
    input.usoRecomendado !== undefined ||
    input.subcategoryId !== undefined ||
    input.keywords !== undefined ||
    input.estadoId !== undefined ||
    input.kommoTemplateId !== undefined ||
    input.isActive !== undefined
  ) {
    try {
      await altosaService.updateProduct(altosaId, {
        ...(input.nombre !== undefined ? { nombre: input.nombre } : {}),
        ...(input.descripcion !== undefined ? { descripcion: input.descripcion } : {}),
        ...(input.usoRecomendado !== undefined
          ? { usoRecomendado: input.usoRecomendado }
          : {}),
        ...(input.keywords !== undefined ? { keywords: input.keywords } : {}),
        ...(input.subcategoryId !== undefined ? { subcategoryId: input.subcategoryId } : {}),
        ...(input.estadoId !== undefined ? { estadoId: input.estadoId } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.kommoTemplateId !== undefined
          ? { kommoTemplateId: input.kommoTemplateId }
          : {}),
      });
    } catch (error) {
      await markProductUnsynced(local.id);
      throw error;
    }
  }

  const { data } = await altosaService.getProductById(altosaId);
  markStaleInBackground();
  return data;
}

export async function deleteProduct(
  actor: AuthUser,
  altosaId: number,
  permanent = false
): Promise<unknown> {
  if (permanent) {
    const { data } = await altosaService.deleteProduct(altosaId, true);
    const result = data as { id: number; skus?: string[]; deleted: boolean };
    const skus = result.skus ?? [];

    if (skus.length > 0) {
      const locals = await prisma.kbProduct.findMany({
        where: {
          companyId: actor.companyId,
          variants: { some: { sku: { in: skus } } },
        },
        select: { id: true },
      });
      if (locals.length > 0) {
        await prisma.kbProduct.deleteMany({
          where: { id: { in: locals.map((local) => local.id) } },
        });
      }
    }

    await writeAudit({
      companyId: actor.companyId,
      userId: actor.id,
      action: 'altosa.product.delete_permanent',
      entity: 'AltosaProduct',
      entityId: String(altosaId),
      oldValues: { skus },
    });
    markStaleInBackground();
    return result;
  }

  const current = await getAltosaProduct(altosaId);
  const sku = primarySku(current);
  const local = sku ? await findLocalProductBySku(actor.companyId, sku) : null;

  if (local) {
    await productsService.updateProduct(actor, local.id, { isActive: false });
  }

  // Altosa anula (estado 3) y desactiva Meta/Contifico. No se borra
  // definitivamente: los ítems externos se conservan desactivados.
  const { data } = await altosaService.deleteProduct(altosaId);
  markStaleInBackground();
  return data;
}

export async function deleteVariant(
  actor: AuthUser,
  variantId: number,
  productId?: number,
  permanent = false
): Promise<unknown> {
  void productId;

  if (permanent) {
    const { data } = await altosaService.deleteVariant(variantId, true);
    const result = data as { id: number; sku?: string | null; deleted: boolean };
    if (result.sku) {
      await prisma.kbProductVariant.deleteMany({
        where: { sku: result.sku, product: { companyId: actor.companyId } },
      });
    }
    await writeAudit({
      companyId: actor.companyId,
      userId: actor.id,
      action: 'altosa.variant.delete_permanent',
      entity: 'AltosaVariant',
      entityId: String(variantId),
      oldValues: { sku: result.sku ?? null },
    });
    markStaleInBackground();
    return result;
  }

  const { data } = await altosaService.deleteVariant(variantId);
  markStaleInBackground();
  return data;
}

async function markProductUnsynced(productId: string | undefined): Promise<void> {
  if (!productId) {
    return;
  }
  try {
    await prisma.kbProduct.update({
      where: { id: productId },
      data: { syncStatus: 'SIN_SINCRONIZAR' as KbSyncStatus },
    });
  } catch (error) {
    logger.warn(
      { err: error, productId },
      'No se pudo marcar el producto como SIN_SINCRONIZAR'
    );
  }
}

export async function updateVariant(
  actor: AuthUser,
  variantId: number,
  input: AltosaUpdateVariantBody,
  productId?: number,
  auditContext?: AltosaMetaMappingAuditContext
): Promise<unknown> {
  const current = productId ? await getAltosaProduct(productId) : null;
  const rawVariant =
    current?.variantes?.find((variant) => variant.id === variantId) ?? null;
  const sku = rawVariant?.sku ?? (current ? primarySku(current) : null);

  if (
    rawVariant &&
    input.sku !== undefined &&
    input.sku !== rawVariant.sku &&
    (rawVariant.contificoId || rawVariant.metaRetailerId)
  ) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      'El SKU de una variante mapeada a Contifico/Meta no se puede cambiar desde el ERP. Actualízalo en el catálogo externo o quita el mapeo primero.',
      'EXTERNAL_VARIANT_SKU_LOCKED'
    );
  }

  const local = sku ? await findLocalProductBySku(actor.companyId, sku) : null;
  const localVariant = local?.variants.find(
    (variant) => variant.sku === (rawVariant?.sku ?? sku)
  );

  const localUpdate = {
    ...(input.sku !== undefined ? { sku: input.sku } : {}),
    ...(input.nombre !== undefined
      ? { name: input.nombre }
      : input.color !== undefined
        ? { name: input.color }
        : {}),
    ...(input.color !== undefined ? { color: input.color } : {}),
    ...(input.descripcion !== undefined ? { description: input.descripcion } : {}),
    ...(input.precioUsd !== undefined ? { price: input.precioUsd } : {}),
    ...(input.imagenUrl !== undefined ? { imageUrl: input.imagenUrl } : {}),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
  };

  if (local && localVariant && Object.keys(localUpdate).length > 0) {
    await productsService.updateVariant(actor, local.id, localVariant.id, localUpdate);
  }

  let data: unknown;
  try {
    ({ data } = await altosaService.updateVariant(variantId, {
      ...input,
      writeThroughMeta: true,
      writeThroughContifico: true,
    }));
  } catch (error) {
    // El update local ya se aplicó; marcamos el producto para que el sync
    // idempotente de Contifico/Altosa lo reintente y no quede deriva silenciosa.
    await markProductUnsynced(local?.id);
    throw error;
  }

  const action = resolveMetaMappingAction(input);
  if (action) {
    const updated = data as AltosaVariantRaw | null;
    await recordMetaMappingAudit({
      context: auditContext,
      variantId,
      sku: updated?.sku ?? sku,
      action,
      oldValue: {
        metaRetailerId: rawVariant?.metaRetailerId ?? null,
        metaMappingLocked: rawVariant?.metaMappingLocked ?? null,
      },
      newValue: {
        metaRetailerId: updated?.metaRetailerId ?? null,
        metaMappingLocked: updated?.metaMappingLocked ?? null,
      },
    });
  }

  markStaleInBackground();
  return data;
}
