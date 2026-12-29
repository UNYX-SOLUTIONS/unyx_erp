-- CreateEnum OrderPaymentStatus
DO $$ BEGIN
  CREATE TYPE "OrderPaymentStatus" AS ENUM ('REGISTERED', 'PENDING_VALIDATION', 'VALIDATED', 'REJECTED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateTable order_payments
CREATE TABLE IF NOT EXISTS "order_payments" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "number" INTEGER NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "paymentDate" TEXT NOT NULL DEFAULT '',
  "method" TEXT NOT NULL DEFAULT '',
  "reference" TEXT NOT NULL DEFAULT '',
  "notes" TEXT NOT NULL DEFAULT '',
  "fileName" TEXT,
  "fileSize" INTEGER,
  "fileType" TEXT,
  "status" "OrderPaymentStatus" NOT NULL DEFAULT 'REGISTERED',
  "rejectionReason" TEXT,
  "rejectedAt" TIMESTAMP(3),
  "rejectedBy" TEXT,
  "correctionReason" TEXT,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "deletedAt" TIMESTAMP(3),

  CONSTRAINT "order_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "order_payments_companyId_idx" ON "order_payments"("companyId");
CREATE INDEX IF NOT EXISTS "order_payments_orderId_idx" ON "order_payments"("orderId");
CREATE INDEX IF NOT EXISTS "order_payments_companyId_orderId_idx" ON "order_payments"("companyId", "orderId");
CREATE INDEX IF NOT EXISTS "order_payments_companyId_status_idx" ON "order_payments"("companyId", "status");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "order_payments"
    ADD CONSTRAINT "order_payments_companyId_fkey"
    FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "order_payments"
    ADD CONSTRAINT "order_payments_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Backfill existing payments from orders.customFields->'payments'
INSERT INTO "order_payments" (
  "id",
  "companyId",
  "orderId",
  "number",
  "amount",
  "paymentDate",
  "method",
  "reference",
  "notes",
  "fileName",
  "fileSize",
  "fileType",
  "status",
  "rejectionReason",
  "rejectedAt",
  "rejectedBy",
  "correctionReason",
  "createdById",
  "createdAt",
  "updatedAt"
)
SELECT
  COALESCE(NULLIF(TRIM(p.value->>'id'), ''), o."id" || '-pay-' || p.ordinality::text),
  o."companyId",
  o."id",
  CASE
    WHEN (p.value->>'number') ~ '^[0-9]+$' AND (p.value->>'number')::integer > 0
      THEN (p.value->>'number')::integer
    ELSE p.ordinality::integer
  END,
  CASE
    WHEN (p.value->>'amount') ~ '^-?[0-9]+(\.[0-9]+)?$' AND (p.value->>'amount')::numeric >= 0
      THEN ROUND((p.value->>'amount')::numeric, 2)::decimal(14,2)
    ELSE 0::decimal(14,2)
  END,
  COALESCE(p.value->>'date', ''),
  COALESCE(p.value->>'method', ''),
  COALESCE(p.value->>'reference', ''),
  COALESCE(p.value->>'notes', ''),
  NULLIF(p.value->>'fileName', ''),
  CASE
    WHEN (p.value->>'fileSize') ~ '^[0-9]+$'
      THEN (p.value->>'fileSize')::integer
    ELSE NULL
  END,
  NULLIF(p.value->>'fileType', ''),
  CASE
    WHEN (p.value->>'status') IN ('REGISTERED', 'PENDING_VALIDATION', 'VALIDATED', 'REJECTED')
      THEN (p.value->>'status')::"OrderPaymentStatus"
    ELSE 'REGISTERED'::"OrderPaymentStatus"
  END,
  NULLIF(p.value->>'rejectionReason', ''),
  CASE
    WHEN NULLIF(p.value->>'rejectedAt', '') IS NOT NULL
      AND (p.value->>'rejectedAt') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
      THEN (p.value->>'rejectedAt')::timestamp
    ELSE NULL
  END,
  NULLIF(p.value->>'rejectedBy', ''),
  NULLIF(p.value->>'correctionReason', ''),
  o."createdById",
  CASE
    WHEN NULLIF(p.value->>'createdAt', '') IS NOT NULL
      AND (p.value->>'createdAt') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
      THEN (p.value->>'createdAt')::timestamp
    ELSE CURRENT_TIMESTAMP
  END,
  CURRENT_TIMESTAMP
FROM "orders" o
CROSS JOIN LATERAL jsonb_array_elements(o."customFields"->'payments') WITH ORDINALITY AS p(value, ordinality)
WHERE o."customFields" IS NOT NULL
  AND jsonb_typeof(o."customFields") = 'object'
  AND jsonb_typeof(o."customFields"->'payments') = 'array'
  AND jsonb_typeof(p.value) = 'object'
ON CONFLICT ("id") DO NOTHING;

-- Remove migrated payments key from orders.customFields
UPDATE "orders"
SET "customFields" = CASE
  WHEN ("customFields" - 'payments') = '{}'::jsonb THEN NULL
  ELSE ("customFields" - 'payments')
END
WHERE "customFields" IS NOT NULL
  AND jsonb_typeof("customFields") = 'object'
  AND "customFields" ? 'payments';

-- Grants and Row Level Security (tenant isolation)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'unyx_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "order_payments" TO unyx_app;
  END IF;
END
$$;

ALTER TABLE "order_payments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "order_payments" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "order_payments";
CREATE POLICY tenant_isolation ON "order_payments"
  FOR ALL
  USING ("companyId" = current_setting('app.company_id', true))
  WITH CHECK ("companyId" = current_setting('app.company_id', true));
