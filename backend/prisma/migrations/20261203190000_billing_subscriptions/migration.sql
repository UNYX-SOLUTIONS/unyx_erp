-- Fase 1C.2: suscripciones, cobro recurrente, dunning y conciliación de pagos.

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('TRIALING', 'ACTIVE', 'PAST_DUE', 'PAUSED', 'CANCELED');

-- CreateEnum
CREATE TYPE "BillingPaymentStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED', 'REFUNDED');

-- AlterTable
ALTER TABLE "platform_invoices"
  ADD COLUMN "dunningStage" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "lastReminderAt" TIMESTAMP(3),
  ADD COLUMN "nextRetryAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "platform_invoices_status_dueAt_idx" ON "platform_invoices"("status", "dueAt");

-- CreateTable
CREATE TABLE "company_subscriptions" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'TRIALING',
    "currentPeriodStart" TIMESTAMP(3) NOT NULL,
    "currentPeriodEnd" TIMESTAMP(3) NOT NULL,
    "trialEndsAt" TIMESTAMP(3),
    "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
    "canceledAt" TIMESTAMP(3),
    "provider" TEXT NOT NULL DEFAULT 'MANUAL',
    "externalCustomerId" TEXT,
    "externalSubscriptionId" TEXT,
    "dunningStage" INTEGER NOT NULL DEFAULT 0,
    "lastPaymentAt" TIMESTAMP(3),
    "graceUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "company_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "company_subscriptions_companyId_key" ON "company_subscriptions"("companyId");

-- CreateIndex
CREATE INDEX "company_subscriptions_status_currentPeriodEnd_idx" ON "company_subscriptions"("status", "currentPeriodEnd");

-- CreateTable
CREATE TABLE "billing_payments" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "invoiceId" TEXT,
    "provider" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "status" "BillingPaymentStatus" NOT NULL DEFAULT 'SUCCEEDED',
    "amount" DECIMAL(10,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "paidAt" TIMESTAMP(3) NOT NULL,
    "rawPayload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "billing_payments_provider_externalId_key" ON "billing_payments"("provider", "externalId");

-- CreateIndex
CREATE INDEX "billing_payments_companyId_paidAt_idx" ON "billing_payments"("companyId", "paidAt");

-- CreateTable
CREATE TABLE "billing_webhook_events" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "processedAt" TIMESTAMP(3),
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "billing_webhook_events_provider_eventId_key" ON "billing_webhook_events"("provider", "eventId");

-- CreateIndex
CREATE INDEX "billing_webhook_events_createdAt_idx" ON "billing_webhook_events"("createdAt");

-- AddForeignKey
ALTER TABLE "company_subscriptions" ADD CONSTRAINT "company_subscriptions_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "platform_invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill: toda empresa con plan obtiene una suscripción mensual.
INSERT INTO "company_subscriptions" (
  "id", "companyId", "status", "currentPeriodStart", "currentPeriodEnd",
  "trialEndsAt", "provider", "createdAt", "updatedAt"
)
SELECT
  gen_random_uuid()::text,
  c."id",
  CASE
    WHEN c."status" = 'TRIAL' THEN 'TRIALING'::"SubscriptionStatus"
    WHEN c."status" = 'SUSPENDED' THEN 'PAUSED'::"SubscriptionStatus"
    WHEN c."status" = 'CANCELLED' THEN 'CANCELED'::"SubscriptionStatus"
    ELSE 'ACTIVE'::"SubscriptionStatus"
  END,
  now(),
  CASE
    WHEN c."status" = 'TRIAL' AND c."trialEndsAt" > now() THEN c."trialEndsAt"
    ELSE now() + interval '1 month'
  END,
  c."trialEndsAt",
  'MANUAL',
  now(),
  now()
FROM "companies" c
WHERE c."planId" IS NOT NULL
  AND c."deletedAt" IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "company_subscriptions" s WHERE s."companyId" = c."id"
  );
