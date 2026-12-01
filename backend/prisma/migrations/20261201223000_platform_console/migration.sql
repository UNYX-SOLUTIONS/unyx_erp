-- Fase 1C: consola de plataforma, planes básicos e impersonación auditada.

-- CreateTable
CREATE TABLE "plans" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "priceMonthly" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "limits" JSONB,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plans_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "plans_code_key" ON "plans"("code");

-- CreateIndex
CREATE INDEX "plans_isActive_idx" ON "plans"("isActive");

-- AlterTable
ALTER TABLE "companies" ADD COLUMN "planId" TEXT;

-- CreateIndex
CREATE INDEX "companies_planId_idx" ON "companies"("planId");

-- AddForeignKey
ALTER TABLE "companies" ADD CONSTRAINT "companies_planId_fkey" FOREIGN KEY ("planId") REFERENCES "plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "sessions" ADD COLUMN "impersonatedById" TEXT,
ADD COLUMN "impersonationReadOnly" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "sessions_impersonatedById_idx" ON "sessions"("impersonatedById");

-- Seed: planes base. Los límites son metadata y quedan listos para enforcement futuro.
INSERT INTO "plans" ("id", "code", "name", "description", "priceMonthly", "currency", "limits", "isActive", "createdAt", "updatedAt")
VALUES
  (gen_random_uuid()::text, 'STARTER', 'Starter', 'Para equipos que inician su operación', 0, 'USD',
   '{"maxUsers":5,"maxWarehouses":1,"maxMonthlyOrders":200}'::jsonb, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'PRO', 'Pro', 'Para equipos en crecimiento', 49, 'USD',
   '{"maxUsers":20,"maxWarehouses":3,"maxMonthlyOrders":2000}'::jsonb, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (gen_random_uuid()::text, 'ENTERPRISE', 'Enterprise', 'Operación multiempresa sin límites base', 199, 'USD',
   '{"maxUsers":null,"maxWarehouses":null,"maxMonthlyOrders":null}'::jsonb, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- Backfill: empresas existentes a Enterprise para no limitar operaciones ya en
-- curso. Los workspaces nuevos se crean en Starter.
UPDATE "companies"
SET "planId" = (SELECT "id" FROM "plans" WHERE "code" = 'ENTERPRISE')
WHERE "planId" IS NULL;
