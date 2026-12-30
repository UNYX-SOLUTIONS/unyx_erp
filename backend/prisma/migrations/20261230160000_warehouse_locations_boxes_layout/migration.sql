-- Bodega: persistencia de distribución (layout), dimensiones de ubicación,
-- tipos de cajas y paquetes/embalajes almacenados en ubicaciones.

-- AlterTable
ALTER TABLE "warehouses" ADD COLUMN IF NOT EXISTS "layout" JSONB;

-- AlterTable
ALTER TABLE "warehouse_locations"
  ADD COLUMN IF NOT EXISTS "widthM" DECIMAL(6,2),
  ADD COLUMN IF NOT EXISTS "depthM" DECIMAL(6,2),
  ADD COLUMN IF NOT EXISTS "heightM" DECIMAL(6,2),
  ADD COLUMN IF NOT EXISTS "maxWeightKg" DECIMAL(10,2),
  ADD COLUMN IF NOT EXISTS "occupancyLimitPct" INTEGER;

-- CreateEnum
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'BoxTypeKind') THEN
    CREATE TYPE "BoxTypeKind" AS ENUM ('BOX', 'STACK', 'UNIT');
  END IF;
END
$$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "box_types" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "kind" "BoxTypeKind" NOT NULL DEFAULT 'BOX',
    "lengthCm" INTEGER NOT NULL,
    "widthCm" INTEGER NOT NULL,
    "heightCm" INTEGER NOT NULL,
    "maxWeightKg" DECIMAL(10,2),
    "unitsCapacity" INTEGER NOT NULL DEFAULT 1,
    "color" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "box_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "location_packages" (
    "id" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "boxTypeId" TEXT,
    "variantId" TEXT,
    "variantSku" TEXT,
    "productName" TEXT,
    "code" TEXT NOT NULL,
    "kind" "BoxTypeKind" NOT NULL DEFAULT 'BOX',
    "units" INTEGER NOT NULL DEFAULT 1,
    "lengthCm" INTEGER NOT NULL,
    "widthCm" INTEGER NOT NULL,
    "heightCm" INTEGER NOT NULL,
    "volumeM3" DECIMAL(10,4) NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "location_packages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "box_types_companyId_code_key" ON "box_types"("companyId", "code");
CREATE INDEX IF NOT EXISTS "box_types_companyId_isActive_idx" ON "box_types"("companyId", "isActive");

CREATE UNIQUE INDEX IF NOT EXISTS "location_packages_locationId_code_key" ON "location_packages"("locationId", "code");
CREATE INDEX IF NOT EXISTS "location_packages_locationId_idx" ON "location_packages"("locationId");
CREATE INDEX IF NOT EXISTS "location_packages_boxTypeId_idx" ON "location_packages"("boxTypeId");
CREATE INDEX IF NOT EXISTS "location_packages_variantId_idx" ON "location_packages"("variantId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'box_types_companyId_fkey') THEN
    ALTER TABLE "box_types" ADD CONSTRAINT "box_types_companyId_fkey"
      FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'location_packages_locationId_fkey') THEN
    ALTER TABLE "location_packages" ADD CONSTRAINT "location_packages_locationId_fkey"
      FOREIGN KEY ("locationId") REFERENCES "warehouse_locations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'location_packages_boxTypeId_fkey') THEN
    ALTER TABLE "location_packages" ADD CONSTRAINT "location_packages_boxTypeId_fkey"
      FOREIGN KEY ("boxTypeId") REFERENCES "box_types"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'location_packages_variantId_fkey') THEN
    ALTER TABLE "location_packages" ADD CONSTRAINT "location_packages_variantId_fkey"
      FOREIGN KEY ("variantId") REFERENCES "product_variants"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;

-- Permisos y RLS para el rol de aplicación
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'unyx_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "box_types", "location_packages" TO unyx_app;
  END IF;
END
$$;

ALTER TABLE "box_types" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "box_types" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "box_types";
CREATE POLICY tenant_isolation ON "box_types"
  FOR ALL
  USING ("companyId" = current_setting('app.company_id', true))
  WITH CHECK ("companyId" = current_setting('app.company_id', true));

ALTER TABLE "location_packages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "location_packages" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "location_packages";
CREATE POLICY tenant_isolation ON "location_packages"
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM "warehouse_locations" wl
      JOIN "warehouses" w ON w."id" = wl."warehouseId"
      JOIN "branches" b ON b."id" = w."branchId"
      WHERE wl."id" = "location_packages"."locationId"
        AND b."companyId" = current_setting('app.company_id', true)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM "warehouse_locations" wl
      JOIN "warehouses" w ON w."id" = wl."warehouseId"
      JOIN "branches" b ON b."id" = w."branchId"
      WHERE wl."id" = "location_packages"."locationId"
        AND b."companyId" = current_setting('app.company_id', true)
    )
  );
