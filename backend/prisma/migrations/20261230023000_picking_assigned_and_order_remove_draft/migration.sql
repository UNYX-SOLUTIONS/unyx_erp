-- Add ASSIGNED status to picking orders
ALTER TYPE "PickingOrderStatus" ADD VALUE IF NOT EXISTS 'ASSIGNED';

-- Convert existing draft orders to quotation (NEGOTIATION)
UPDATE "orders" SET "status" = 'NEGOTIATION' WHERE "status" = 'DRAFT';
UPDATE "order_status_history" SET "fromStatus" = 'NEGOTIATION' WHERE "fromStatus" = 'DRAFT';
UPDATE "order_status_history" SET "toStatus" = 'NEGOTIATION' WHERE "toStatus" = 'DRAFT';

-- Recreate OrderStatus without DRAFT and use NEGOTIATION as default
ALTER TABLE "orders" ALTER COLUMN "status" DROP DEFAULT;
ALTER TYPE "OrderStatus" RENAME TO "OrderStatus_old";
CREATE TYPE "OrderStatus" AS ENUM ('NEGOTIATION', 'RESERVED', 'PICKING', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED');
ALTER TABLE "orders" ALTER COLUMN "status" TYPE "OrderStatus" USING ("status"::text::"OrderStatus");
ALTER TABLE "order_status_history" ALTER COLUMN "fromStatus" TYPE "OrderStatus" USING ("fromStatus"::text::"OrderStatus");
ALTER TABLE "order_status_history" ALTER COLUMN "toStatus" TYPE "OrderStatus" USING ("toStatus"::text::"OrderStatus");
ALTER TABLE "orders" ALTER COLUMN "status" SET DEFAULT 'NEGOTIATION';
DROP TYPE "OrderStatus_old";
