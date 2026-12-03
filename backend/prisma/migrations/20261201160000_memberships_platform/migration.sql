-- Fase 1A: identidad global + membership por workspace + plataforma.
-- Migración aditiva. Mantiene User.companyId/User.role/UserRole como legado
-- hasta el cutover del auth.

-- CreateEnum
CREATE TYPE "CompanyStatus" AS ENUM ('TRIAL', 'ACTIVE', 'SUSPENDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('INVITED', 'ACTIVE', 'SUSPENDED', 'REMOVED');

-- CreateEnum
CREATE TYPE "PlatformAdminLevel" AS ENUM ('OWNER', 'ADMIN', 'SUPPORT', 'BILLING');

-- CreateEnum
CREATE TYPE "IntegrationProvider" AS ENUM ('ALTOSA', 'KOMMO', 'CONTIFICO', 'META', 'N8N');

-- CreateEnum
CREATE TYPE "IntegrationMode" AS ENUM ('ERP_NATIVE', 'EXTERNAL_DEDICATED', 'EXTERNAL_CONNECTOR');

-- AlterTable
ALTER TABLE "companies"
  ADD COLUMN "status" "CompanyStatus" NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN "trialEndsAt" TIMESTAMP(3),
  ADD COLUMN "settings" JSONB,
  ADD COLUMN "country" TEXT NOT NULL DEFAULT 'EC';

-- AlterTable
ALTER TABLE "sessions"
  ADD COLUMN "companyId" TEXT,
  ADD COLUMN "membershipId" TEXT;

-- AlterTable
ALTER TABLE "invitations"
  ADD COLUMN "roleId" TEXT;

-- CreateTable
CREATE TABLE "memberships" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "roleId" TEXT NOT NULL,
  "isOwner" BOOLEAN NOT NULL DEFAULT false,
  "status" "MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
  "invitedById" TEXT,
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_admins" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "level" "PlatformAdminLevel" NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "platform_admins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_integrations" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "provider" "IntegrationProvider" NOT NULL,
  "mode" "IntegrationMode" NOT NULL DEFAULT 'ERP_NATIVE',
  "isEnabled" BOOLEAN NOT NULL DEFAULT true,
  "config" JSONB,
  "secretRef" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "tenant_integrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_audit_logs" (
  "id" TEXT NOT NULL,
  "platformAdminId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "entity" TEXT NOT NULL,
  "entityId" TEXT,
  "targetCompanyId" TEXT,
  "metadata" JSONB,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "platform_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "roles_id_companyId_key" ON "roles"("id", "companyId");

-- CreateIndex
CREATE UNIQUE INDEX "memberships_userId_companyId_key" ON "memberships"("userId", "companyId");

-- CreateIndex
CREATE INDEX "memberships_companyId_status_idx" ON "memberships"("companyId", "status");

-- CreateIndex
CREATE INDEX "memberships_userId_status_idx" ON "memberships"("userId", "status");

-- CreateIndex
CREATE INDEX "memberships_roleId_idx" ON "memberships"("roleId");

-- CreateIndex
CREATE UNIQUE INDEX "platform_admins_userId_key" ON "platform_admins"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_integrations_companyId_provider_key" ON "tenant_integrations"("companyId", "provider");

-- CreateIndex
CREATE INDEX "tenant_integrations_companyId_isEnabled_idx" ON "tenant_integrations"("companyId", "isEnabled");

-- CreateIndex
CREATE INDEX "platform_audit_logs_platformAdminId_idx" ON "platform_audit_logs"("platformAdminId");

-- CreateIndex
CREATE INDEX "platform_audit_logs_targetCompanyId_idx" ON "platform_audit_logs"("targetCompanyId");

-- CreateIndex
CREATE INDEX "platform_audit_logs_createdAt_idx" ON "platform_audit_logs"("createdAt");

-- CreateIndex
CREATE INDEX "sessions_companyId_idx" ON "sessions"("companyId");

-- CreateIndex
CREATE INDEX "sessions_membershipId_idx" ON "sessions"("membershipId");

-- CreateIndex
CREATE INDEX "invitations_roleId_idx" ON "invitations"("roleId");

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_roleId_companyId_fkey" FOREIGN KEY ("roleId", "companyId") REFERENCES "roles"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_admins" ADD CONSTRAINT "platform_admins_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_integrations" ADD CONSTRAINT "tenant_integrations_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill: platform admins desde isSuperAdmin.
INSERT INTO "platform_admins" ("id", "userId", "level", "isActive", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, u."id", 'ADMIN', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "users" u
WHERE u."isSuperAdmin" = true
ON CONFLICT ("userId") DO NOTHING;

-- Backfill: el tenant Altosa conserva su integración dedicada.
-- Los tenants nuevos (posteriores a esta migración) no reciben esta fila.
INSERT INTO "tenant_integrations" ("id", "companyId", "provider", "mode", "isEnabled", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, c."id", 'ALTOSA', 'EXTERNAL_DEDICATED', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "companies" c
WHERE c."deletedAt" IS NULL
ON CONFLICT ("companyId", "provider") DO NOTHING;

-- Backfill: una membership por usuario/empresa.
-- Usa el rol RBAC existente del usuario; si no existe, mapea CompanyRole y,
-- como último recurso, el rol con más permisos de la empresa.
WITH candidates AS (
  SELECT
    u."id" AS user_id,
    u."companyId" AS company_id,
    u."role" AS company_role,
    u."createdAt" AS created_at,
    COALESCE(
      (
        SELECT r."id"
        FROM "user_roles" ur
        JOIN "roles" r ON r."id" = ur."roleId"
        WHERE ur."userId" = u."id" AND r."companyId" = u."companyId"
        ORDER BY (
          SELECT count(*)
          FROM "role_permissions" rp
          WHERE rp."roleId" = r."id"
        ) DESC
        LIMIT 1
      ),
      (
        SELECT r."id"
        FROM "roles" r
        WHERE r."companyId" = u."companyId"
          AND r."name" = CASE u."role"::text
            WHEN 'OWNER' THEN 'Admin'
            WHEN 'ADMIN' THEN 'Manager'
            ELSE 'Seller'
          END
        LIMIT 1
      ),
      (
        SELECT r."id"
        FROM "roles" r
        WHERE r."companyId" = u."companyId"
        ORDER BY (
          SELECT count(*)
          FROM "role_permissions" rp
          WHERE rp."roleId" = r."id"
        ) DESC
        LIMIT 1
      )
    ) AS role_id
  FROM "users" u
  WHERE u."deletedAt" IS NULL
)
INSERT INTO "memberships" ("id", "userId", "companyId", "roleId", "isOwner", "status", "joinedAt", "createdAt", "updatedAt")
SELECT
  gen_random_uuid()::text,
  c.user_id,
  c.company_id,
  c.role_id,
  (c.company_role::text = 'OWNER'),
  'ACTIVE',
  c.created_at,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM candidates c
WHERE c.role_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "memberships" m
    WHERE m."userId" = c.user_id AND m."companyId" = c.company_id
  );

-- Backfill: rol de invitaciones según el CompanyRole legado.
UPDATE "invitations" i
SET "roleId" = r."id"
FROM "roles" r
WHERE i."roleId" IS NULL
  AND r."companyId" = i."companyId"
  AND r."name" = CASE i."role"::text
    WHEN 'OWNER' THEN 'Admin'
    WHEN 'ADMIN' THEN 'Manager'
    ELSE 'Seller'
  END;

-- Backfill: sesiones existentes al workspace primario, si tiene membership.
UPDATE "sessions" s
SET "companyId" = m."companyId", "membershipId" = m."id"
FROM "users" u
JOIN "memberships" m ON m."userId" = u."id" AND m."companyId" = u."companyId"
WHERE s."userId" = u."id"
  AND s."membershipId" IS NULL;
