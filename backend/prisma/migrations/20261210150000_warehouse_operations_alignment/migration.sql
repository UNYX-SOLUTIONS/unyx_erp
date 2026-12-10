-- CreateEnum
CREATE TYPE "StockReservationStatus" AS ENUM ('ACTIVE', 'RELEASED', 'CONSUMED');
CREATE TYPE "PickingOrderStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
CREATE TYPE "WarehouseTransferStatus" AS ENUM ('DRAFT', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED');

-- AlterTable: branches & customers
ALTER TABLE "branches" ADD COLUMN "customFields" JSONB;
ALTER TABLE "customers" ADD COLUMN "customFields" JSONB;

-- AlterTable: employees
ALTER TABLE "employees"
  ADD COLUMN "userId" TEXT,
  ADD COLUMN "identification" TEXT;

CREATE UNIQUE INDEX "employees_userId_key" ON "employees"("userId");
ALTER TABLE "employees"
  ADD CONSTRAINT "employees_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable: warehouse_locations
CREATE TABLE "warehouse_locations" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "zone" TEXT,
  "aisle" TEXT,
  "rack" TEXT,
  "level" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "warehouse_locations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "warehouse_locations_warehouseId_code_key" ON "warehouse_locations"("warehouseId", "code");
CREATE INDEX "warehouse_locations_companyId_idx" ON "warehouse_locations"("companyId");
CREATE INDEX "warehouse_locations_warehouseId_idx" ON "warehouse_locations"("warehouseId");

ALTER TABLE "warehouse_locations"
  ADD CONSTRAINT "warehouse_locations_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "warehouse_locations"
  ADD CONSTRAINT "warehouse_locations_warehouseId_fkey"
  FOREIGN KEY ("warehouseId") REFERENCES "warehouses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable: products (unifica campos de kb_products)
ALTER TABLE "products"
  ADD COLUMN "line" TEXT,
  ADD COLUMN "categoryName" TEXT,
  ADD COLUMN "subcategory" TEXT,
  ADD COLUMN "commercialDescription" TEXT,
  ADD COLUMN "keywords" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "thumbnailUrl" TEXT,
  ADD COLUMN "sourceUrl" TEXT,
  ADD COLUMN "validation" "KbValidationStatus" NOT NULL DEFAULT 'PENDIENTE',
  ADD COLUMN "syncStatus" "KbSyncStatus" NOT NULL DEFAULT 'SIN_SINCRONIZAR',
  ADD COLUMN "sourceRowKey" TEXT,
  ADD COLUMN "lastSyncedAt" TIMESTAMP(3),
  ADD COLUMN "customFields" JSONB;

CREATE INDEX "products_validation_idx" ON "products"("validation");
CREATE INDEX "products_syncStatus_idx" ON "products"("syncStatus");
CREATE INDEX "products_line_idx" ON "products"("line");
CREATE INDEX "products_isActive_deletedAt_idx" ON "products"("isActive", "deletedAt");

-- AlterTable: product_variants (unifica campos de kb_product_variants)
ALTER TABLE "product_variants"
  ADD COLUMN "color" TEXT,
  ADD COLUMN "colorHex" TEXT,
  ADD COLUMN "price" DECIMAL(14, 4),
  ADD COLUMN "taxRate" DECIMAL(5, 2) NOT NULL DEFAULT 15,
  ADD COLUMN "stock" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "imageUrl" TEXT,
  ADD COLUMN "description" TEXT,
  ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "sourceRowKey" TEXT,
  ADD COLUMN "especificaciones" JSONB,
  ADD COLUMN "customFields" JSONB,
  ADD COLUMN "deletedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "product_variants_companyId_sku_key" ON "product_variants"("companyId", "sku");
CREATE INDEX "product_variants_isActive_deletedAt_idx" ON "product_variants"("isActive", "deletedAt");

-- Migrar datos existentes desde kb_products y kb_product_variants (si existen)
INSERT INTO "products" (
  "id", "companyId", "sku", "name", "line", "categoryName", "subcategory",
  "description", "commercialDescription", "keywords", "thumbnailUrl", "sourceUrl",
  "validation", "syncStatus", "isActive", "sourceRowKey", "lastSyncedAt",
  "createdAt", "updatedAt", "deletedAt", "categoryId"
)
SELECT
  "id", "companyId", "sku", "name", "line", "category", "subcategory",
  "description", "commercialDescription", "keywords", "thumbnailUrl", "sourceUrl",
  "validation", "syncStatus", "isActive", "sourceRowKey", "lastSyncedAt",
  "createdAt", "updatedAt", "deletedAt", "categoryId"
FROM "kb_products"
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "product_variants" (
  "id", "companyId", "productId", "sku", "name", "color", "colorHex",
  "price", "salePrice", "stock", "imageUrl", "description", "isActive",
  "sortOrder", "sourceRowKey", "especificaciones", "createdAt", "updatedAt", "deletedAt"
)
SELECT
  "id", "companyId", "productId", "sku", "name", "color", "colorHex",
  "price", COALESCE("price", 0), "stock", "imageUrl", "description", "isActive",
  "sortOrder", "sourceRowKey", "especificaciones", "createdAt", "updatedAt", "deletedAt"
FROM "kb_product_variants"
ON CONFLICT ("id") DO NOTHING;

-- Eliminar tablas kb_product_variants y kb_products
DROP TABLE IF EXISTS "kb_product_variants";
DROP TABLE IF EXISTS "kb_products";

-- AlterTable: stocks
ALTER TABLE "stocks"
  ADD COLUMN "locationId" TEXT,
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX "stocks_locationId_idx" ON "stocks"("locationId");
CREATE INDEX "stocks_variantId_idx" ON "stocks"("variantId");

ALTER TABLE "stocks"
  ADD CONSTRAINT "stocks_locationId_fkey"
  FOREIGN KEY ("locationId") REFERENCES "warehouse_locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable: stock_movements
ALTER TABLE "stock_movements"
  ADD COLUMN "locationId" TEXT,
  ADD COLUMN "referenceType" TEXT;

CREATE INDEX "stock_movements_locationId_idx" ON "stock_movements"("locationId");
CREATE INDEX "stock_movements_variantId_idx" ON "stock_movements"("variantId");

ALTER TABLE "stock_movements"
  ADD CONSTRAINT "stock_movements_locationId_fkey"
  FOREIGN KEY ("locationId") REFERENCES "warehouse_locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "stock_movements"
  ADD CONSTRAINT "stock_movements_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable: orders & order_items
ALTER TABLE "orders"
  ADD COLUMN "branchId" TEXT,
  ADD COLUMN "advisorId" TEXT,
  ADD COLUMN "customFields" JSONB;

CREATE INDEX "orders_branchId_idx" ON "orders"("branchId");
CREATE INDEX "orders_advisorId_idx" ON "orders"("advisorId");

ALTER TABLE "orders"
  ADD CONSTRAINT "orders_branchId_fkey"
  FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "orders"
  ADD CONSTRAINT "orders_advisorId_fkey"
  FOREIGN KEY ("advisorId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "order_items"
  ADD COLUMN "variantId" TEXT,
  ADD COLUMN "reservedQty" DECIMAL(14, 4) NOT NULL DEFAULT 0,
  ADD COLUMN "authorizedQty" DECIMAL(14, 4) NOT NULL DEFAULT 0;

CREATE INDEX "order_items_variantId_idx" ON "order_items"("variantId");

ALTER TABLE "order_items"
  ADD CONSTRAINT "order_items_variantId_fkey"
  FOREIGN KEY ("variantId") REFERENCES "product_variants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable: invoices
ALTER TABLE "invoices"
  ALTER COLUMN "saleId" DROP NOT NULL,
  ADD COLUMN "orderId" TEXT,
  ADD COLUMN "grandTotal" DECIMAL(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN "externalRef" TEXT;

CREATE INDEX "invoices_orderId_idx" ON "invoices"("orderId");

ALTER TABLE "invoices"
  ADD CONSTRAINT "invoices_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable: stock_reservations
CREATE TABLE "stock_reservations" (
  "id" TEXT NOT NULL,
  "orderItemId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "locationId" TEXT,
  "qtyReserved" DECIMAL(14, 4) NOT NULL,
  "status" "StockReservationStatus" NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "stock_reservations_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "stock_reservations_orderItemId_idx" ON "stock_reservations"("orderItemId");
CREATE INDEX "stock_reservations_warehouseId_idx" ON "stock_reservations"("warehouseId");
CREATE INDEX "stock_reservations_locationId_idx" ON "stock_reservations"("locationId");
CREATE INDEX "stock_reservations_status_idx" ON "stock_reservations"("status");

ALTER TABLE "stock_reservations"
  ADD CONSTRAINT "stock_reservations_orderItemId_fkey"
  FOREIGN KEY ("orderItemId") REFERENCES "order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "stock_reservations"
  ADD CONSTRAINT "stock_reservations_warehouseId_fkey"
  FOREIGN KEY ("warehouseId") REFERENCES "warehouses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "stock_reservations"
  ADD CONSTRAINT "stock_reservations_locationId_fkey"
  FOREIGN KEY ("locationId") REFERENCES "warehouse_locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable: picking_orders
CREATE TABLE "picking_orders" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "assignedToId" TEXT,
  "status" "PickingOrderStatus" NOT NULL DEFAULT 'PENDING',
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "picking_orders_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "picking_orders_companyId_idx" ON "picking_orders"("companyId");
CREATE INDEX "picking_orders_orderId_idx" ON "picking_orders"("orderId");
CREATE INDEX "picking_orders_warehouseId_idx" ON "picking_orders"("warehouseId");
CREATE INDEX "picking_orders_assignedToId_idx" ON "picking_orders"("assignedToId");
CREATE INDEX "picking_orders_status_idx" ON "picking_orders"("status");

ALTER TABLE "picking_orders"
  ADD CONSTRAINT "picking_orders_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "picking_orders"
  ADD CONSTRAINT "picking_orders_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "picking_orders"
  ADD CONSTRAINT "picking_orders_warehouseId_fkey"
  FOREIGN KEY ("warehouseId") REFERENCES "warehouses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "picking_orders"
  ADD CONSTRAINT "picking_orders_assignedToId_fkey"
  FOREIGN KEY ("assignedToId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable: picking_items
CREATE TABLE "picking_items" (
  "id" TEXT NOT NULL,
  "pickingOrderId" TEXT NOT NULL,
  "orderItemId" TEXT NOT NULL,
  "locationId" TEXT,
  "qtyToPick" DECIMAL(14, 4) NOT NULL,
  "qtyPicked" DECIMAL(14, 4) NOT NULL DEFAULT 0,
  "qtyMissing" DECIMAL(14, 4) NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "picking_items_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "picking_items_pickingOrderId_idx" ON "picking_items"("pickingOrderId");
CREATE INDEX "picking_items_orderItemId_idx" ON "picking_items"("orderItemId");
CREATE INDEX "picking_items_locationId_idx" ON "picking_items"("locationId");

ALTER TABLE "picking_items"
  ADD CONSTRAINT "picking_items_pickingOrderId_fkey"
  FOREIGN KEY ("pickingOrderId") REFERENCES "picking_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "picking_items"
  ADD CONSTRAINT "picking_items_orderItemId_fkey"
  FOREIGN KEY ("orderItemId") REFERENCES "order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "picking_items"
  ADD CONSTRAINT "picking_items_locationId_fkey"
  FOREIGN KEY ("locationId") REFERENCES "warehouse_locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable: warehouse_transfers
CREATE TABLE "warehouse_transfers" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "sourceWarehouseId" TEXT NOT NULL,
  "destWarehouseId" TEXT NOT NULL,
  "orderId" TEXT,
  "status" "WarehouseTransferStatus" NOT NULL DEFAULT 'DRAFT',
  "outboundGuide" TEXT,
  "inboundGuide" TEXT,
  "notes" TEXT,
  "customFields" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "warehouse_transfers_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "warehouse_transfers_companyId_idx" ON "warehouse_transfers"("companyId");
CREATE INDEX "warehouse_transfers_sourceWarehouseId_idx" ON "warehouse_transfers"("sourceWarehouseId");
CREATE INDEX "warehouse_transfers_destWarehouseId_idx" ON "warehouse_transfers"("destWarehouseId");
CREATE INDEX "warehouse_transfers_orderId_idx" ON "warehouse_transfers"("orderId");
CREATE INDEX "warehouse_transfers_status_idx" ON "warehouse_transfers"("status");

ALTER TABLE "warehouse_transfers"
  ADD CONSTRAINT "warehouse_transfers_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "warehouse_transfers"
  ADD CONSTRAINT "warehouse_transfers_sourceWarehouseId_fkey"
  FOREIGN KEY ("sourceWarehouseId") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "warehouse_transfers"
  ADD CONSTRAINT "warehouse_transfers_destWarehouseId_fkey"
  FOREIGN KEY ("destWarehouseId") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "warehouse_transfers"
  ADD CONSTRAINT "warehouse_transfers_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable: transfer_items
CREATE TABLE "transfer_items" (
  "id" TEXT NOT NULL,
  "transferId" TEXT NOT NULL,
  "variantId" TEXT NOT NULL,
  "qtySent" DECIMAL(14, 4) NOT NULL,
  "qtyReceived" DECIMAL(14, 4) NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "transfer_items_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "transfer_items_transferId_idx" ON "transfer_items"("transferId");
CREATE INDEX "transfer_items_variantId_idx" ON "transfer_items"("variantId");

ALTER TABLE "transfer_items"
  ADD CONSTRAINT "transfer_items_transferId_fkey"
  FOREIGN KEY ("transferId") REFERENCES "warehouse_transfers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "transfer_items"
  ADD CONSTRAINT "transfer_items_variantId_fkey"
  FOREIGN KEY ("variantId") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
