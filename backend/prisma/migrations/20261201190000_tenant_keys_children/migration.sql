-- Fase 1B.1: companyId en tablas hijas de negocio.
-- Migración aditiva con backfill desde el padre. No incluye MetaCatalogFeed:
-- ese feed es un artefacto global del tenant Altosa hasta la Fase 2.

-- ProductVariant
ALTER TABLE "product_variants" ADD COLUMN "companyId" TEXT;
UPDATE "product_variants" c SET "companyId" = p."companyId" FROM "products" p WHERE c."productId" = p."id";
ALTER TABLE "product_variants" ALTER COLUMN "companyId" SET NOT NULL;
CREATE INDEX "product_variants_companyId_idx" ON "product_variants"("companyId");
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Stock
ALTER TABLE "stocks" ADD COLUMN "companyId" TEXT;
UPDATE "stocks" c SET "companyId" = p."companyId" FROM "products" p WHERE c."productId" = p."id";
ALTER TABLE "stocks" ALTER COLUMN "companyId" SET NOT NULL;
CREATE INDEX "stocks_companyId_idx" ON "stocks"("companyId");
ALTER TABLE "stocks" ADD CONSTRAINT "stocks_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- StockMovement
ALTER TABLE "stock_movements" ADD COLUMN "companyId" TEXT;
UPDATE "stock_movements" c SET "companyId" = p."companyId" FROM "products" p WHERE c."productId" = p."id";
ALTER TABLE "stock_movements" ALTER COLUMN "companyId" SET NOT NULL;
CREATE INDEX "stock_movements_companyId_idx" ON "stock_movements"("companyId");
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- PurchaseOrderItem
ALTER TABLE "purchase_order_items" ADD COLUMN "companyId" TEXT;
UPDATE "purchase_order_items" c SET "companyId" = p."companyId" FROM "purchase_orders" p WHERE c."purchaseOrderId" = p."id";
ALTER TABLE "purchase_order_items" ALTER COLUMN "companyId" SET NOT NULL;
CREATE INDEX "purchase_order_items_companyId_idx" ON "purchase_order_items"("companyId");
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- GoodsReceipt
ALTER TABLE "goods_receipts" ADD COLUMN "companyId" TEXT;
UPDATE "goods_receipts" c SET "companyId" = p."companyId" FROM "purchase_orders" p WHERE c."purchaseOrderId" = p."id";
ALTER TABLE "goods_receipts" ALTER COLUMN "companyId" SET NOT NULL;
CREATE INDEX "goods_receipts_companyId_idx" ON "goods_receipts"("companyId");
ALTER TABLE "goods_receipts" ADD CONSTRAINT "goods_receipts_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SaleItem
ALTER TABLE "sale_items" ADD COLUMN "companyId" TEXT;
UPDATE "sale_items" c SET "companyId" = p."companyId" FROM "sales" p WHERE c."saleId" = p."id";
ALTER TABLE "sale_items" ALTER COLUMN "companyId" SET NOT NULL;
CREATE INDEX "sale_items_companyId_idx" ON "sale_items"("companyId");
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Payment
ALTER TABLE "payments" ADD COLUMN "companyId" TEXT;
UPDATE "payments" c SET "companyId" = p."companyId" FROM "sales" p WHERE c."saleId" = p."id";
ALTER TABLE "payments" ALTER COLUMN "companyId" SET NOT NULL;
CREATE INDEX "payments_companyId_idx" ON "payments"("companyId");
ALTER TABLE "payments" ADD CONSTRAINT "payments_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Invoice
ALTER TABLE "invoices" ADD COLUMN "companyId" TEXT;
UPDATE "invoices" c SET "companyId" = p."companyId" FROM "sales" p WHERE c."saleId" = p."id";
ALTER TABLE "invoices" ALTER COLUMN "companyId" SET NOT NULL;
CREATE INDEX "invoices_companyId_idx" ON "invoices"("companyId");
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- JournalLine
ALTER TABLE "journal_lines" ADD COLUMN "companyId" TEXT;
UPDATE "journal_lines" c SET "companyId" = p."companyId" FROM "journal_entries" p WHERE c."journalEntryId" = p."id";
ALTER TABLE "journal_lines" ALTER COLUMN "companyId" SET NOT NULL;
CREATE INDEX "journal_lines_companyId_idx" ON "journal_lines"("companyId");
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Position
ALTER TABLE "positions" ADD COLUMN "companyId" TEXT;
UPDATE "positions" c SET "companyId" = p."companyId" FROM "departments" p WHERE c."departmentId" = p."id";
ALTER TABLE "positions" ALTER COLUMN "companyId" SET NOT NULL;
CREATE INDEX "positions_companyId_idx" ON "positions"("companyId");
ALTER TABLE "positions" ADD CONSTRAINT "positions_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Attendance
ALTER TABLE "attendances" ADD COLUMN "companyId" TEXT;
UPDATE "attendances" c SET "companyId" = p."companyId" FROM "employees" p WHERE c."employeeId" = p."id";
ALTER TABLE "attendances" ALTER COLUMN "companyId" SET NOT NULL;
CREATE INDEX "attendances_companyId_idx" ON "attendances"("companyId");
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Payroll
ALTER TABLE "payrolls" ADD COLUMN "companyId" TEXT;
UPDATE "payrolls" c SET "companyId" = p."companyId" FROM "employees" p WHERE c."employeeId" = p."id";
ALTER TABLE "payrolls" ALTER COLUMN "companyId" SET NOT NULL;
CREATE INDEX "payrolls_companyId_idx" ON "payrolls"("companyId");
ALTER TABLE "payrolls" ADD CONSTRAINT "payrolls_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- KbProductVariant
ALTER TABLE "kb_product_variants" ADD COLUMN "companyId" TEXT;
UPDATE "kb_product_variants" c SET "companyId" = p."companyId" FROM "kb_products" p WHERE c."productId" = p."id";
ALTER TABLE "kb_product_variants" ALTER COLUMN "companyId" SET NOT NULL;
DROP INDEX IF EXISTS "kb_product_variants_sku_key";
CREATE UNIQUE INDEX "kb_product_variants_companyId_sku_key" ON "kb_product_variants"("companyId", "sku");
CREATE INDEX "kb_product_variants_companyId_idx" ON "kb_product_variants"("companyId");
ALTER TABLE "kb_product_variants" ADD CONSTRAINT "kb_product_variants_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
