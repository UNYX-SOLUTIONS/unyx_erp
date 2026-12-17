-- 1. Eliminar políticas RLS anteriores basadas en companyId directo en tablas hijas
DO $$
DECLARE
  tbl text;
BEGIN
  FOR tbl IN
    SELECT unnest(ARRAY[
      'warehouses',
      'warehouse_locations',
      'order_items',
      'order_status_history',
      'picking_items',
      'transfer_items',
      'employees'
    ])
  LOOP
    IF to_regclass(format('public.%I', tbl)) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', tbl);
    END IF;
  END LOOP;
END
$$;

-- 2. Crear tabla employees colgando únicamente de branches (y enlace opcional 1:1 a users)
CREATE TABLE IF NOT EXISTS "employees" (
  "id" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "userId" TEXT,
  "identification" TEXT,
  "firstName" TEXT NOT NULL,
  "lastName" TEXT NOT NULL,
  "position" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3),

  CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "employees_userId_key" ON "employees"("userId");
CREATE INDEX IF NOT EXISTS "employees_branchId_idx" ON "employees"("branchId");
CREATE INDEX IF NOT EXISTS "employees_identification_idx" ON "employees"("identification");

DO $$ BEGIN
  ALTER TABLE "employees"
    ADD CONSTRAINT "employees_branchId_fkey"
    FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "employees"
    ADD CONSTRAINT "employees_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- 3. Quitar branchId de users (users -> companyId, employees -> branchId)
ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "users_branchId_fkey";
ALTER TABLE "users" DROP COLUMN IF EXISTS "branchId";

-- 4. Warehouses cuelga únicamente de Branch (sin companyId redundante)
ALTER TABLE "warehouses" DROP CONSTRAINT IF EXISTS "warehouses_companyId_fkey";
DROP INDEX IF EXISTS "warehouses_companyId_code_key";
DROP INDEX IF EXISTS "warehouses_companyId_idx";
ALTER TABLE "warehouses" DROP COLUMN IF EXISTS "companyId";
CREATE UNIQUE INDEX IF NOT EXISTS "warehouses_branchId_code_key" ON "warehouses"("branchId", "code");

-- 5. WarehouseLocations cuelga únicamente de Warehouse
ALTER TABLE "warehouse_locations" DROP CONSTRAINT IF EXISTS "warehouse_locations_companyId_fkey";
DROP INDEX IF EXISTS "warehouse_locations_companyId_idx";
ALTER TABLE "warehouse_locations" DROP COLUMN IF EXISTS "companyId";

-- 6. OrderItems y OrderStatusHistory cuelgan únicamente de Order
ALTER TABLE "order_items" DROP CONSTRAINT IF EXISTS "order_items_orderId_companyId_fkey";
ALTER TABLE "order_items" DROP CONSTRAINT IF EXISTS "order_items_companyId_fkey";
DROP INDEX IF EXISTS "order_items_companyId_idx";
DROP INDEX IF EXISTS "order_items_companyId_altosaVariantId_idx";
ALTER TABLE "order_items" DROP COLUMN IF EXISTS "companyId";

ALTER TABLE "order_status_history" DROP CONSTRAINT IF EXISTS "order_status_history_orderId_companyId_fkey";
ALTER TABLE "order_status_history" DROP CONSTRAINT IF EXISTS "order_status_history_companyId_fkey";
DROP INDEX IF EXISTS "order_status_history_companyId_createdAt_idx";
ALTER TABLE "order_status_history" DROP COLUMN IF EXISTS "companyId";

DROP INDEX IF EXISTS "orders_id_companyId_key";

DO $$ BEGIN
  ALTER TABLE "order_items"
    ADD CONSTRAINT "order_items_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "order_status_history"
    ADD CONSTRAINT "order_status_history_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

CREATE INDEX IF NOT EXISTS "order_items_altosaVariantId_idx" ON "order_items"("altosaVariantId");

-- 7. PickingItems y TransferItems cuelgan únicamente de su orden/transferencia padre
ALTER TABLE "picking_items" DROP CONSTRAINT IF EXISTS "picking_items_companyId_fkey";
DROP INDEX IF EXISTS "picking_items_companyId_idx";
ALTER TABLE "picking_items" DROP COLUMN IF EXISTS "companyId";

ALTER TABLE "transfer_items" DROP CONSTRAINT IF EXISTS "transfer_items_companyId_fkey";
DROP INDEX IF EXISTS "transfer_items_companyId_idx";
ALTER TABLE "transfer_items" DROP COLUMN IF EXISTS "companyId";

-- 8. Permisos y políticas RLS jerárquicas para el rol unyx_app (si existe)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'unyx_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON
      "employees",
      "warehouses",
      "warehouse_locations",
      "order_items",
      "order_status_history",
      "picking_items",
      "transfer_items"
    TO unyx_app;
  END IF;
END
$$;

ALTER TABLE "employees" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "employees" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "employees"
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM "branches" b
      WHERE b."id" = "employees"."branchId"
        AND b."companyId" = current_setting('app.company_id', true)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "branches" b
      WHERE b."id" = "employees"."branchId"
        AND b."companyId" = current_setting('app.company_id', true)
    )
  );

ALTER TABLE "warehouses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "warehouses" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "warehouses"
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM "branches" b
      WHERE b."id" = "warehouses"."branchId"
        AND b."companyId" = current_setting('app.company_id', true)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "branches" b
      WHERE b."id" = "warehouses"."branchId"
        AND b."companyId" = current_setting('app.company_id', true)
    )
  );

ALTER TABLE "warehouse_locations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "warehouse_locations" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "warehouse_locations"
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM "warehouses" w
      JOIN "branches" b ON b."id" = w."branchId"
      WHERE w."id" = "warehouse_locations"."warehouseId"
        AND b."companyId" = current_setting('app.company_id', true)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "warehouses" w
      JOIN "branches" b ON b."id" = w."branchId"
      WHERE w."id" = "warehouse_locations"."warehouseId"
        AND b."companyId" = current_setting('app.company_id', true)
    )
  );

ALTER TABLE "order_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "order_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "order_items"
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM "orders" o
      WHERE o."id" = "order_items"."orderId"
        AND o."companyId" = current_setting('app.company_id', true)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "orders" o
      WHERE o."id" = "order_items"."orderId"
        AND o."companyId" = current_setting('app.company_id', true)
    )
  );

ALTER TABLE "order_status_history" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "order_status_history" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "order_status_history"
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM "orders" o
      WHERE o."id" = "order_status_history"."orderId"
        AND o."companyId" = current_setting('app.company_id', true)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "orders" o
      WHERE o."id" = "order_status_history"."orderId"
        AND o."companyId" = current_setting('app.company_id', true)
    )
  );

ALTER TABLE "picking_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "picking_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "picking_items"
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM "picking_orders" po
      WHERE po."id" = "picking_items"."pickingOrderId"
        AND po."companyId" = current_setting('app.company_id', true)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "picking_orders" po
      WHERE po."id" = "picking_items"."pickingOrderId"
        AND po."companyId" = current_setting('app.company_id', true)
    )
  );

ALTER TABLE "transfer_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "transfer_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "transfer_items"
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM "warehouse_transfers" wt
      WHERE wt."id" = "transfer_items"."transferId"
        AND wt."companyId" = current_setting('app.company_id', true)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM "warehouse_transfers" wt
      WHERE wt."id" = "transfer_items"."transferId"
        AND wt."companyId" = current_setting('app.company_id', true)
    )
  );
