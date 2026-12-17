-- Agregar rol interno SYSTEM al enum CompanyRole
ALTER TYPE "CompanyRole" ADD VALUE IF NOT EXISTS 'SYSTEM';

-- Tabla dedicada de roles, módulos accesibles y permisos JSONB por compañía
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

-- Vincular customRoleKey únicamente en usuarios, ligado por (companyId, customRoleKey) a company_custom_roles
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "customRoleKey" TEXT;

CREATE INDEX IF NOT EXISTS "users_companyId_customRoleKey_idx"
  ON "users"("companyId", "customRoleKey");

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
