-- ============================================================
-- WAREHOUSE OMZET V2
-- Migration 001: Foundation
-- PostgreSQL 17 / Supabase
-- ============================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS private;

REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------
-- 1. PROFILES
-- ------------------------------------------------------------

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (length(trim(display_name)) > 0),
  role text NOT NULL CHECK (role IN ('admin', 'warehouse')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- 2. PRODUCT MASTER
-- ------------------------------------------------------------

CREATE TABLE public.product_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (length(trim(name)) > 0),
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (length(trim(code)) > 0),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sku text NOT NULL UNIQUE CHECK (length(trim(sku)) > 0),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  category_id uuid REFERENCES public.product_categories(id) ON DELETE RESTRICT,
  base_unit_id uuid NOT NULL REFERENCES public.units(id) ON DELETE RESTRICT,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.product_unit_conversions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  unit_id uuid NOT NULL REFERENCES public.units(id) ON DELETE RESTRICT,
  factor_to_base numeric(20,6) NOT NULL CHECK (factor_to_base > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, unit_id)
);

-- ------------------------------------------------------------
-- 3. PRIVATE PRODUCT PRICES
-- ------------------------------------------------------------

CREATE TABLE private.product_sale_prices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  unit_id uuid NOT NULL REFERENCES public.units(id) ON DELETE RESTRICT,
  price numeric(20,2) NOT NULL CHECK (price >= 0),
  valid_from timestamptz NOT NULL,
  valid_until timestamptz,
  set_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (valid_until IS NULL OR valid_until > valid_from)
);

CREATE UNIQUE INDEX product_sale_prices_one_open_price
  ON private.product_sale_prices(product_id, unit_id)
  WHERE valid_until IS NULL;

CREATE INDEX product_sale_prices_history_idx
  ON private.product_sale_prices(product_id, unit_id, valid_from DESC);

-- ------------------------------------------------------------
-- 4. VEHICLES, DRIVERS, SALESPEOPLE
-- ------------------------------------------------------------

CREATE TABLE public.vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_code text NOT NULL UNIQUE,
  name text NOT NULL,
  license_plate text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.drivers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_code text UNIQUE,
  full_name text NOT NULL,
  phone text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.salespeople (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salesperson_code text UNIQUE,
  full_name text NOT NULL,
  phone text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.vehicle_driver_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id uuid NOT NULL REFERENCES public.vehicles(id) ON DELETE RESTRICT,
  driver_id uuid NOT NULL REFERENCES public.drivers(id) ON DELETE RESTRICT,
  assigned_from timestamptz NOT NULL,
  assigned_until timestamptz,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (assigned_until IS NULL OR assigned_until > assigned_from)
);

CREATE UNIQUE INDEX vehicle_one_active_driver
  ON public.vehicle_driver_assignments(vehicle_id)
  WHERE assigned_until IS NULL;

CREATE INDEX vehicle_driver_history_idx
  ON public.vehicle_driver_assignments(vehicle_id, assigned_from DESC);

CREATE INDEX driver_assignment_history_idx
  ON public.vehicle_driver_assignments(driver_id, assigned_from DESC);

-- ------------------------------------------------------------
-- 5. STOCK LOCATIONS
-- transfer_id FK is added after stock_transfers is created.
-- ------------------------------------------------------------

CREATE TABLE public.stock_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  location_type text NOT NULL CHECK (
    location_type IN (
      'central_warehouse',
      'vehicle',
      'salesperson',
      'in_transit'
    )
  ),
  name text NOT NULL,
  vehicle_id uuid REFERENCES public.vehicles(id) ON DELETE RESTRICT,
  salesperson_id uuid REFERENCES public.salespeople(id) ON DELETE RESTRICT,
  transfer_id uuid,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT stock_location_type_reference_check CHECK (
    (
      location_type = 'central_warehouse'
      AND vehicle_id IS NULL
      AND salesperson_id IS NULL
      AND transfer_id IS NULL
    )
    OR
    (
      location_type = 'vehicle'
      AND vehicle_id IS NOT NULL
      AND salesperson_id IS NULL
      AND transfer_id IS NULL
    )
    OR
    (
      location_type = 'salesperson'
      AND vehicle_id IS NULL
      AND salesperson_id IS NOT NULL
      AND transfer_id IS NULL
    )
    OR
    (
      location_type = 'in_transit'
      AND vehicle_id IS NULL
      AND salesperson_id IS NULL
      AND transfer_id IS NOT NULL
    )
  )
);

CREATE UNIQUE INDEX stock_locations_one_active_warehouse
  ON public.stock_locations(location_type)
  WHERE location_type = 'central_warehouse' AND is_active;

CREATE UNIQUE INDEX stock_locations_vehicle_unique
  ON public.stock_locations(vehicle_id)
  WHERE vehicle_id IS NOT NULL;

CREATE UNIQUE INDEX stock_locations_salesperson_unique
  ON public.stock_locations(salesperson_id)
  WHERE salesperson_id IS NOT NULL;

CREATE UNIQUE INDEX stock_locations_transfer_unique
  ON public.stock_locations(transfer_id)
  WHERE transfer_id IS NOT NULL;

-- ------------------------------------------------------------
-- 6. SUPPLIERS AND GOODS RECEIPTS
-- ------------------------------------------------------------

CREATE TABLE public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_code text UNIQUE,
  name text NOT NULL,
  phone text,
  address text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.goods_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_no text NOT NULL UNIQUE,
  supplier_id uuid REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  destination_location_id uuid NOT NULL
    REFERENCES public.stock_locations(id) ON DELETE RESTRICT,
  receipt_date date NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'pending_pricing', 'posted', 'cancelled')),
  notes text,
  recorded_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  posted_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  posted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX goods_receipts_date_idx
  ON public.goods_receipts(receipt_date DESC);

CREATE INDEX goods_receipts_status_idx
  ON public.goods_receipts(status);

CREATE TABLE public.goods_receipt_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id uuid NOT NULL
    REFERENCES public.goods_receipts(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  unit_id uuid NOT NULL REFERENCES public.units(id) ON DELETE RESTRICT,
  quantity numeric(20,6) NOT NULL CHECK (quantity > 0),
  conversion_factor_snapshot numeric(20,6) NOT NULL
    CHECK (conversion_factor_snapshot > 0),
  base_quantity numeric(20,6) NOT NULL CHECK (base_quantity > 0),
  condition text NOT NULL DEFAULT 'good'
    CHECK (condition IN ('good', 'damaged', 'reject', 'expired')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    abs(base_quantity - quantity * conversion_factor_snapshot) < 0.000001
  )
);

CREATE INDEX goods_receipt_items_receipt_idx
  ON public.goods_receipt_items(receipt_id);

CREATE INDEX goods_receipt_items_product_idx
  ON public.goods_receipt_items(product_id);

CREATE TABLE private.goods_receipt_item_costs (
  receipt_item_id uuid PRIMARY KEY
    REFERENCES public.goods_receipt_items(id) ON DELETE RESTRICT,
  purchase_unit_price numeric(20,2) NOT NULL CHECK (purchase_unit_price >= 0),
  purchase_base_unit_cost numeric(20,6) NOT NULL
    CHECK (purchase_base_unit_cost >= 0),
  line_purchase_cost numeric(20,2) NOT NULL CHECK (line_purchase_cost >= 0),
  default_sale_price numeric(20,2) CHECK (
    default_sale_price IS NULL OR default_sale_price >= 0
  ),
  priced_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  priced_at timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- 7. STOCK TRANSFERS
-- ------------------------------------------------------------

CREATE TABLE public.stock_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_no text NOT NULL UNIQUE,
  transfer_type text NOT NULL CHECK (
    transfer_type IN (
      'warehouse_to_vehicle',
      'warehouse_to_salesperson',
      'vehicle_to_vehicle'
    )
  ),
  source_location_id uuid NOT NULL
    REFERENCES public.stock_locations(id) ON DELETE RESTRICT,
  destination_location_id uuid NOT NULL
    REFERENCES public.stock_locations(id) ON DELETE RESTRICT,
  transit_location_id uuid UNIQUE
    REFERENCES public.stock_locations(id) ON DELETE RESTRICT,
  transfer_date date NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'dispatched', 'received', 'cancelled')),
  driver_id_snapshot uuid REFERENCES public.drivers(id) ON DELETE RESTRICT,
  notes text,
  recorded_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  dispatched_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  received_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  dispatched_at timestamptz,
  received_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (source_location_id <> destination_location_id)
);

ALTER TABLE public.stock_locations
  ADD CONSTRAINT stock_locations_transfer_fk
  FOREIGN KEY (transfer_id)
  REFERENCES public.stock_transfers(id)
  ON DELETE RESTRICT;

CREATE INDEX stock_transfers_date_idx
  ON public.stock_transfers(transfer_date DESC);

CREATE INDEX stock_transfers_status_idx
  ON public.stock_transfers(status);

CREATE INDEX stock_transfers_source_idx
  ON public.stock_transfers(source_location_id);

CREATE INDEX stock_transfers_destination_idx
  ON public.stock_transfers(destination_location_id);

CREATE TABLE public.stock_transfer_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_id uuid NOT NULL
    REFERENCES public.stock_transfers(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  unit_id uuid NOT NULL REFERENCES public.units(id) ON DELETE RESTRICT,
  quantity numeric(20,6) NOT NULL CHECK (quantity > 0),
  conversion_factor_snapshot numeric(20,6) NOT NULL
    CHECK (conversion_factor_snapshot > 0),
  base_quantity numeric(20,6) NOT NULL CHECK (base_quantity > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    abs(base_quantity - quantity * conversion_factor_snapshot) < 0.000001
  )
);

CREATE INDEX stock_transfer_items_transfer_idx
  ON public.stock_transfer_items(transfer_id);

CREATE INDEX stock_transfer_items_product_idx
  ON public.stock_transfer_items(product_id);

-- ------------------------------------------------------------
-- 8. STOCK RETURNS
-- ------------------------------------------------------------

CREATE TABLE public.stock_returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  return_no text NOT NULL UNIQUE,
  source_location_id uuid NOT NULL
    REFERENCES public.stock_locations(id) ON DELETE RESTRICT,
  destination_location_id uuid NOT NULL
    REFERENCES public.stock_locations(id) ON DELETE RESTRICT,
  return_date date NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'posted', 'cancelled')),
  notes text,
  recorded_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  posted_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  posted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (source_location_id <> destination_location_id)
);

CREATE INDEX stock_returns_date_idx
  ON public.stock_returns(return_date DESC);

CREATE INDEX stock_returns_status_idx
  ON public.stock_returns(status);

CREATE TABLE public.stock_return_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  return_id uuid NOT NULL
    REFERENCES public.stock_returns(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  unit_id uuid NOT NULL REFERENCES public.units(id) ON DELETE RESTRICT,
  quantity numeric(20,6) NOT NULL CHECK (quantity > 0),
  conversion_factor_snapshot numeric(20,6) NOT NULL
    CHECK (conversion_factor_snapshot > 0),
  base_quantity numeric(20,6) NOT NULL CHECK (base_quantity > 0),
  condition text NOT NULL
    CHECK (condition IN ('good', 'damaged', 'reject', 'expired')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    abs(base_quantity - quantity * conversion_factor_snapshot) < 0.000001
  )
);

CREATE INDEX stock_return_items_return_idx
  ON public.stock_return_items(return_id);

CREATE INDEX stock_return_items_product_idx
  ON public.stock_return_items(product_id);

-- ------------------------------------------------------------
-- 9. PRIVATE SALES
-- ------------------------------------------------------------

CREATE TABLE private.sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_no text NOT NULL UNIQUE,
  sale_date date NOT NULL,
  salesperson_id uuid NOT NULL
    REFERENCES public.salespeople(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'posted', 'cancelled')),
  notes text,
  recorded_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  posted_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  posted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sales_date_idx ON private.sales(sale_date DESC);
CREATE INDEX sales_salesperson_idx ON private.sales(salesperson_id);
CREATE INDEX sales_status_idx ON private.sales(status);

CREATE TABLE private.sale_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES private.sales(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  source_location_id uuid NOT NULL
    REFERENCES public.stock_locations(id) ON DELETE RESTRICT,
  unit_id uuid NOT NULL REFERENCES public.units(id) ON DELETE RESTRICT,
  quantity numeric(20,6) NOT NULL CHECK (quantity > 0),
  conversion_factor_snapshot numeric(20,6) NOT NULL
    CHECK (conversion_factor_snapshot > 0),
  base_quantity numeric(20,6) NOT NULL CHECK (base_quantity > 0),
  sale_unit_price_snapshot numeric(20,2) NOT NULL
    CHECK (sale_unit_price_snapshot >= 0),
  gross_amount numeric(20,2) NOT NULL CHECK (gross_amount >= 0),
  discount_amount numeric(20,2) NOT NULL DEFAULT 0
    CHECK (discount_amount >= 0),
  net_amount numeric(20,2) NOT NULL CHECK (net_amount >= 0),
  average_cost_snapshot numeric(20,6) NOT NULL
    CHECK (average_cost_snapshot >= 0),
  cogs_amount numeric(20,2) NOT NULL CHECK (cogs_amount >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),

  CHECK (
    abs(base_quantity - quantity * conversion_factor_snapshot) < 0.000001
  ),
  CHECK (
    gross_amount = round(quantity * sale_unit_price_snapshot, 2)
  ),
  CHECK (discount_amount <= gross_amount),
  CHECK (net_amount = gross_amount - discount_amount),
  CHECK (
    cogs_amount = round(base_quantity * average_cost_snapshot, 2)
  )
);

CREATE INDEX sale_items_sale_idx ON private.sale_items(sale_id);
CREATE INDEX sale_items_product_idx ON private.sale_items(product_id);
CREATE INDEX sale_items_source_idx ON private.sale_items(source_location_id);

-- ------------------------------------------------------------
-- 10. INVENTORY LEDGER
-- ------------------------------------------------------------

CREATE TABLE public.inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  stock_location_id uuid NOT NULL
    REFERENCES public.stock_locations(id) ON DELETE RESTRICT,
  quantity_delta_base numeric(20,6) NOT NULL
    CHECK (quantity_delta_base <> 0),
  stock_condition text NOT NULL
    CHECK (stock_condition IN ('good', 'damaged', 'reject', 'expired')),
  movement_type text NOT NULL CHECK (
    movement_type IN (
      'receipt',
      'transfer_out',
      'transfer_in',
      'sale',
      'return_out',
      'return_in',
      'adjustment_in',
      'adjustment_out',
      'writeoff',
      'reversal'
    )
  ),
  reference_type text NOT NULL,
  reference_id uuid NOT NULL,
  reference_line_id uuid,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  recorded_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reversal_of_id uuid REFERENCES public.inventory_movements(id) ON DELETE RESTRICT,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX inventory_movements_balance_idx
  ON public.inventory_movements(
    product_id, stock_location_id, stock_condition, occurred_at
  );

CREATE INDEX inventory_movements_reference_idx
  ON public.inventory_movements(reference_type, reference_id);

CREATE INDEX inventory_movements_actor_idx
  ON public.inventory_movements(recorded_by, created_at DESC);

CREATE INDEX inventory_movements_product_location_idx
  ON public.inventory_movements(product_id, stock_location_id);

-- ------------------------------------------------------------
-- 11. PRIVATE COST LEDGER
-- ------------------------------------------------------------

CREATE TABLE private.inventory_cost_balances (
  product_id uuid PRIMARY KEY
    REFERENCES public.products(id) ON DELETE RESTRICT,
  sellable_quantity_base numeric(20,6) NOT NULL DEFAULT 0
    CHECK (sellable_quantity_base >= 0),
  sellable_inventory_value numeric(20,2) NOT NULL DEFAULT 0
    CHECK (sellable_inventory_value >= 0),
  average_unit_cost numeric(20,6) NOT NULL DEFAULT 0
    CHECK (average_unit_cost >= 0),
  non_sellable_quantity_base numeric(20,6) NOT NULL DEFAULT 0
    CHECK (non_sellable_quantity_base >= 0),
  non_sellable_inventory_value numeric(20,2) NOT NULL DEFAULT 0
    CHECK (non_sellable_inventory_value >= 0),
  version bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE private.inventory_cost_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL
    REFERENCES public.products(id) ON DELETE RESTRICT,
  cost_pool text NOT NULL
    CHECK (cost_pool IN ('sellable', 'non_sellable')),
  movement_type text NOT NULL CHECK (
    movement_type IN (
      'receipt',
      'sale_cogs',
      'condition_reclassification',
      'writeoff',
      'opening_balance',
      'reversal',
      'adjustment'
    )
  ),
  reference_type text NOT NULL,
  reference_id uuid NOT NULL,
  reference_line_id uuid,
  quantity_delta_base numeric(20,6) NOT NULL,
  value_delta numeric(20,2) NOT NULL,
  average_cost_before numeric(20,6) NOT NULL
    CHECK (average_cost_before >= 0),
  average_cost_after numeric(20,6) NOT NULL
    CHECK (average_cost_after >= 0),
  quantity_after numeric(20,6) NOT NULL CHECK (quantity_after >= 0),
  value_after numeric(20,2) NOT NULL CHECK (value_after >= 0),
  created_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX inventory_cost_movements_product_idx
  ON private.inventory_cost_movements(product_id, created_at);

CREATE INDEX inventory_cost_movements_reference_idx
  ON private.inventory_cost_movements(reference_type, reference_id);

-- ------------------------------------------------------------
-- 12. PRIVATE AUDIT LOG
-- ------------------------------------------------------------

CREATE TABLE private.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_profile_id uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  before_data jsonb,
  after_data jsonb,
  reason text,
  request_id uuid,
  ip_address inet,
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX audit_logs_entity_idx
  ON private.audit_logs(entity_type, entity_id, occurred_at DESC);

CREATE INDEX audit_logs_actor_idx
  ON private.audit_logs(actor_profile_id, occurred_at DESC);

-- ------------------------------------------------------------
-- 13. UPDATED_AT TRIGGER
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.set_updated_at() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER product_categories_updated_at
  BEFORE UPDATE ON public.product_categories
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER product_unit_conversions_updated_at
  BEFORE UPDATE ON public.product_unit_conversions
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER vehicles_updated_at
  BEFORE UPDATE ON public.vehicles
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER drivers_updated_at
  BEFORE UPDATE ON public.drivers
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER salespeople_updated_at
  BEFORE UPDATE ON public.salespeople
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER stock_locations_updated_at
  BEFORE UPDATE ON public.stock_locations
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER suppliers_updated_at
  BEFORE UPDATE ON public.suppliers
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER goods_receipts_updated_at
  BEFORE UPDATE ON public.goods_receipts
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER stock_transfers_updated_at
  BEFORE UPDATE ON public.stock_transfers
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER stock_returns_updated_at
  BEFORE UPDATE ON public.stock_returns
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER sales_updated_at
  BEFORE UPDATE ON private.sales
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- ------------------------------------------------------------
-- 14. BASE SECURITY: NO DIRECT CLIENT ACCESS YET
-- RLS policies and selective grants are Migration 002.
-- ------------------------------------------------------------

DO $$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT schemaname, tablename
    FROM pg_tables
    WHERE schemaname IN ('public', 'private')
      AND tablename <> 'schema_migrations'
  LOOP
    EXECUTE format(
      'ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY',
      t.schemaname,
      t.tablename
    );
    EXECUTE format(
      'REVOKE ALL ON TABLE %I.%I FROM PUBLIC, anon, authenticated',
      t.schemaname,
      t.tablename
    );
  END LOOP;
END;
$$;

COMMIT;
