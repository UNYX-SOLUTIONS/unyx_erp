DROP INDEX IF EXISTS "sessions_impersonatedById_idx";

ALTER TABLE "sessions"
  DROP COLUMN IF EXISTS "impersonatedById",
  DROP COLUMN IF EXISTS "impersonationReadOnly";

ALTER TABLE "companies"
  DROP COLUMN IF EXISTS "phone",
  DROP COLUMN IF EXISTS "address",
  DROP COLUMN IF EXISTS "logoUrl",
  DROP COLUMN IF EXISTS "invoiceSequence",
  DROP COLUMN IF EXISTS "settings",
  DROP COLUMN IF EXISTS "country";
