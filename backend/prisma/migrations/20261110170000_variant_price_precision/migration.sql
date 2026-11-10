-- Precio de variante con 4 decimales en el staging local del ERP.
-- La fuente de verdad sigue siendo Altosa; esta tabla se usa para el espejo
-- local del catálogo y debe aceptar la misma precisión.

ALTER TABLE "kb_product_variants"
  ALTER COLUMN "price" TYPE DECIMAL(14, 4)
  USING "price"::numeric(14, 4);
