-- Fase 1C.1: facturas de suscripción SaaS (cobro manual; pasarela pendiente).

-- AlterTable
ALTER TABLE "companies" ADD COLUMN "invoiceSequence" INTEGER NOT NULL DEFAULT 0;

-- Corrección de rollout: si la migración 1C ya se aplicó y backfilleó Starter,
-- devolver las empresas preexistentes a Enterprise para no cortar operaciones.
UPDATE "companies"
SET "planId" = (SELECT "id" FROM "plans" WHERE "code" = 'ENTERPRISE')
WHERE "planId" = (SELECT "id" FROM "plans" WHERE "code" = 'STARTER')
  AND "createdAt" < TIMESTAMP '2026-12-01 22:30:00';

-- CreateEnum
CREATE TYPE "PlatformInvoiceStatus" AS ENUM ('OPEN', 'PAID', 'VOID', 'OVERDUE');

-- CreateTable
CREATE TABLE "platform_invoices" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "planId" TEXT,
    "number" TEXT NOT NULL,
    "status" "PlatformInvoiceStatus" NOT NULL DEFAULT 'OPEN',
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "amount" DECIMAL(10,2) NOT NULL,
    "taxAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(10,2) NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "dueAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platform_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "platform_invoices_number_key" ON "platform_invoices"("number");

-- CreateIndex
CREATE INDEX "platform_invoices_companyId_status_idx" ON "platform_invoices"("companyId", "status");

-- CreateIndex
CREATE INDEX "platform_invoices_createdAt_idx" ON "platform_invoices"("createdAt");

-- AddForeignKey
ALTER TABLE "platform_invoices" ADD CONSTRAINT "platform_invoices_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_invoices" ADD CONSTRAINT "platform_invoices_planId_fkey" FOREIGN KEY ("planId") REFERENCES "plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;
