-- DropForeignKeys & Columns on companies
ALTER TABLE "companies" DROP CONSTRAINT IF EXISTS "companies_planId_fkey";
DROP INDEX IF EXISTS "companies_planId_idx";
ALTER TABLE "companies" DROP COLUMN IF EXISTS "planId";

-- DropTables: billing, platform, invitations
DROP TABLE IF EXISTS "billing_payments";
DROP TABLE IF EXISTS "billing_webhook_events";
DROP TABLE IF EXISTS "platform_invoices";
DROP TABLE IF EXISTS "company_subscriptions";
DROP TABLE IF EXISTS "platform_audit_logs";
DROP TABLE IF EXISTS "platform_admins";
DROP TABLE IF EXISTS "invitations";
DROP TABLE IF EXISTS "plans";

-- DropEnums
DROP TYPE IF EXISTS "BillingPaymentStatus";
DROP TYPE IF EXISTS "SubscriptionStatus";
DROP TYPE IF EXISTS "PlatformInvoiceStatus";
DROP TYPE IF EXISTS "PlatformAdminLevel";
