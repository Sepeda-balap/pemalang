-- ============================================================
-- WAREHOUSE OMZET V2
-- Migration 002: Security, grants, and read policies
-- PostgreSQL 17 / Supabase
--
-- Client access is deliberately read-only in this migration.
-- All business writes will be exposed later through narrowly
-- scoped, authenticated RPCs after their transaction logic exists.
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. SCHEMA AND DEFAULT PRIVILEGES
-- ------------------------------------------------------------

REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated;

REVOKE ALL ON SCHEMA public FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA public TO authenticated, service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA private
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA private
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role;

-- ------------------------------------------------------------
-- 2. PRIVATE AUTHORIZATION HELPERS
-- ------------------------------------------------------------
-- SECURITY DEFINER is used only to read profiles without recursively
-- invoking the profiles RLS policy. The functions expose booleans only,
-- use a fixed empty search_path, and are executable only by authenticated.

CREATE OR REPLACE FUNCTION private.current_app_user_is_active()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    WHERE p.id = (SELECT auth.uid())
      AND p.is_active IS TRUE
  );
$$;

CREATE OR REPLACE FUNCTION private.current_app_user_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS p
    WHERE p.id = (SELECT auth.uid())
      AND p.is_active IS TRUE
      AND p.role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION private.current_app_user_is_active()
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.current_app_user_is_admin()
  FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION private.current_app_user_is_active()
  TO authenticated;
GRANT EXECUTE ON FUNCTION private.current_app_user_is_admin()
  TO authenticated;

-- ------------------------------------------------------------
-- 3. EXPLICIT READ GRANTS
-- ------------------------------------------------------------
-- No INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, or TRIGGER grants
-- are given to anon/authenticated. Financial tables remain private.

GRANT SELECT ON TABLE
  public.profiles,
  public.product_categories,
  public.units,
  public.products,
  public.product_unit_conversions,
  public.vehicles,
  public.drivers,
  public.salespeople,
  public.vehicle_driver_assignments,
  public.stock_locations,
  public.suppliers,
  public.goods_receipts,
  public.goods_receipt_items,
  public.stock_transfers,
  public.stock_transfer_items,
  public.stock_returns,
  public.stock_return_items,
  public.inventory_movements
TO authenticated;

GRANT ALL ON TABLE
  public.profiles,
  public.product_categories,
  public.units,
  public.products,
  public.product_unit_conversions,
  public.vehicles,
  public.drivers,
  public.salespeople,
  public.vehicle_driver_assignments,
  public.stock_locations,
  public.suppliers,
  public.goods_receipts,
  public.goods_receipt_items,
  public.stock_transfers,
  public.stock_transfer_items,
  public.stock_returns,
  public.stock_return_items,
  public.inventory_movements
TO service_role;

-- ------------------------------------------------------------
-- 4. RLS POLICIES
-- ------------------------------------------------------------

DROP POLICY IF EXISTS profiles_read_self_or_admin ON public.profiles;
CREATE POLICY profiles_read_self_or_admin
ON public.profiles
FOR SELECT
TO authenticated
USING (
  (
    id = (SELECT auth.uid())
    AND (SELECT private.current_app_user_is_active())
  )
  OR (SELECT private.current_app_user_is_admin())
);

DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'product_categories',
    'units',
    'products',
    'product_unit_conversions',
    'vehicles',
    'drivers',
    'salespeople',
    'vehicle_driver_assignments',
    'stock_locations',
    'suppliers',
    'goods_receipts',
    'goods_receipt_items',
    'stock_transfers',
    'stock_transfer_items',
    'stock_returns',
    'stock_return_items',
    'inventory_movements'
  ]
  LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON public.%I',
      table_name || '_read_active_app_users',
      table_name
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING ((SELECT private.current_app_user_is_active()))',
      table_name || '_read_active_app_users',
      table_name
    );
  END LOOP;
END;
$$;

-- ------------------------------------------------------------
-- 5. DEFENSE-IN-DEPTH: KEEP ALL PRIVATE TABLES CLOSED
-- ------------------------------------------------------------

GRANT USAGE ON SCHEMA private TO service_role;

REVOKE ALL ON TABLE
  private.product_sale_prices,
  private.goods_receipt_item_costs,
  private.sales,
  private.sale_items,
  private.inventory_cost_balances,
  private.inventory_cost_movements,
  private.audit_logs
FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE
  private.product_sale_prices,
  private.goods_receipt_item_costs,
  private.sales,
  private.sale_items,
  private.inventory_cost_balances,
  private.inventory_cost_movements,
  private.audit_logs
TO service_role;

ALTER TABLE private.product_sale_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.goods_receipt_item_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.inventory_cost_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.inventory_cost_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.audit_logs ENABLE ROW LEVEL SECURITY;

COMMIT;
