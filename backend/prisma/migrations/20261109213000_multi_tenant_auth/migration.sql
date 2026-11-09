-- CreateEnum
CREATE TYPE "CompanyRole" AS ENUM ('OWNER', 'ADMIN', 'MEMBER');

-- AlterTable companies: slug (nullable temporalmente para el backfill)
ALTER TABLE "companies" ADD COLUMN "slug" TEXT;

-- Backfill: slug derivado del nombre, con fallback al id
UPDATE "companies"
SET "slug" = COALESCE(
  NULLIF(
    trim(both '-' from lower(regexp_replace(
      coalesce(nullif(trim("name"), ''), 'company'),
      '[^a-zA-Z0-9]+',
      '-',
      'g'
    ))),
    ''
  ),
  'company-' || lower(substr("id", 1, 8))
);

-- Resolver colisiones de slug dentro de la misma migración
WITH duplicates AS (
  SELECT
    "id",
    "slug",
    row_number() OVER (PARTITION BY "slug" ORDER BY "createdAt", "id") AS rn
  FROM "companies"
)
UPDATE "companies" AS c
SET "slug" = d."slug" || '-' || d.rn
FROM duplicates AS d
WHERE c."id" = d."id" AND d.rn > 1;

ALTER TABLE "companies" ALTER COLUMN "slug" SET NOT NULL;
CREATE UNIQUE INDEX "companies_slug_key" ON "companies"("slug");

-- AlterTable users: rol SaaS
ALTER TABLE "users" ADD COLUMN "role" "CompanyRole" NOT NULL DEFAULT 'MEMBER';

-- Los superadmins existentes pasan a OWNER
UPDATE "users" SET "role" = 'OWNER' WHERE "isSuperAdmin" = true;

-- Si una empresa no tiene OWNER, el usuario más antiguo activo asume ese rol
WITH first_users AS (
  SELECT
    "id",
    "companyId",
    row_number() OVER (PARTITION BY "companyId" ORDER BY "createdAt", "id") AS rn
  FROM "users"
  WHERE "deletedAt" IS NULL
)
UPDATE "users" AS u
SET "role" = 'OWNER'
FROM first_users AS f
WHERE u."id" = f."id"
  AND f.rn = 1
  AND NOT EXISTS (
    SELECT 1
    FROM "users" AS o
    WHERE o."companyId" = u."companyId" AND o."role" = 'OWNER'
  );

-- CreateTable
CREATE TABLE "invitations" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "CompanyRole" NOT NULL DEFAULT 'MEMBER',
    "token" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "invitations_token_key" ON "invitations"("token");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_companyId_email_key" ON "invitations"("companyId", "email");

-- CreateIndex
CREATE INDEX "invitations_companyId_idx" ON "invitations"("companyId");

-- CreateIndex
CREATE INDEX "invitations_email_idx" ON "invitations"("email");

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
