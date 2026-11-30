-- Módulo de Pedidos: pedidos nacen de un Lead de Kommo y viven en unyx-postgres.
-- El tenant (companyId) se replica en OrderItem y OrderStatusHistory para
-- reforzar el aislamiento multi-tenant a nivel de base de datos.

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('DRAFT', 'NEGOTIATION', 'RESERVED', 'PICKING', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED');

-- CreateEnum
CREATE TYPE "OrderDeliveryModality" AS ENUM ('HOME_DELIVERY', 'STORE_PICKUP', 'TO_BE_ARRANGED');

-- AlterTable
ALTER TABLE "companies" ADD COLUMN "orderSequence" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "orders" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "customerId" TEXT,
    "number" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'DRAFT',
    "channel" TEXT NOT NULL DEFAULT 'Kommo CRM',
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "leadId" TEXT NOT NULL,
    "leadCode" TEXT,
    "leadName" TEXT,
    "leadStage" TEXT,
    "customerName" TEXT NOT NULL,
    "customerTaxId" TEXT,
    "customerEmail" TEXT,
    "customerPhone" TEXT,
    "contactName" TEXT,
    "contactPhone" TEXT,
    "responsibleId" TEXT,
    "responsibleName" TEXT,
    "subtotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discountTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "taxTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "deliveryModality" "OrderDeliveryModality" NOT NULL DEFAULT 'TO_BE_ARRANGED',
    "deliveryAddress" TEXT,
    "deliveryCity" TEXT,
    "deliverySector" TEXT,
    "receiverName" TEXT,
    "receiverPhone" TEXT,
    "preferredDate" DATE,
    "preferredTimeFrom" TEXT,
    "preferredTimeTo" TEXT,
    "deliveryNotes" TEXT,
    "kommoSyncedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "altosaProductId" TEXT,
    "altosaVariantId" TEXT,
    "productSku" TEXT NOT NULL,
    "variantSku" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "variantName" TEXT,
    "productLine" TEXT,
    "imageUrl" TEXT,
    "quantity" DECIMAL(14,4) NOT NULL,
    "unitPrice" DECIMAL(14,4) NOT NULL,
    "discountPercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "discountAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 15,
    "taxAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "subtotal" DECIMAL(14,2) NOT NULL,
    "total" DECIMAL(14,2) NOT NULL,
    "notes" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_status_history" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "fromStatus" "OrderStatus",
    "toStatus" "OrderStatus" NOT NULL,
    "changedById" TEXT,
    "changedByName" TEXT,
    "note" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "orders_companyId_number_key" ON "orders"("companyId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "orders_id_companyId_key" ON "orders"("id", "companyId");

-- CreateIndex
CREATE INDEX "orders_companyId_status_createdAt_idx" ON "orders"("companyId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "orders_companyId_createdAt_idx" ON "orders"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "orders_companyId_leadId_idx" ON "orders"("companyId", "leadId");

-- CreateIndex
CREATE INDEX "orders_customerId_idx" ON "orders"("customerId");

-- CreateIndex
CREATE INDEX "order_items_orderId_idx" ON "order_items"("orderId");

-- CreateIndex
CREATE INDEX "order_items_companyId_idx" ON "order_items"("companyId");

-- CreateIndex
CREATE INDEX "order_items_companyId_altosaVariantId_idx" ON "order_items"("companyId", "altosaVariantId");

-- CreateIndex
CREATE INDEX "order_status_history_orderId_createdAt_idx" ON "order_status_history"("orderId", "createdAt");

-- CreateIndex
CREATE INDEX "order_status_history_companyId_createdAt_idx" ON "order_status_history"("companyId", "createdAt");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_orderId_companyId_fkey" FOREIGN KEY ("orderId", "companyId") REFERENCES "orders"("id", "companyId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_orderId_companyId_fkey" FOREIGN KEY ("orderId", "companyId") REFERENCES "orders"("id", "companyId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Permisos del módulo de pedidos. Se otorgan a los roles de sistema existentes:
-- Admin/Manager/Seller con CRUD y Viewer solo lectura.
INSERT INTO "permissions" ("id", "code", "module", "action", "description", "createdAt")
SELECT
    gen_random_uuid()::text,
    data."code",
    'orders',
    data."action",
    data."description",
    CURRENT_TIMESTAMP
FROM (
    VALUES
        ('orders.create', 'create', 'orders create'),
        ('orders.read', 'read', 'orders read'),
        ('orders.update', 'update', 'orders update'),
        ('orders.delete', 'delete', 'orders delete')
) AS data("code", "action", "description")
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("roleId", "permissionId")
SELECT
    r."id",
    p."id"
FROM "roles" AS r
JOIN "permissions" AS p ON p."module" = 'orders'
WHERE r."isSystem" = true
  AND (
      r."name" IN ('Admin', 'Manager', 'Seller')
      OR (r."name" = 'Viewer' AND p."action" = 'read')
  )
ON CONFLICT DO NOTHING;
