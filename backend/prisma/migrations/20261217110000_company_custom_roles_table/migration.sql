-- Asegurar rol SYSTEM en CompanyRole
ALTER TYPE "CompanyRole" ADD VALUE IF NOT EXISTS 'SYSTEM';

-- Limpiar posibles columnas/índices de la versión anterior si ya se aplicó la migración previa
ALTER TABLE "companies"
  DROP COLUMN IF EXISTS "customRoles",
  DROP COLUMN IF EXISTS "customPermissions";

DROP INDEX IF EXISTS "memberships_companyId_customRoleKey_idx";
ALTER TABLE "memberships"
  DROP COLUMN IF EXISTS "customRoleKey";

-- Crear tabla dedicada company_custom_roles
CREATE TABLE IF NOT EXISTS "company_custom_roles" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "modules" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "permissions" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "company_custom_roles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "company_custom_roles_companyId_key_key"
  ON "company_custom_roles"("companyId", "key");

CREATE INDEX IF NOT EXISTS "company_custom_roles_companyId_idx"
  ON "company_custom_roles"("companyId");

CREATE INDEX IF NOT EXISTS "company_custom_roles_companyId_isActive_idx"
  ON "company_custom_roles"("companyId", "isActive");

DO $$ BEGIN
  ALTER TABLE "company_custom_roles"
    ADD CONSTRAINT "company_custom_roles_companyId_fkey"
    FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Asegurar customRoleKey en users ligado por (companyId, customRoleKey) a company_custom_roles
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "customRoleKey" TEXT;

CREATE INDEX IF NOT EXISTS "users_companyId_customRoleKey_idx"
  ON "users"("companyId", "customRoleKey");

UPDATE "users" u
SET "customRoleKey" = NULL
WHERE u."customRoleKey" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "company_custom_roles" r
    WHERE r."companyId" = u."companyId"
      AND r."key" = u."customRoleKey"
  );

DO $$ BEGIN
  ALTER TABLE "users"
    ADD CONSTRAINT "users_companyId_customRoleKey_fkey"
    FOREIGN KEY ("companyId", "customRoleKey") REFERENCES "company_custom_roles"("companyId", "key") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Permisos y política RLS para unyx_app (si existe)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'unyx_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "company_custom_roles" TO unyx_app;
  END IF;
END
$$;

ALTER TABLE "company_custom_roles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "company_custom_roles" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "company_custom_roles";
CREATE POLICY tenant_isolation ON "company_custom_roles"
  FOR ALL
  USING ("companyId" = current_setting('app.company_id', true))
  WITH CHECK ("companyId" = current_setting('app.company_id', true));
