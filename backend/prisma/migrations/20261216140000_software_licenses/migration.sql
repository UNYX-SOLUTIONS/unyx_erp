-- Enum de estado para licencias de uso del ERP
DO $$ BEGIN
  CREATE TYPE "LicenseStatus" AS ENUM ('TRIAL', 'ACTIVE', 'EXPIRED', 'SUSPENDED', 'REVOKED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Tabla de licencias por empresa vinculada al propietario (owner)
CREATE TABLE IF NOT EXISTS "licenses" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "licenseKey" TEXT NOT NULL,
  "status" "LicenseStatus" NOT NULL DEFAULT 'ACTIVE',
  "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3),
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "licenses_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "licenses_companyId_key" ON "licenses"("companyId");
CREATE UNIQUE INDEX IF NOT EXISTS "licenses_licenseKey_key" ON "licenses"("licenseKey");
CREATE INDEX IF NOT EXISTS "licenses_ownerId_idx" ON "licenses"("ownerId");
CREATE INDEX IF NOT EXISTS "licenses_status_idx" ON "licenses"("status");
CREATE INDEX IF NOT EXISTS "licenses_expiresAt_idx" ON "licenses"("expiresAt");

DO $$ BEGIN
  ALTER TABLE "licenses"
    ADD CONSTRAINT "licenses_companyId_fkey"
    FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "licenses"
    ADD CONSTRAINT "licenses_ownerId_fkey"
    FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Permisos y política RLS para unyx_app (si existe)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'unyx_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "licenses" TO unyx_app;
  END IF;
END
$$;

ALTER TABLE "licenses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "licenses" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "licenses";
CREATE POLICY tenant_isolation ON "licenses"
  FOR ALL
  USING ("companyId" = current_setting('app.company_id', true))
  WITH CHECK ("companyId" = current_setting('app.company_id', true));
