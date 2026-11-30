import { Prisma } from '@prisma/client';

export interface LineTotalsInput {
  quantity: Prisma.Decimal | number;
  unitPrice: Prisma.Decimal | number;
  discountPercent: Prisma.Decimal | number;
  taxRate: Prisma.Decimal | number;
}

export interface LineTotals {
  gross: Prisma.Decimal;
  discountAmount: Prisma.Decimal;
  subtotal: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  total: Prisma.Decimal;
}

export interface OrderTotalsSnapshot {
  subtotal: Prisma.Decimal;
  discountTotal: Prisma.Decimal;
  taxTotal: Prisma.Decimal;
  total: Prisma.Decimal;
}

export function roundMoney(value: Prisma.Decimal): Prisma.Decimal {
  return value.toDecimalPlaces(2);
}

export function computeLineTotals(input: LineTotalsInput): LineTotals {
  const quantity = new Prisma.Decimal(input.quantity);
  const unitPrice = new Prisma.Decimal(input.unitPrice);
  const discountPercent = new Prisma.Decimal(input.discountPercent);
  const taxRate = new Prisma.Decimal(input.taxRate);

  const gross = unitPrice.mul(quantity);
  const discountAmount = roundMoney(gross.mul(discountPercent).div(100));
  const subtotal = roundMoney(gross.minus(discountAmount));
  const taxAmount = roundMoney(subtotal.mul(taxRate).div(100));
  const total = roundMoney(subtotal.plus(taxAmount));

  return {
    gross,
    discountAmount,
    subtotal,
    taxAmount,
    total,
  };
}

export function sumOrderTotals(
  items: Array<{
    gross: Prisma.Decimal;
    discountAmount: Prisma.Decimal;
    taxAmount: Prisma.Decimal;
  }>
): OrderTotalsSnapshot {
  const subtotal = roundMoney(
    items.reduce((sum, item) => sum.plus(item.gross), new Prisma.Decimal(0))
  );
  const discountTotal = roundMoney(
    items.reduce((sum, item) => sum.plus(item.discountAmount), new Prisma.Decimal(0))
  );
  const taxTotal = roundMoney(
    items.reduce((sum, item) => sum.plus(item.taxAmount), new Prisma.Decimal(0))
  );

  return {
    subtotal,
    discountTotal,
    taxTotal,
    total: roundMoney(subtotal.minus(discountTotal).plus(taxTotal)),
  };
}
