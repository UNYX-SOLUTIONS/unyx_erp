-- AlterTable
ALTER TABLE "orders" ADD COLUMN "archivedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "orders_companyId_archivedAt_idx" ON "orders"("companyId", "archivedAt");
