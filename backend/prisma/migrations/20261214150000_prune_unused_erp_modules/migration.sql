-- DropForeignKeys & Columns on products
ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "products_brandId_fkey";
ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "products_unitId_fkey";
ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "products_taxId_fkey";
ALTER TABLE "products" DROP COLUMN IF EXISTS "brandId";
ALTER TABLE "products" DROP COLUMN IF EXISTS "unitId";
ALTER TABLE "products" DROP COLUMN IF EXISTS "taxId";

-- DropForeignKeys, Indexes & Columns on orders
ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_advisorId_fkey";
DROP INDEX IF EXISTS "orders_advisorId_idx";
ALTER TABLE "orders" DROP COLUMN IF EXISTS "advisorId";

-- DropTables: compras, ventas legacy, contabilidad, RRHH y catalogos auxiliares no usados
DROP TABLE IF EXISTS "goods_receipts" CASCADE;
DROP TABLE IF EXISTS "purchase_order_items" CASCADE;
DROP TABLE IF EXISTS "purchase_orders" CASCADE;
DROP TABLE IF EXISTS "suppliers" CASCADE;
DROP TABLE IF EXISTS "invoices" CASCADE;
DROP TABLE IF EXISTS "payments" CASCADE;
DROP TABLE IF EXISTS "sale_items" CASCADE;
DROP TABLE IF EXISTS "sales" CASCADE;
DROP TABLE IF EXISTS "journal_lines" CASCADE;
DROP TABLE IF EXISTS "journal_entries" CASCADE;
DROP TABLE IF EXISTS "accounts" CASCADE;
DROP TABLE IF EXISTS "payrolls" CASCADE;
DROP TABLE IF EXISTS "attendances" CASCADE;
DROP TABLE IF EXISTS "employees" CASCADE;
DROP TABLE IF EXISTS "positions" CASCADE;
DROP TABLE IF EXISTS "departments" CASCADE;
DROP TABLE IF EXISTS "units" CASCADE;
DROP TABLE IF EXISTS "taxes" CASCADE;
DROP TABLE IF EXISTS "brands" CASCADE;

-- DropEnums
DROP TYPE IF EXISTS "PurchaseStatus";
DROP TYPE IF EXISTS "SaleStatus";
DROP TYPE IF EXISTS "PaymentMethod";
DROP TYPE IF EXISTS "AccountType";
DROP TYPE IF EXISTS "EmployeeStatus";
