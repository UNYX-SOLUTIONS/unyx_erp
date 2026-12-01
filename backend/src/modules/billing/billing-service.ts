import type { PlatformAdmin, PlatformInvoice, Prisma } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/api-error';
import { buildPaginationMeta, getPagination } from '../../utils/pagination';
import type { AuthSessionMeta } from '../auth/auth-types';
import { writePlatformAudit } from '../platform/platform-audit';
import type {
  CreateInvoiceInput,
  InvoiceListQuery,
  UpdateInvoiceInput,
} from './billing-schema';

function mapInvoice(invoice: PlatformInvoice) {
  return {
    id: invoice.id,
    companyId: invoice.companyId,
    planId: invoice.planId,
    number: invoice.number,
    status: invoice.status,
    currency: invoice.currency,
    amount: Number(invoice.amount),
    taxAmount: Number(invoice.taxAmount),
    total: Number(invoice.total),
    periodStart: invoice.periodStart,
    periodEnd: invoice.periodEnd,
    dueAt: invoice.dueAt,
    paidAt: invoice.paidAt,
    notes: invoice.notes,
    createdAt: invoice.createdAt,
  };
}

export async function listCompanyInvoices(companyId: string, query: InvoiceListQuery) {
  const pagination = getPagination(query);
  const [total, invoices] = await prisma.$transaction([
    prisma.platformInvoice.count({ where: { companyId } }),
    prisma.platformInvoice.findMany({
      where: { companyId },
      orderBy: { createdAt: 'desc' },
      skip: pagination.skip,
      take: pagination.take,
    }),
  ]);
  return {
    items: invoices.map(mapInvoice),
    meta: buildPaginationMeta(total, pagination),
  };
}

export async function listTenantInvoices(companyId: string, query: InvoiceListQuery) {
  return listCompanyInvoices(companyId, query);
}

export async function createCompanyInvoice(
  platformAdmin: PlatformAdmin,
  companyId: string,
  input: CreateInvoiceInput,
  meta: AuthSessionMeta
) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: {
      id: true,
      slug: true,
      currency: true,
      plan: { select: { id: true, priceMonthly: true, currency: true } },
    },
  });
  if (!company) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Empresa no encontrada', 'COMPANY_NOT_FOUND');
  }
  if (input.amount === undefined && !company.plan) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      'La empresa no tiene plan asignado; indica un monto manual',
      'INVOICE_PLAN_REQUIRED'
    );
  }

  const roundMoney = (value: number) => Math.round(value * 100) / 100;
  const amount = roundMoney(input.amount ?? Number(company.plan?.priceMonthly ?? 0));
  const taxAmount = roundMoney(input.taxAmount ?? 0);
  const total = roundMoney(amount + taxAmount);
  const currency = company.plan?.currency ?? company.currency;

  const invoice = await prisma.$transaction(async (tx) => {
    const sequence = await tx.company.update({
      where: { id: companyId },
      data: { invoiceSequence: { increment: 1 } },
      select: { invoiceSequence: true },
    });
    const number = `INV-${company.slug.toUpperCase()}-${String(sequence.invoiceSequence).padStart(6, '0')}-${company.id.slice(-8).toUpperCase()}`;

    return tx.platformInvoice.create({
      data: {
        companyId,
        planId: company.plan?.id ?? null,
        number,
        currency,
        amount,
        taxAmount,
        total,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        dueAt: input.dueAt ?? null,
        notes: input.notes ?? null,
        createdByUserId: platformAdmin.userId,
      },
    });
  });

  await writePlatformAudit({
    platformAdmin,
    action: 'platform.invoice.create',
    entity: 'PlatformInvoice',
    entityId: invoice.id,
    targetCompanyId: companyId,
    metadata: {
      number: invoice.number,
      total: Number(invoice.total),
      currency: invoice.currency,
      periodStart: invoice.periodStart.toISOString(),
      periodEnd: invoice.periodEnd.toISOString(),
    },
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return mapInvoice(invoice);
}

export async function updateInvoice(
  platformAdmin: PlatformAdmin,
  invoiceId: string,
  input: UpdateInvoiceInput,
  meta: AuthSessionMeta
) {
  const existing = await prisma.platformInvoice.findUnique({ where: { id: invoiceId } });
  if (!existing) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Factura no encontrada', 'INVOICE_NOT_FOUND');
  }

  const data: Prisma.PlatformInvoiceUpdateInput = {};
  if (input.status !== undefined) {
    data.status = input.status;
    data.paidAt =
      input.status === 'PAID' ? (input.paidAt ?? new Date()) : null;
  } else if (input.paidAt !== undefined) {
    data.paidAt = input.paidAt;
  }
  if (input.dueAt !== undefined) data.dueAt = input.dueAt;
  if (input.notes !== undefined) data.notes = input.notes;

  const invoice = await prisma.platformInvoice.update({
    where: { id: invoiceId },
    data,
  });

  await writePlatformAudit({
    platformAdmin,
    action: 'platform.invoice.update',
    entity: 'PlatformInvoice',
    entityId: invoice.id,
    targetCompanyId: invoice.companyId,
    metadata: {
      beforeStatus: existing.status,
      status: invoice.status,
      total: Number(invoice.total),
      paidAt: invoice.paidAt?.toISOString() ?? null,
    },
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return mapInvoice(invoice);
}
