BEGIN;

CREATE TABLE public.stock_opening_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  opening_no text NOT NULL UNIQUE CHECK (length(trim(opening_no)) > 0),
  opening_date date NOT NULL,
  status text NOT NULL DEFAULT 'posted' CHECK (status IN ('posted', 'cancelled')),
  notes text,
  recorded_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  posted_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  posted_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_opening_batches_date_idx ON public.stock_opening_batches(opening_date DESC);

CREATE TABLE public.stock_opening_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  opening_id uuid NOT NULL REFERENCES public.stock_opening_batches(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  unit_id uuid NOT NULL REFERENCES public.units(id) ON DELETE RESTRICT,
  quantity numeric(20,6) NOT NULL CHECK (quantity > 0),
  conversion_factor_snapshot numeric(20,6) NOT NULL CHECK (conversion_factor_snapshot > 0),
  base_quantity numeric(20,6) NOT NULL CHECK (base_quantity > 0),
  condition text NOT NULL DEFAULT 'good' CHECK (condition IN ('good', 'damaged', 'reject', 'expired')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (abs(base_quantity - quantity * conversion_factor_snapshot) < 0.000001)
);
CREATE INDEX stock_opening_items_batch_idx ON public.stock_opening_items(opening_id);
CREATE INDEX stock_opening_items_product_idx ON public.stock_opening_items(product_id);

CREATE TABLE private.stock_opening_item_costs (
  opening_item_id uuid PRIMARY KEY REFERENCES public.stock_opening_items(id) ON DELETE RESTRICT,
  purchase_unit_price numeric(20,2) NOT NULL CHECK (purchase_unit_price >= 0),
  purchase_base_unit_cost numeric(20,6) NOT NULL CHECK (purchase_base_unit_cost >= 0),
  line_purchase_cost numeric(20,2) NOT NULL CHECK (line_purchase_cost >= 0),
  sale_unit_price numeric(20,2) NOT NULL CHECK (sale_unit_price >= 0),
  priced_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  priced_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.inventory_movements
  DROP CONSTRAINT IF EXISTS inventory_movements_movement_type_check;
ALTER TABLE public.inventory_movements
  ADD CONSTRAINT inventory_movements_movement_type_check CHECK (movement_type IN (
    'receipt', 'opening_balance', 'transfer_out', 'transfer_in', 'sale',
    'return_out', 'return_in', 'adjustment_in', 'adjustment_out', 'writeoff', 'reversal'
  ));

ALTER TABLE public.stock_opening_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_opening_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.stock_opening_item_costs ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.stock_opening_batches, public.stock_opening_items TO authenticated;
GRANT ALL ON TABLE public.stock_opening_batches, public.stock_opening_items TO service_role;
GRANT ALL ON TABLE private.stock_opening_item_costs TO service_role;
CREATE POLICY stock_opening_batches_read_active_users ON public.stock_opening_batches
  FOR SELECT TO authenticated USING ((SELECT private.current_app_user_is_active()));
CREATE POLICY stock_opening_items_read_active_users ON public.stock_opening_items
  FOR SELECT TO authenticated USING ((SELECT private.current_app_user_is_active()));

CREATE OR REPLACE FUNCTION public.rpc_admin_post_opening_stock(
  p_opening_no text, p_opening_date date, p_items jsonb, p_notes text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_actor uuid;
  v_opening_id uuid;
  v_item jsonb;
  v_product_id uuid;
  v_unit_id uuid;
  v_quantity numeric(20,6);
  v_factor numeric(20,6);
  v_base_quantity numeric(20,6);
  v_purchase_price numeric(20,2);
  v_sale_price numeric(20,2);
  v_condition text;
  v_pool text;
  v_cost_quantity numeric(20,6);
  v_cost_value numeric(20,2);
  v_average_before numeric(20,6);
  v_after_quantity numeric(20,6);
  v_after_value numeric(20,2);
  v_average_after numeric(20,6);
  v_line_id uuid;
  v_warehouse_id uuid;
BEGIN
  v_actor := private.require_app_actor(true, NULL);
  IF coalesce(length(trim(p_opening_no)), 0) = 0 THEN RAISE EXCEPTION 'Nomor stok awal wajib diisi'; END IF;
  IF p_opening_date IS NULL OR p_opening_date > (now() AT TIME ZONE 'Asia/Jakarta')::date THEN
    RAISE EXCEPTION 'Tanggal stok awal tidak valid';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Minimal satu barang stok awal harus dicatat';
  END IF;
  SELECT id INTO v_warehouse_id FROM public.stock_locations
  WHERE location_type = 'central_warehouse' AND is_active FOR UPDATE;
  IF v_warehouse_id IS NULL THEN RAISE EXCEPTION 'Gudang pusat aktif belum dibuat'; END IF;

  INSERT INTO public.stock_opening_batches(opening_no, opening_date, status, notes, recorded_by, posted_by)
  VALUES(trim(p_opening_no), p_opening_date, 'posted', p_notes, v_actor, v_actor)
  RETURNING id INTO v_opening_id;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) ORDER BY value->>'product_id' LOOP
    IF jsonb_typeof(v_item) IS DISTINCT FROM 'object'
       OR nullif(v_item->>'product_id', '') IS NULL
       OR nullif(v_item->>'unit_id', '') IS NULL
       OR nullif(v_item->>'quantity', '') IS NULL
       OR nullif(v_item->>'purchase_unit_price', '') IS NULL
       OR nullif(v_item->>'sale_unit_price', '') IS NULL THEN
      RAISE EXCEPTION 'Item stok awal memerlukan barang, satuan, jumlah, harga beli, dan harga jual';
    END IF;
    v_product_id := (v_item->>'product_id')::uuid;
    v_unit_id := (v_item->>'unit_id')::uuid;
    v_quantity := (v_item->>'quantity')::numeric;
    v_purchase_price := (v_item->>'purchase_unit_price')::numeric;
    v_sale_price := (v_item->>'sale_unit_price')::numeric;
    v_condition := coalesce(v_item->>'condition', 'good');
    IF v_quantity <= 0 OR v_purchase_price < 0 OR v_sale_price < 0 THEN
      RAISE EXCEPTION 'Jumlah harus lebih dari nol dan harga tidak boleh negatif';
    END IF;
    IF v_condition NOT IN ('good', 'damaged', 'reject', 'expired') THEN RAISE EXCEPTION 'Kondisi stok awal tidak valid'; END IF;
    IF EXISTS (SELECT 1 FROM public.stock_opening_items oi JOIN public.stock_opening_batches ob ON ob.id = oi.opening_id WHERE ob.id = v_opening_id AND oi.product_id = v_product_id AND oi.unit_id = v_unit_id) THEN
      RAISE EXCEPTION 'Barang/satuan duplikat; gabungkan jumlahnya';
    END IF;
    SELECT CASE WHEN p.base_unit_id = v_unit_id THEN 1::numeric(20,6) ELSE c.factor_to_base END
    INTO v_factor
    FROM public.products p
    LEFT JOIN public.product_unit_conversions c ON c.product_id = p.id AND c.unit_id = v_unit_id AND c.is_active
    WHERE p.id = v_product_id AND p.is_active AND (p.base_unit_id = v_unit_id OR c.id IS NOT NULL);
    IF v_factor IS NULL THEN RAISE EXCEPTION 'Barang tidak aktif atau konversi satuan tidak ditemukan'; END IF;
    v_base_quantity := v_quantity * v_factor;
    PERFORM pg_advisory_xact_lock(hashtextextended(v_product_id::text || ':opening:good', 0));
    INSERT INTO private.inventory_cost_balances(product_id) VALUES(v_product_id) ON CONFLICT DO NOTHING;
    SELECT sellable_quantity_base, sellable_inventory_value, average_unit_cost
    INTO v_cost_quantity, v_cost_value, v_average_before
    FROM private.inventory_cost_balances WHERE product_id = v_product_id FOR UPDATE;
    IF v_condition = 'good' THEN
      v_pool := 'sellable';
      v_after_quantity := v_cost_quantity + v_base_quantity;
      v_after_value := v_cost_value + round(v_quantity * v_purchase_price, 2);
      v_average_after := round(v_after_value / v_after_quantity, 6);
      UPDATE private.inventory_cost_balances
      SET sellable_quantity_base = v_after_quantity, sellable_inventory_value = v_after_value,
          average_unit_cost = v_average_after, version = version + 1, updated_at = now()
      WHERE product_id = v_product_id;
    ELSE
      v_pool := 'non_sellable';
      SELECT non_sellable_quantity_base, non_sellable_inventory_value
      INTO v_cost_quantity, v_cost_value
      FROM private.inventory_cost_balances WHERE product_id = v_product_id;
      v_after_quantity := v_cost_quantity + v_base_quantity;
      v_after_value := v_cost_value + round(v_quantity * v_purchase_price, 2);
      v_average_after := v_average_before;
      UPDATE private.inventory_cost_balances
      SET non_sellable_quantity_base = v_after_quantity, non_sellable_inventory_value = v_after_value,
          version = version + 1, updated_at = now()
      WHERE product_id = v_product_id;
    END IF;

    INSERT INTO public.stock_opening_items(opening_id, product_id, unit_id, quantity, conversion_factor_snapshot, base_quantity, condition, notes)
    VALUES(v_opening_id, v_product_id, v_unit_id, v_quantity, v_factor, v_base_quantity, v_condition, v_item->>'notes')
    RETURNING id INTO v_line_id;
    INSERT INTO private.stock_opening_item_costs(opening_item_id, purchase_unit_price, purchase_base_unit_cost, line_purchase_cost, sale_unit_price, priced_by)
    VALUES(v_line_id, v_purchase_price, round(v_purchase_price / v_factor, 6), round(v_quantity * v_purchase_price, 2), v_sale_price, v_actor);
    UPDATE private.product_sale_prices SET valid_until = now()
    WHERE product_id = v_product_id AND unit_id = v_unit_id AND valid_until IS NULL;
    INSERT INTO private.product_sale_prices(product_id, unit_id, price, valid_from, set_by)
    VALUES(v_product_id, v_unit_id, v_sale_price, now(), v_actor);
    INSERT INTO public.inventory_movements(product_id, stock_location_id, quantity_delta_base, stock_condition, movement_type, reference_type, reference_id, reference_line_id, occurred_at, recorded_by, notes)
    VALUES(v_product_id, v_warehouse_id, v_base_quantity, v_condition, 'opening_balance', 'stock_opening', v_opening_id, v_line_id, (p_opening_date::timestamp AT TIME ZONE 'Asia/Jakarta'), v_actor, v_item->>'notes');
    INSERT INTO private.inventory_cost_movements(product_id, cost_pool, movement_type, reference_type, reference_id, reference_line_id, quantity_delta_base, value_delta, average_cost_before, average_cost_after, quantity_after, value_after, created_by)
    VALUES(v_product_id, v_pool, 'opening_balance', 'stock_opening', v_opening_id, v_line_id, v_base_quantity, round(v_quantity * v_purchase_price, 2), v_average_before, v_average_after, v_after_quantity, v_after_value, v_actor);
  END LOOP;
  PERFORM private.write_audit(v_actor, 'stock_opening.posted', 'stock_opening', v_opening_id,
    jsonb_build_object('opening_no', trim(p_opening_no), 'opening_date', p_opening_date, 'item_count', jsonb_array_length(p_items)));
  RETURN v_opening_id;
END
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_post_opening_stock(text,date,jsonb,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_admin_post_opening_stock(text,date,jsonb,text) TO authenticated;
COMMENT ON FUNCTION public.rpc_admin_post_opening_stock(text,date,jsonb,text)
  IS 'Admin-only initial stock posting. Sets purchase/sale prices and moving-average cost while writing opening inventory ledger movements atomically.';

COMMIT;