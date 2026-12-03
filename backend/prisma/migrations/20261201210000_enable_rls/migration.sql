-- Fase 1B.2: RLS por companyId + rol de aplicación.
-- Las tablas de identidad/auth (companies, users, memberships, roles,
-- permissions, sessions, invitations) quedan fuera del RLS para permitir
-- login, refresh, switch e invitaciones sin un tenant activo.

-- Rol de aplicación. El password se configura con scripts/setup-rls-role.ts.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'unyx_app') THEN
    CREATE ROLE unyx_app LOGIN;
  END IF;
END
$$;

ALTER ROLE unyx_app NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;

DO $$
BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO unyx_app', current_database());
END
$$;

GRANT USAGE ON SCHEMA public TO unyx_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO unyx_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO unyx_app;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO unyx_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO unyx_app;

-- Activar RLS + FORCE y una política por tabla de negocio.
DO $$
DECLARE
  table_name text;
BEGIN
  FOR table_name IN
    SELECT unnest(ARRAY[
      'branches',
      'warehouses',
      'tenant_integrations',
      'categories',
      'units',
      'taxes',
      'brands',
      'products',
      'product_variants',
      'stocks',
      'stock_movements',
      'customers',
      'suppliers',
      'purchase_orders',
      'purchase_order_items',
      'goods_receipts',
      'sales',
      'sale_items',
      'payments',
      'invoices',
      'orders',
      'order_items',
      'order_status_history',
      'accounts',
      'journal_entries',
      'journal_lines',
      'departments',
      'positions',
      'employees',
      'attendances',
      'payrolls',
      'kb_products',
      'kb_product_variants'
    ])
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', table_name);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I FOR ALL USING ("companyId" = current_setting(''app.company_id'', true)) WITH CHECK ("companyId" = current_setting(''app.company_id'', true))',
      table_name
    );
  END LOOP;
END
$$;
