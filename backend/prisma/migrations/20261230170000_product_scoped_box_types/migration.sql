-- Las cajas dejan de ser un catálogo genérico y pasan a configurarse por producto/variante.

ALTER TABLE "box_types" ADD COLUMN "variantId" TEXT;
ALTER TABLE "box_types" ADD COLUMN "isDefault" BOOLEAN NOT NULL DEFAULT false;

-- Los tipos genéricos previos (sin producto) se eliminan; los paquetes que los
-- referencien conservan su snapshot de dimensiones y quedan con boxTypeId = NULL.
DELETE FROM "box_types" WHERE "variantId" IS NULL;

ALTER TABLE "box_types" ALTER COLUMN "variantId" SET NOT NULL;

DROP INDEX IF EXISTS "box_types_companyId_code_key";

CREATE UNIQUE INDEX "box_types_variantId_code_key" ON "box_types"("variantId", "code");
CREATE INDEX "box_types_variantId_isDefault_idx" ON "box_types"("variantId", "isDefault");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'box_types_variantId_fkey') THEN
    ALTER TABLE "box_types" ADD CONSTRAINT "box_types_variantId_fkey"
      FOREIGN KEY ("variantId") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$$;
