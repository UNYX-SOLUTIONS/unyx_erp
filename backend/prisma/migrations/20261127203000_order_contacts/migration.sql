-- Snapshot de los contactos seleccionados desde el Lead de Kommo.
ALTER TABLE "orders" ADD COLUMN "contacts" JSONB;
