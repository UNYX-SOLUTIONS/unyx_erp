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
import type { AltosaProductsQuery } from './altosa-schema';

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
        productId: 0,
        variantId: 0,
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
        productId: 0,
        variantId: 0,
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
      productId: 0,
      variantId: 0,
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

export async function getKommoLead(id: string): Promise<{ data: AltosaKommoLead }> {
  if (!isLocalMode()) {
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
  if (!isLocalMode()) {
    return altosaService.notifyKommoLeadStatus(id, input);
  }

  logger.info(
    { leadId: id, orderNumber: input.orderNumber, status: input.status },
    'Modo local activo: se omite notificación de estado a Kommo/Altosa'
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
          where: { deletedAt: null },
          orderBy: { sortOrder: 'asc' },
        },
      },
    }),
  ]);

  return {
    data: items,
    meta: buildPaginationMeta(total, pagination),
  };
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

  return { data: variant.product };
}
