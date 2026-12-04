-- CreateEnum
CREATE TYPE "WarehouseStatus" AS ENUM ('ACTIVE', 'MAINTENANCE', 'INACTIVE');

-- AlterTable
ALTER TABLE "warehouses"
  ADD COLUMN "responsibleUserId" TEXT,
  ADD COLUMN "description" TEXT,
  ADD COLUMN "city" TEXT,
  ADD COLUMN "phone" TEXT,
  ADD COLUMN "email" TEXT,
  ADD COLUMN "capacityM2" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN "occupiedM2" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN "zonesCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "status" "WarehouseStatus" NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN "isDefault" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "warehouses_responsibleUserId_idx" ON "warehouses"("responsibleUserId");

-- CreateIndex
CREATE INDEX "warehouses_status_idx" ON "warehouses"("status");

-- CreateIndex
CREATE INDEX "warehouses_city_idx" ON "warehouses"("city");

-- AddForeignKey
ALTER TABLE "warehouses"
  ADD CONSTRAINT "warehouses_responsibleUserId_fkey"
  FOREIGN KEY ("responsibleUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
