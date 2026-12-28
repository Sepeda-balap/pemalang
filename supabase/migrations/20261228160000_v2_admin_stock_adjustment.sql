-- V2: Controlled Admin stock adjustment with moving-average cost reconciliation.
BEGIN;

CREATE OR REPLACE FUNCTION public.rpc_admin_adjust_stock(
  p_adjustment_no text,
  p_adjustment_date date,
  p_location_id uuid,
  p_items jsonb,
  p_reason text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid;
  v_adjustment_id uuid := gen_random_uuid();
  v_item jsonb;
  v_item_id uuid;
  v_product_id uuid;
  v_unit_id uuid;
  v_condition text;
  v_direction text;
  v_pool text;
  v_movement_type text;
  v_quantity numeric(20,6);
  v_factor numeric(20,6);
  v_base_quantity numeric(20,6);
  v_input_unit_cost numeric(20,6);
  v_unit_cost_base numeric(20,6);
  v_available numeric(20,6);
  v_pool_quantity numeric(20,6);
  v_pool_value numeric(20,2);
  v_average_before numeric(20,6);
  v_value_delta numeric(20,2);
  v_after_quantity numeric(20,6);
  v_after_value numeric(20,2);
  v_average_after numeric(20,6);
  v_seen text[] := ARRAY[]::text[];
  v_key text;
  v_location_type text;
  v_item_count integer := 0;
BEGIN
  v_actor := private.require_app_actor(true, p_adjustment_date);

  IF coalesce(length(trim(p_adjustment_no)), 0) < 3 THEN
    RAISE EXCEPTION 'Nomor penyesuaian wajib diisi minimal 3 karakter';
  END IF;
  IF p_adjustment_date IS NULL OR p_adjustment_date > (now() AT TIME ZONE 'Asia/Jakarta')::date THEN
    RAISE EXCEPTION 'Tanggal penyesuaian tidak valid';
  END IF;
  IF coalesce(length(trim(p_reason)), 0) < 5 THEN
    RAISE EXCEPTION 'Alasan penyesuaian wajib diisi minimal 5 karakter';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'Daftar barang penyesuaian harus berupa array';
  END IF;
  IF jsonb_array_length(p_items) < 1 OR jsonb_array_length(p_items) > 100 THEN
    RAISE EXCEPTION 'Daftar barang penyesuaian harus berisi 1 sampai 100 baris';
  END IF;

  SELECT location_type INTO v_location_type
  FROM public.stock_locations
  WHERE id = p_location_id AND is_active = true;
  IF NOT FOUND OR v_location_type NOT IN ('central_warehouse', 'vehicle', 'salesperson') THEN
    RAISE EXCEPTION 'Lokasi penyesuaian tidak valid atau tidak aktif';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('stock-adjustment:' || upper(trim(p_adjustment_no)), 0));
  IF EXISTS (
    SELECT 1
    FROM private.audit_logs
    WHERE action = 'stock.adjusted'
      AND after_data->>'adjustment_no' = upper(trim(p_adjustment_no))
  ) THEN
    RAISE EXCEPTION 'Nomor penyesuaian sudah pernah digunakan';
  END IF;

  FOR v_item IN
    SELECT value FROM jsonb_array_elements(p_items) WITH ORDINALITY AS items(value, ordinal)
    ORDER BY ordinal
  LOOP
    v_item_count := v_item_count + 1;
    v_product_id := (v_item->>'product_id')::uuid;
    v_unit_id := (v_item->>'unit_id')::uuid;
    v_quantity := (v_item->>'quantity')::numeric;
    v_condition := coalesce(v_item->>'condition', 'good');
    v_direction := coalesce(v_item->>'direction', 'increase');
    v_input_unit_cost := nullif(v_item->>'unit_cost', '')::numeric;
    v_item_id := gen_random_uuid();

    IF v_product_id IS NULL OR v_unit_id IS NULL OR v_quantity IS NULL OR v_quantity <= 0 THEN
      RAISE EXCEPTION 'Produk, satuan, dan jumlah positif wajib diisi';
    END IF;
    IF v_condition NOT IN ('good', 'damaged', 'reject', 'expired') THEN
      RAISE EXCEPTION 'Kondisi stok tidak valid';
    END IF;
    IF v_direction NOT IN ('increase', 'decrease') THEN
      RAISE EXCEPTION 'Arah penyesuaian tidak valid';
    END IF;

    v_key := v_product_id::text || ':' || v_unit_id::text || ':' || v_condition || ':' || v_direction;
    IF v_key = ANY(v_seen) THEN
      RAISE EXCEPTION 'Baris produk, satuan, kondisi, dan arah yang sama tidak boleh berulang';
    END IF;
    v_seen := array_append(v_seen, v_key);

    SELECT p.base_unit_id
    INTO v_unit_id
    FROM public.products p
    WHERE p.id = v_product_id AND p.is_active = true;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produk tidak ditemukan atau tidak aktif';
    END IF;

    -- Resolve conversion from the selected unit to the product base unit.
    v_unit_id := (v_item->>'unit_id')::uuid;
    IF v_unit_id = (SELECT base_unit_id FROM public.products WHERE id = v_product_id) THEN
      v_factor := 1;
    ELSE
      SELECT c.factor_to_base
      INTO v_factor
      FROM public.product_unit_conversions c
      WHERE c.product_id = v_product_id
        AND c.unit_id = v_unit_id
        AND c.is_active = true;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Konversi satuan produk tidak ditemukan atau tidak aktif';
      END IF;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.units u WHERE u.id = v_unit_id AND u.is_active = true) THEN
      RAISE EXCEPTION 'Satuan tidak ditemukan atau tidak aktif';
    END IF;
    v_base_quantity := round(v_quantity * v_factor, 6);
    IF v_base_quantity <= 0 THEN
      RAISE EXCEPTION 'Jumlah dalam satuan dasar tidak valid';
    END IF;

    PERFORM pg_advisory_xact_lock(
      hashtextextended(v_product_id::text || ':' || p_location_id::text || ':' || v_condition, 0)
    );

    SELECT coalesce(sum(im.quantity_delta_base), 0)
    INTO v_available
    FROM public.inventory_movements im
    WHERE im.product_id = v_product_id
      AND im.stock_location_id = p_location_id
      AND im.stock_condition = v_condition;

    IF v_direction = 'decrease' AND v_available < v_base_quantity THEN
      RAISE EXCEPTION 'Stok lokasi tidak mencukupi untuk penyesuaian %', v_product_id;
    END IF;

    INSERT INTO private.inventory_cost_balances(
      product_id, sellable_quantity_base, sellable_inventory_value, average_unit_cost,
      non_sellable_quantity_base, non_sellable_inventory_value, version, updated_at
    )
    VALUES(v_product_id, 0, 0, 0, 0, 0, 0, now())
    ON CONFLICT (product_id) DO NOTHING;

    SELECT
      CASE WHEN v_condition = 'good' THEN 'sellable' ELSE 'non_sellable' END,
      CASE WHEN v_condition = 'good' THEN sellable_quantity_base ELSE non_sellable_quantity_base END,
      CASE WHEN v_condition = 'good' THEN sellable_inventory_value ELSE non_sellable_inventory_value END,
      CASE
        WHEN v_condition = 'good' THEN average_unit_cost
        WHEN non_sellable_quantity_base > 0 THEN non_sellable_inventory_value / non_sellable_quantity_base
        ELSE average_unit_cost
      END
    INTO v_pool, v_pool_quantity, v_pool_value, v_average_before
    FROM private.inventory_cost_balances
    WHERE product_id = v_product_id
    FOR UPDATE;

    v_pool_quantity := coalesce(v_pool_quantity, 0);
    v_pool_value := coalesce(v_pool_value, 0);
    v_average_before := coalesce(v_average_before, 0);

    IF v_direction = 'increase' THEN
      v_unit_cost_base := CASE
        WHEN v_input_unit_cost IS NOT NULL THEN v_input_unit_cost / v_factor
        ELSE v_average_before
      END;
      IF v_unit_cost_base <= 0 THEN
        RAISE EXCEPTION 'Biaya per satuan dasar wajib diisi karena produk belum memiliki biaya rata-rata';
      END IF;
      v_value_delta := round(v_base_quantity * v_unit_cost_base, 2);
      v_after_quantity := v_pool_quantity + v_base_quantity;
      v_after_value := v_pool_value + v_value_delta;
      v_movement_type := 'adjustment_in';
    ELSE
      IF v_pool_quantity < v_base_quantity THEN
        RAISE EXCEPTION 'Saldo biaya persediaan tidak mencukupi untuk penyesuaian keluar';
      END IF;
      v_unit_cost_base := CASE WHEN v_pool_quantity > 0 THEN v_pool_value / v_pool_quantity ELSE 0 END;
      v_value_delta := round(v_base_quantity * v_unit_cost_base, 2);
      v_after_quantity := v_pool_quantity - v_base_quantity;
      v_after_value := greatest(0, v_pool_value - v_value_delta);
      v_movement_type := 'adjustment_out';
    END IF;

    v_average_after := CASE
      WHEN v_after_quantity = 0 THEN 0
      ELSE round(v_after_value / v_after_quantity, 6)
    END;

    IF v_pool = 'sellable' THEN
      UPDATE private.inventory_cost_balances
      SET sellable_quantity_base = v_after_quantity,
          sellable_inventory_value = v_after_value,
          average_unit_cost = v_average_after,
          version = version + 1,
          updated_at = now()
      WHERE product_id = v_product_id;
    ELSE
      UPDATE private.inventory_cost_balances
      SET non_sellable_quantity_base = v_after_quantity,
          non_sellable_inventory_value = v_after_value,
          version = version + 1,
          updated_at = now()
      WHERE product_id = v_product_id;
    END IF;

    INSERT INTO public.inventory_movements(
      id, product_id, stock_location_id, quantity_delta_base, stock_condition,
      movement_type, reference_type, reference_id, reference_line_id,
      occurred_at, recorded_by, notes
    )
    VALUES(
      v_item_id, v_product_id, p_location_id,
      CASE WHEN v_direction = 'increase' THEN v_base_quantity ELSE -v_base_quantity END,
      v_condition, v_movement_type, 'stock_adjustment', v_adjustment_id, v_item_id,
      (p_adjustment_date::timestamp AT TIME ZONE 'Asia/Jakarta'), v_actor,
      upper(trim(p_adjustment_no)) || ': ' || trim(p_reason)
    );

    INSERT INTO private.inventory_cost_movements(
      product_id, cost_pool, movement_type, reference_type, reference_id,
      reference_line_id, quantity_delta_base, value_delta,
      average_cost_before, average_cost_after, quantity_after, value_after, created_by
    )
    VALUES(
      v_product_id, v_pool, 'adjustment', 'stock_adjustment', v_adjustment_id,
      v_item_id,
      CASE WHEN v_direction = 'increase' THEN v_base_quantity ELSE -v_base_quantity END,
      CASE WHEN v_direction = 'increase' THEN v_value_delta ELSE -v_value_delta END,
      v_average_before, v_average_after, v_after_quantity, v_after_value, v_actor
    );
  END LOOP;

  PERFORM private.write_audit(
    v_actor,
    'stock.adjusted',
    'stock_adjustment',
    v_adjustment_id,
    jsonb_build_object(
      'adjustment_no', upper(trim(p_adjustment_no)),
      'adjustment_date', p_adjustment_date,
      'location_id', p_location_id,
      'item_count', v_item_count,
      'reason', trim(p_reason)
    )
  );

  RETURN v_adjustment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_adjust_stock(text,date,uuid,jsonb,text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_admin_adjust_stock(text,date,uuid,jsonb,text) TO authenticated;

COMMENT ON FUNCTION public.rpc_admin_adjust_stock(text,date,uuid,jsonb,text)
  IS 'Admin-only physical stock adjustment. Validates location balances and reconciles sellable/non-sellable moving-average inventory cost; all lines are auditable.';

COMMIT;
