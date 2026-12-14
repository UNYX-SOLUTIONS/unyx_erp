-- CreateEnum (idempotente)
DO $$ BEGIN CREATE TYPE "WarehouseLocationType" AS ENUM ('RACK', 'FLOOR', 'DISPATCH', 'UNAVAILABLE'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE "WarehouseLocationStatus" AS ENUM ('ACTIVE', 'INACTIVE'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE "MovementSyncStatus" AS ENUM ('CONTIFICO', 'ERP'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE "WarehouseTransferType" AS ENUM ('ORDER', 'INTERNAL'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE "InventoryCountType" AS ENUM ('GENERAL', 'LOCATION', 'SELECTIVE'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE "InventoryCountStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'REVIEW', 'COMPLETED'); EXCEPTION WHEN duplicate_object THEN null; END $$;

-- AlterEnum
ALTER TYPE "MovementType" ADD VALUE IF NOT EXISTS 'RESERVATION';
ALTER TYPE "MovementType" ADD VALUE IF NOT EXISTS 'AUTHORIZATION';
ALTER TYPE "MovementType" ADD VALUE IF NOT EXISTS 'BLOCK';
ALTER TYPE "MovementType" ADD VALUE IF NOT EXISTS 'RELEASE';
ALTER TYPE "MovementType" ADD VALUE IF NOT EXISTS 'LOCATION_UPDATE';

ALTER TYPE "PickingOrderStatus" ADD VALUE IF NOT EXISTS 'IN_TRANSFER';
ALTER TYPE "PickingOrderStatus" ADD VALUE IF NOT EXISTS 'READY';

ALTER TYPE "WarehouseTransferStatus" ADD VALUE IF NOT EXISTS 'PENDING';
ALTER TYPE "WarehouseTransferStatus" ADD VALUE IF NOT EXISTS 'PREPARING';
ALTER TYPE "WarehouseTransferStatus" ADD VALUE IF NOT EXISTS 'PENDING_RECEIPT';
ALTER TYPE "WarehouseTransferStatus" ADD VALUE IF NOT EXISTS 'COMPLETED';
ALTER TYPE "WarehouseTransferStatus" ADD VALUE IF NOT EXISTS 'WITH_DIFFERENCES';

-- AlterTable: warehouses
ALTER TABLE "warehouses" ADD COLUMN IF NOT EXISTS "createdById" TEXT;
CREATE INDEX IF NOT EXISTS "warehouses_createdById_idx" ON "warehouses"("createdById");

-- AlterTable: warehouse_locations
ALTER TABLE "warehouse_locations" ADD COLUMN IF NOT EXISTS "createdById" TEXT;
ALTER TABLE "warehouse_locations" ADD COLUMN IF NOT EXISTS "deactivatedById" TEXT;
ALTER TABLE "warehouse_locations" ADD COLUMN IF NOT EXISTS "type" "WarehouseLocationType" NOT NULL DEFAULT 'RACK';
ALTER TABLE "warehouse_locations" ADD COLUMN IF NOT EXISTS "status" "WarehouseLocationStatus" NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "warehouse_locations" ADD COLUMN IF NOT EXISTS "observations" TEXT;
ALTER TABLE "warehouse_locations" ADD COLUMN IF NOT EXISTS "deactivatedAt" TIMESTAMP(3);
ALTER TABLE "warehouse_locations" ADD COLUMN IF NOT EXISTS "deactivationReason" TEXT;
ALTER TABLE "warehouse_locations" ADD COLUMN IF NOT EXISTS "activity" JSONB;
CREATE INDEX IF NOT EXISTS "warehouse_locations_createdById_idx" ON "warehouse_locations"("createdById");
CREATE INDEX IF NOT EXISTS "warehouse_locations_status_idx" ON "warehouse_locations"("status");
CREATE INDEX IF NOT EXISTS "warehouse_locations_type_idx" ON "warehouse_locations"("type");

-- AlterTable: stocks
ALTER TABLE "stocks" DROP CONSTRAINT IF EXISTS "stocks_productId_fkey";
DROP INDEX IF EXISTS "stocks_productId_variantId_warehouseId_key";
ALTER TABLE "stocks" ALTER COLUMN "productId" DROP NOT NULL;
ALTER TABLE "stocks" ADD COLUMN IF NOT EXISTS "variantSku" TEXT;
ALTER TABLE "stocks" ADD COLUMN IF NOT EXISTS "productName" TEXT;
ALTER TABLE "stocks" ADD COLUMN IF NOT EXISTS "updatedById" TEXT;
ALTER TABLE "stocks" ADD COLUMN IF NOT EXISTS "unavailable" DECIMAL(14,4) NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS "stocks_companyId_variantSku_warehouseId_idx" ON "stocks"("companyId", "variantSku", "warehouseId");
CREATE INDEX IF NOT EXISTS "stocks_productId_idx" ON "stocks"("productId");

-- AlterTable: stock_movements
ALTER TABLE "stock_movements" DROP CONSTRAINT IF EXISTS "stock_movements_productId_fkey";
ALTER TABLE "stock_movements" DROP CONSTRAINT IF EXISTS "stock_movements_warehouseId_fkey";
ALTER TABLE "stock_movements" ALTER COLUMN "productId" DROP NOT NULL;
ALTER TABLE "stock_movements" ALTER COLUMN "warehouseId" DROP NOT NULL;
ALTER TABLE "stock_movements" ALTER COLUMN "previousStock" SET DEFAULT 0;
ALTER TABLE "stock_movements" ALTER COLUMN "newStock" SET DEFAULT 0;
ALTER TABLE "stock_movements" ADD COLUMN IF NOT EXISTS "code" TEXT;
ALTER TABLE "stock_movements" ADD COLUMN IF NOT EXISTS "productSku" TEXT;
ALTER TABLE "stock_movements" ADD COLUMN IF NOT EXISTS "variantSku" TEXT;
ALTER TABLE "stock_movements" ADD COLUMN IF NOT EXISTS "productName" TEXT;
ALTER TABLE "stock_movements" ADD COLUMN IF NOT EXISTS "variantName" TEXT;
ALTER TABLE "stock_movements" ADD COLUMN IF NOT EXISTS "imageUrl" TEXT;
ALTER TABLE "stock_movements" ADD COLUMN IF NOT EXISTS "category" TEXT;
ALTER TABLE "stock_movements" ADD COLUMN IF NOT EXISTS "syncStatus" "MovementSyncStatus" NOT NULL DEFAULT 'ERP';
ALTER TABLE "stock_movements" ADD COLUMN IF NOT EXISTS "origin" TEXT NOT NULL DEFAULT 'Módulo de Bodega';
ALTER TABLE "stock_movements" ADD COLUMN IF NOT EXISTS "sourceReference" TEXT;
ALTER TABLE "stock_movements" ADD COLUMN IF NOT EXISTS "orderNumber" TEXT;
ALTER TABLE "stock_movements" ADD COLUMN IF NOT EXISTS "responsibleName" TEXT;
ALTER TABLE "stock_movements" ADD COLUMN IF NOT EXISTS "impact" JSONB;
CREATE INDEX IF NOT EXISTS "stock_movements_companyId_variantSku_idx" ON "stock_movements"("companyId", "variantSku");
CREATE INDEX IF NOT EXISTS "stock_movements_companyId_code_idx" ON "stock_movements"("companyId", "code");

-- AlterTable: stock_reservations
ALTER TABLE "stock_reservations" ALTER COLUMN "orderItemId" DROP NOT NULL;
ALTER TABLE "stock_reservations" ADD COLUMN IF NOT EXISTS "companyId" TEXT;
UPDATE "stock_reservations" sr SET "companyId" = w."companyId" FROM "warehouses" w WHERE sr."warehouseId" = w."id" AND sr."companyId" IS NULL;
ALTER TABLE "stock_reservations" ALTER COLUMN "companyId" SET NOT NULL;
ALTER TABLE "stock_reservations" ADD COLUMN IF NOT EXISTS "createdById" TEXT;
ALTER TABLE "stock_reservations" ADD COLUMN IF NOT EXISTS "variantSku" TEXT;
ALTER TABLE "stock_reservations" ADD COLUMN IF NOT EXISTS "orderNumber" TEXT;
CREATE INDEX IF NOT EXISTS "stock_reservations_companyId_idx" ON "stock_reservations"("companyId");
CREATE INDEX IF NOT EXISTS "stock_reservations_companyId_variantSku_idx" ON "stock_reservations"("companyId", "variantSku");

-- AlterTable: picking_orders
ALTER TABLE "picking_orders" ALTER COLUMN "orderId" DROP NOT NULL;
ALTER TABLE "picking_orders" ALTER COLUMN "warehouseId" DROP NOT NULL;
ALTER TABLE "picking_orders" ADD COLUMN IF NOT EXISTS "createdById" TEXT;
ALTER TABLE "picking_orders" ADD COLUMN IF NOT EXISTS "code" TEXT;
ALTER TABLE "picking_orders" ADD COLUMN IF NOT EXISTS "orderNumber" TEXT;
ALTER TABLE "picking_orders" ADD COLUMN IF NOT EXISTS "customerName" TEXT;
ALTER TABLE "picking_orders" ADD COLUMN IF NOT EXISTS "authorizedUnits" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "picking_orders" ADD COLUMN IF NOT EXISTS "authorizedValue" DECIMAL(14,2) NOT NULL DEFAULT 0;
ALTER TABLE "picking_orders" ADD COLUMN IF NOT EXISTS "preparedUnits" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "picking_orders" ADD COLUMN IF NOT EXISTS "deliveryDate" TEXT;
ALTER TABLE "picking_orders" ADD COLUMN IF NOT EXISTS "toBeArranged" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "picking_orders" ADD COLUMN IF NOT EXISTS "authorizedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "picking_orders" ADD COLUMN IF NOT EXISTS "responsibleName" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "picking_orders_companyId_code_key" ON "picking_orders"("companyId", "code");
CREATE INDEX IF NOT EXISTS "picking_orders_createdById_idx" ON "picking_orders"("createdById");

-- AlterTable: picking_items
ALTER TABLE "picking_items" ALTER COLUMN "orderItemId" DROP NOT NULL;
ALTER TABLE "picking_items" ADD COLUMN IF NOT EXISTS "companyId" TEXT;
UPDATE "picking_items" pi SET "companyId" = po."companyId" FROM "picking_orders" po WHERE pi."pickingOrderId" = po."id" AND pi."companyId" IS NULL;
ALTER TABLE "picking_items" ALTER COLUMN "companyId" SET NOT NULL;
ALTER TABLE "picking_items" ADD COLUMN IF NOT EXISTS "productName" TEXT;
ALTER TABLE "picking_items" ADD COLUMN IF NOT EXISTS "variantSku" TEXT;
ALTER TABLE "picking_items" ADD COLUMN IF NOT EXISTS "unitPrice" DECIMAL(14,4) NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS "picking_items_companyId_idx" ON "picking_items"("companyId");

-- AlterTable: warehouse_transfers
ALTER TABLE "warehouse_transfers" ADD COLUMN IF NOT EXISTS "createdById" TEXT;
ALTER TABLE "warehouse_transfers" ADD COLUMN IF NOT EXISTS "responsibleUserId" TEXT;
ALTER TABLE "warehouse_transfers" ADD COLUMN IF NOT EXISTS "code" TEXT;
UPDATE "warehouse_transfers" SET "code" = 'TRF-' || SUBSTRING("id", 1, 8) WHERE "code" IS NULL;
ALTER TABLE "warehouse_transfers" ALTER COLUMN "code" SET NOT NULL;
ALTER TABLE "warehouse_transfers" ADD COLUMN IF NOT EXISTS "type" "WarehouseTransferType" NOT NULL DEFAULT 'INTERNAL';
ALTER TABLE "warehouse_transfers" ADD COLUMN IF NOT EXISTS "orderNumber" TEXT;
ALTER TABLE "warehouse_transfers" ADD COLUMN IF NOT EXISTS "requestDate" TEXT;
ALTER TABLE "warehouse_transfers" ADD COLUMN IF NOT EXISTS "shipDate" TEXT;
ALTER TABLE "warehouse_transfers" ADD COLUMN IF NOT EXISTS "estimatedArrivalDate" TEXT;
ALTER TABLE "warehouse_transfers" ADD COLUMN IF NOT EXISTS "arrivalDate" TEXT;
ALTER TABLE "warehouse_transfers" ADD COLUMN IF NOT EXISTS "arrivalTime" TEXT;
ALTER TABLE "warehouse_transfers" ADD COLUMN IF NOT EXISTS "transporter" JSONB;
ALTER TABLE "warehouse_transfers" ADD COLUMN IF NOT EXISTS "guide" JSONB;
ALTER TABLE "warehouse_transfers" ADD COLUMN IF NOT EXISTS "inboundDocuments" JSONB;
ALTER TABLE "warehouse_transfers" ADD COLUMN IF NOT EXISTS "reception" JSONB;
ALTER TABLE "warehouse_transfers" ADD COLUMN IF NOT EXISTS "incidents" JSONB;
CREATE UNIQUE INDEX IF NOT EXISTS "warehouse_transfers_companyId_code_key" ON "warehouse_transfers"("companyId", "code");
CREATE INDEX IF NOT EXISTS "warehouse_transfers_createdById_idx" ON "warehouse_transfers"("createdById");

-- AlterTable: transfer_items
ALTER TABLE "transfer_items" DROP CONSTRAINT IF EXISTS "transfer_items_variantId_fkey";
ALTER TABLE "transfer_items" ALTER COLUMN "variantId" DROP NOT NULL;
ALTER TABLE "transfer_items" ADD COLUMN IF NOT EXISTS "companyId" TEXT;
UPDATE "transfer_items" ti SET "companyId" = wt."companyId" FROM "warehouse_transfers" wt WHERE ti."transferId" = wt."id" AND ti."companyId" IS NULL;
ALTER TABLE "transfer_items" ALTER COLUMN "companyId" SET NOT NULL;
ALTER TABLE "transfer_items" ADD COLUMN IF NOT EXISTS "productName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "transfer_items" ADD COLUMN IF NOT EXISTS "sku" TEXT NOT NULL DEFAULT '';
ALTER TABLE "transfer_items" ADD COLUMN IF NOT EXISTS "originLocation" TEXT;
ALTER TABLE "transfer_items" ADD COLUMN IF NOT EXISTS "imageUrl" TEXT;
ALTER TABLE "transfer_items" ADD COLUMN IF NOT EXISTS "qtyRequested" DECIMAL(14,4) NOT NULL DEFAULT 0;
ALTER TABLE "transfer_items" ALTER COLUMN "productName" DROP DEFAULT;
ALTER TABLE "transfer_items" ALTER COLUMN "sku" DROP DEFAULT;
CREATE INDEX IF NOT EXISTS "transfer_items_companyId_idx" ON "transfer_items"("companyId");

-- CreateTable: inventory_counts
CREATE TABLE IF NOT EXISTS "inventory_counts" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "createdById" TEXT,
    "responsibleUserId" TEXT,
    "approvedById" TEXT,
    "code" TEXT NOT NULL,
    "type" "InventoryCountType" NOT NULL DEFAULT 'GENERAL',
    "status" "InventoryCountStatus" NOT NULL DEFAULT 'PENDING',
    "responsibleName" TEXT NOT NULL,
    "scheduledDate" TEXT NOT NULL,
    "observations" TEXT,
    "estimatedLocations" INTEGER NOT NULL DEFAULT 0,
    "estimatedVariants" INTEGER NOT NULL DEFAULT 0,
    "estimatedRecords" INTEGER NOT NULL DEFAULT 0,
    "countedRecords" INTEGER NOT NULL DEFAULT 0,
    "differences" INTEGER,
    "zones" JSONB,
    "locations" JSONB,
    "variants" JSONB,
    "adjustments" JSONB,
    "approval" JSONB,
    "activity" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "inventory_counts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "inventory_counts_companyId_code_key" ON "inventory_counts"("companyId", "code");
CREATE INDEX IF NOT EXISTS "inventory_counts_companyId_idx" ON "inventory_counts"("companyId");
CREATE INDEX IF NOT EXISTS "inventory_counts_warehouseId_idx" ON "inventory_counts"("warehouseId");
CREATE INDEX IF NOT EXISTS "inventory_counts_createdById_idx" ON "inventory_counts"("createdById");
CREATE INDEX IF NOT EXISTS "inventory_counts_status_idx" ON "inventory_counts"("status");

-- AddForeignKey (idempotente)
DO $$ BEGIN ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN ALTER TABLE "warehouse_locations" ADD CONSTRAINT "warehouse_locations_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN ALTER TABLE "warehouse_locations" ADD CONSTRAINT "warehouse_locations_deactivatedById_fkey" FOREIGN KEY ("deactivatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN ALTER TABLE "stocks" ADD CONSTRAINT "stocks_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN ALTER TABLE "stocks" ADD CONSTRAINT "stocks_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "warehouses"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN ALTER TABLE "picking_orders" ADD CONSTRAINT "picking_orders_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN ALTER TABLE "picking_items" ADD CONSTRAINT "picking_items_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN ALTER TABLE "warehouse_transfers" ADD CONSTRAINT "warehouse_transfers_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN ALTER TABLE "warehouse_transfers" ADD CONSTRAINT "warehouse_transfers_responsibleUserId_fkey" FOREIGN KEY ("responsibleUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN ALTER TABLE "transfer_items" ADD CONSTRAINT "transfer_items_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN ALTER TABLE "transfer_items" ADD CONSTRAINT "transfer_items_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "product_variants"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN ALTER TABLE "inventory_counts" ADD CONSTRAINT "inventory_counts_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN ALTER TABLE "inventory_counts" ADD CONSTRAINT "inventory_counts_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN ALTER TABLE "inventory_counts" ADD CONSTRAINT "inventory_counts_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN ALTER TABLE "inventory_counts" ADD CONSTRAINT "inventory_counts_responsibleUserId_fkey" FOREIGN KEY ("responsibleUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN ALTER TABLE "inventory_counts" ADD CONSTRAINT "inventory_counts_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE; EXCEPTION WHEN duplicate_object THEN null; END $$;
