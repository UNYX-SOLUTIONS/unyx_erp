import { StatusCodes } from 'http-status-codes';
import type { OrderItem } from '@prisma/client';
import {
  getKommoLead,
  validateOrderItems,
} from '../../integrations/altosa/altosa-orchestrator';
import type { AltosaOrderValidationItem } from '../../integrations/altosa/altosa-order-types';
import { ApiError } from '../../utils/api-error';
import {
  computeLineTotals,
  sumOrderTotals,
  type OrderTotalsSnapshot,
} from './orders-calculations';
import type { CreateOrderInput } from './types/orders.types';

const PRICE_EPSILON = 0.0001;

export interface ValidatedLeadSnapshot {
  id: string;
  code: string;
  name: string;
  stage: string | null;
}

export interface ValidatedOrderItemSnapshot {
  variantId: string | null;
  altosaProductId: string | null;
  altosaVariantId: string | null;
  productSku: string;
  variantSku: string;
  productName: string;
  variantName: string | null;
  productLine: string | null;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  taxRate: number;
  notes: string | null;
}

export interface CreationValidationResult {
  lead: ValidatedLeadSnapshot;
  items: ValidatedOrderItemSnapshot[];
  priceAdjusted: boolean;
}

export interface ReservationPriceChange {
  itemId: string;
  sku: string;
  previousUnitPrice: number;
  unitPrice: number;
  previousTaxRate: number;
  taxRate: number;
}

export interface ReservationValidationResult {
  currentBySku: Map<string, AltosaOrderValidationItem>;
  priceChanges: ReservationPriceChange[];
  proposedTotals: OrderTotalsSnapshot;
}

interface ValidationIssue {
  sku: string;
  code: string;
  requestedQuantity?: number;
  availableStock?: number | null;
  productId?: number | null;
  variantId?: number | null;
}

function throwValidationIssues(issues: ValidationIssue[]): never {
  const nonStockIssues = issues.filter(
    (issue) => issue.code !== 'INSUFFICIENT_STOCK' && issue.code !== 'STOCK_UNAVAILABLE'
  );
  const payload = { items: issues };

  if (nonStockIssues.length > 0) {
    throw new ApiError(
      StatusCodes.UNPROCESSABLE_ENTITY,
      'Los productos del pedido no son válidos o no están disponibles.',
      'ORDER_ITEMS_INVALID',
      payload
    );
  }

  throw new ApiError(
    StatusCodes.BAD_REQUEST,
    'No hay stock suficiente para confirmar el pedido.',
    'ORDER_INSUFFICIENT_STOCK',
    payload
  );
}

function differencesInPrice(
  input: { unitPrice: number; taxRate: number },
  current: { unitPrice: number; taxRate: number }
): boolean {
  return (
    Math.abs(input.unitPrice - current.unitPrice) > PRICE_EPSILON ||
    Math.abs(input.taxRate - current.taxRate) > PRICE_EPSILON
  );
}

async function validateLead(
  companyId: string,
  input: CreateOrderInput['lead']
): Promise<ValidatedLeadSnapshot> {
  const normalizedId = input.id.trim();
  const normalizedCode = input.code.trim();
  if (
    normalizedId.toUpperCase().startsWith('MANUAL-') ||
    normalizedCode.toUpperCase() === 'SIN-LEAD'
  ) {
    return {
      id: normalizedId || `MANUAL-${Date.now()}`,
      code: normalizedCode || 'SIN-LEAD',
      name: input.name.trim() || 'Pedido directo',
      stage: input.stage || null,
    };
  }

  const leadId = Number(normalizedId);
  if (!Number.isInteger(leadId) || leadId <= 0) {
    throw new ApiError(
      StatusCodes.UNPROCESSABLE_ENTITY,
      'El identificador del Lead no es válido.',
      'ORDER_LEAD_INVALID'
    );
  }

  try {
    const { data: lead } = await getKommoLead(String(leadId), companyId);
    return {
      id: String(lead.id),
      code: input.code,
      name: lead.name?.trim() || input.name,
      stage: input.stage || null,
    };
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === StatusCodes.NOT_FOUND) {
      throw new ApiError(
        StatusCodes.UNPROCESSABLE_ENTITY,
        'El Lead de Kommo no existe o no está disponible.',
        'ORDER_LEAD_NOT_FOUND'
      );
    }
    throw error;
  }
}

function mapValidationBySku(
  items: AltosaOrderValidationItem[]
): Map<string, AltosaOrderValidationItem> {
  const map = new Map<string, AltosaOrderValidationItem>();
  for (const item of items) {
    if (!map.has(item.sku)) {
      map.set(item.sku, item);
    }
  }
  return map;
}

function validateCurrentItem(
  sku: string,
  current: AltosaOrderValidationItem | undefined,
  requestedQuantity: number,
  issues: ValidationIssue[]
): current is AltosaOrderValidationItem {
  if (!current) {
    issues.push({
      sku,
      code: 'NOT_FOUND',
      requestedQuantity,
      availableStock: null,
    });
    return false;
  }

  if (current.status !== 'OK') {
    issues.push({
      sku,
      code: current.status,
      requestedQuantity,
      availableStock: current.stock,
      productId: current.productId,
      variantId: current.variantId,
    });
    return false;
  }

  if (current.productId === null || current.variantId === null) {
    issues.push({
      sku,
      code: 'NOT_FOUND',
      requestedQuantity,
      availableStock: current.stock,
    });
    return false;
  }

  if (current.stock === null) {
    issues.push({
      sku,
      code: 'STOCK_UNAVAILABLE',
      requestedQuantity,
      availableStock: null,
      productId: current.productId,
      variantId: current.variantId,
    });
    return false;
  }

  if (current.stock < requestedQuantity) {
    issues.push({
      sku,
      code: 'INSUFFICIENT_STOCK',
      requestedQuantity,
      availableStock: current.stock,
      productId: current.productId,
      variantId: current.variantId,
    });
    return false;
  }

  return true;
}

async function validateCreationItems(
  companyId: string,
  inputItems: CreateOrderInput['items']
): Promise<{
  items: ValidatedOrderItemSnapshot[];
  priceAdjusted: boolean;
}> {
  const { data } = await validateOrderItems(
    inputItems.map((item) => ({
      sku: item.variantSku,
      quantity: item.quantity,
    })),
    companyId
  );
  const bySku = mapValidationBySku(data.items);
  const issues: ValidationIssue[] = [];
  const items: ValidatedOrderItemSnapshot[] = [];
  let priceAdjusted = false;

  for (const inputItem of inputItems) {
    const current = bySku.get(inputItem.variantSku);
    if (!validateCurrentItem(inputItem.variantSku, current, inputItem.quantity, issues)) {
      continue;
    }

    const matchesProductId =
      inputItem.altosaProductId === String(current.productId) ||
      (Boolean(current.localProductId) && inputItem.altosaProductId === current.localProductId);
    if (inputItem.altosaProductId && !matchesProductId) {
      issues.push({
        sku: inputItem.variantSku,
        code: 'PRODUCT_MISMATCH',
        requestedQuantity: inputItem.quantity,
        productId: current.productId,
        variantId: current.variantId,
      });
      continue;
    }

    const matchesVariantId =
      inputItem.altosaVariantId === String(current.variantId) ||
      (Boolean(current.localVariantId) && inputItem.altosaVariantId === current.localVariantId);
    if (inputItem.altosaVariantId && !matchesVariantId) {
      issues.push({
        sku: inputItem.variantSku,
        code: 'VARIANT_MISMATCH',
        requestedQuantity: inputItem.quantity,
        productId: current.productId,
        variantId: current.variantId,
      });
      continue;
    }

    if (current.unitPrice === null) {
      issues.push({
        sku: inputItem.variantSku,
        code: 'NO_PRICE',
        requestedQuantity: inputItem.quantity,
        productId: current.productId,
        variantId: current.variantId,
      });
      continue;
    }

    if (
      differencesInPrice(
        { unitPrice: inputItem.unitPrice, taxRate: inputItem.taxRate },
        { unitPrice: current.unitPrice, taxRate: current.taxRate }
      )
    ) {
      priceAdjusted = true;
    }

    const isNativeCatalog = Boolean(current.localVariantId);

    items.push({
      variantId: current.localVariantId ?? null,
      altosaProductId: isNativeCatalog ? null : String(current.productId),
      altosaVariantId: isNativeCatalog ? null : String(current.variantId),
      productSku: isNativeCatalog
        ? (current.localProductSku ?? current.sku)
        : `ALT-${current.productId}`,
      variantSku: current.sku,
      productName: current.productName ?? inputItem.productName,
      variantName: current.variantName ?? inputItem.variantName ?? null,
      productLine: current.productLine ?? inputItem.productLine ?? null,
      imageUrl: current.imageUrl ?? inputItem.imageUrl ?? null,
      quantity: inputItem.quantity,
      unitPrice: current.unitPrice,
      discountPercent: inputItem.discountPercent,
      taxRate: current.taxRate,
      notes: inputItem.notes || null,
    });
  }

  if (issues.length > 0) {
    throwValidationIssues(issues);
  }

  return { items, priceAdjusted };
}

export async function validateOrderItemsForUpdate(
  companyId: string,
  items: CreateOrderInput['items']
): Promise<{
  items: ValidatedOrderItemSnapshot[];
  priceAdjusted: boolean;
}> {
  return validateCreationItems(companyId, items);
}

export async function validateOrderForCreation(
  companyId: string,
  input: CreateOrderInput
): Promise<CreationValidationResult> {
  const [lead, itemValidation] = await Promise.all([
    validateLead(companyId, input.lead),
    validateCreationItems(companyId, input.items),
  ]);

  return {
    lead,
    items: itemValidation.items,
    priceAdjusted: itemValidation.priceAdjusted,
  };
}

export async function validateOrderForReservation(
  companyId: string,
  orderItems: OrderItem[]
): Promise<ReservationValidationResult> {
  const { data } = await validateOrderItems(
    orderItems.map((item) => ({
      sku: item.variantSku,
      quantity: Number(item.quantity),
    })),
    companyId
  );
  const bySku = mapValidationBySku(data.items);
  const issues: ValidationIssue[] = [];
  const priceChanges: ReservationPriceChange[] = [];
  const totalsInput: Array<{
    gross: ReturnType<typeof computeLineTotals>['gross'];
    discountAmount: ReturnType<typeof computeLineTotals>['discountAmount'];
    taxAmount: ReturnType<typeof computeLineTotals>['taxAmount'];
  }> = [];

  for (const orderItem of orderItems) {
    const requestedQuantity = Number(orderItem.quantity);
    const current = bySku.get(orderItem.variantSku);

    if (!validateCurrentItem(orderItem.variantSku, current, requestedQuantity, issues)) {
      continue;
    }

    if (current.unitPrice === null) {
      issues.push({
        sku: orderItem.variantSku,
        code: 'NO_PRICE',
        requestedQuantity,
        productId: current.productId,
        variantId: current.variantId,
      });
      continue;
    }

    const previousUnitPrice = Number(orderItem.unitPrice);
    const previousTaxRate = Number(orderItem.taxRate);
    if (
      Math.abs(previousUnitPrice - current.unitPrice) > PRICE_EPSILON ||
      Math.abs(previousTaxRate - current.taxRate) > PRICE_EPSILON
    ) {
      priceChanges.push({
        itemId: orderItem.id,
        sku: orderItem.variantSku,
        previousUnitPrice,
        unitPrice: current.unitPrice,
        previousTaxRate,
        taxRate: current.taxRate,
      });
    }

    const line = computeLineTotals({
      quantity: orderItem.quantity,
      unitPrice: current.unitPrice,
      discountPercent: orderItem.discountPercent,
      taxRate: current.taxRate,
    });
    totalsInput.push({
      gross: line.gross,
      discountAmount: line.discountAmount,
      taxAmount: line.taxAmount,
    });
  }

  if (issues.length > 0) {
    throwValidationIssues(issues);
  }

  return {
    currentBySku: bySku,
    priceChanges,
    proposedTotals: sumOrderTotals(totalsInput),
  };
}
