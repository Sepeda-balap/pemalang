-- V2: Allow one SKU to be returned in multiple condition buckets in one return.
BEGIN;

CREATE OR REPLACE FUNCTION private.rpc_create_stock_return_impl(
  p_return_no text,
  p_source_location_id uuid,
  p_destination_location_id uuid,
  p_return_date date,
  p_items jsonb,
  p_notes text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid;
  v_return_id uuid;
  v_item jsonb;
  v_product_id uuid;
  v_unit_id uuid;
  v_quantity numeric(20,6);
  v_factor numeric(20,6);
  v_base_quantity numeric(20,6);
  v_available numeric(20,6);
  v_source_type text;
  v_destination_type text;
  v_condition text;
  v_cost_quantity numeric(20,6);
  v_cost_value numeric(20,2);
  v_average_cost numeric(20,6);
  v_reclass_value numeric(20,2);
  v_after_sellable_quantity numeric(20,6);
  v_after_sellable_value numeric(20,2);
  v_after_non_sellable_quantity numeric(20,6);
  v_after_non_sellable_value numeric(20,2);
  v_line_id uuid;
BEGIN
  v_actor := private.require_app_actor(false, p_return_date);

  IF coalesce(length(trim(p_return_no)), 0) = 0 THEN
    RAISE EXCEPTION 'Nomor retur wajib diisi';
  END IF;
  IF p_return_date IS NULL OR p_return_date > (now() AT TIME ZONE 'Asia/Jakarta')::date THEN
    RAISE EXCEPTION 'Tanggal retur tidak valid';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Minimal satu barang harus dicatat';
  END IF;

  SELECT location_type INTO v_source_type
  FROM public.stock_locations
  WHERE id = p_source_location_id AND is_active IS TRUE;

  SELECT location_type INTO v_destination_type
  FROM public.stock_locations
  WHERE id = p_destination_location_id AND is_active IS TRUE;

  IF v_source_type IS NULL OR v_source_type NOT IN ('vehicle', 'salesperson')
     OR v_destination_type IS DISTINCT FROM 'central_warehouse' THEN
    RAISE EXCEPTION 'Retur stok harus berasal dari kendaraan/lokasi sales dan kembali ke gudang pusat';
  END IF;

  INSERT INTO public.stock_returns(
    return_no, source_location_id, destination_location_id,
    return_date, status, notes, recorded_by
  )
  VALUES(
    trim(p_return_no), p_source_location_id, p_destination_location_id,
    p_return_date, 'draft', p_notes, v_actor
  )
  RETURNING id INTO v_return_id;

  FOR v_item IN
    SELECT value
    FROM jsonb_array_elements(p_items)
    ORDER BY value->>'product_id', value->>'condition'
  LOOP
    IF jsonb_typeof(v_item) IS DISTINCT FROM 'object'
       OR nullif(v_item->>'product_id', '') IS NULL
       OR nullif(v_item->>'unit_id', '') IS NULL
       OR nullif(v_item->>'quantity', '') IS NULL
       OR nullif(v_item->>'condition', '') IS NULL THEN
      RAISE EXCEPTION 'Setiap item retur memerlukan barang, satuan, jumlah, dan kondisi';
    END IF;

    v_product_id := (v_item->>'product_id')::uuid;
    v_unit_id := (v_item->>'unit_id')::uuid;
    v_quantity := (v_item->>'quantity')::numeric;
    v_condition := v_item->>'condition';

    IF v_quantity IS NULL OR v_quantity <= 0 THEN
      RAISE EXCEPTION 'Jumlah retur harus lebih dari nol';
    END IF;
    IF v_condition NOT IN ('good', 'damaged', 'reject', 'expired') THEN
      RAISE EXCEPTION 'Kondisi barang retur tidak valid';
    END IF;
    IF EXISTS (
      SELECT 1
      FROM public.stock_return_items ri
      WHERE ri.return_id = v_return_id
        AND ri.product_id = v_product_id
        AND ri.unit_id = v_unit_id
        AND ri.condition = v_condition
    ) THEN
      RAISE EXCEPTION 'Barang duplikat pada retur; gabungkan jumlahnya';
    END IF;

    SELECT CASE
      WHEN p.base_unit_id = v_unit_id THEN 1::numeric(20,6)
      ELSE c.factor_to_base
    END
    INTO v_factor
    FROM public.products p
    LEFT JOIN public.product_unit_conversions c
      ON c.product_id = p.id
     AND c.unit_id = v_unit_id
     AND c.is_active IS TRUE
    WHERE p.id = v_product_id
      AND p.is_active IS TRUE
      AND (p.base_unit_id = v_unit_id OR c.id IS NOT NULL);

    IF v_factor IS NULL THEN
      RAISE EXCEPTION 'Barang tidak aktif atau konversi satuan tidak ditemukan';
    END IF;

    v_base_quantity := v_quantity * v_factor;

    PERFORM pg_advisory_xact_lock(
      hashtextextended(v_product_id::text || ':' || p_source_location_id::text || ':good', 0)
    );

    SELECT coalesce(sum(quantity_delta_base), 0)
    INTO v_available
    FROM public.inventory_movements
    WHERE product_id = v_product_id
      AND stock_location_id = p_source_location_id
      AND stock_condition = 'good';

    IF v_available < v_base_quantity THEN
      RAISE EXCEPTION 'Stok baik di lokasi asal tidak cukup untuk barang %', v_product_id;
    END IF;

    INSERT INTO public.stock_return_items(
      return_id, product_id, unit_id, quantity,
      conversion_factor_snapshot, base_quantity, condition, notes
    )
    VALUES(
      v_return_id, v_product_id, v_unit_id, v_quantity,
      v_factor, v_base_quantity, v_condition, v_item->>'notes'
    )
    RETURNING id INTO v_line_id;

    INSERT INTO public.inventory_movements(
      product_id, stock_location_id, quantity_delta_base, stock_condition,
      movement_type, reference_type, reference_id, reference_line_id, recorded_by
    )
    VALUES
      (v_product_id, p_source_location_id, -v_base_quantity, 'good',
       'return_out', 'stock_return', v_return_id, v_line_id, v_actor),
      (v_product_id, p_destination_location_id, v_base_quantity, v_condition,
       'return_in', 'stock_return', v_return_id, v_line_id, v_actor);

    IF v_condition <> 'good' THEN
      SELECT sellable_quantity_base, sellable_inventory_value, average_unit_cost,
             non_sellable_quantity_base, non_sellable_inventory_value
      INTO v_cost_quantity, v_cost_value, v_average_cost,
           v_after_non_sellable_quantity, v_after_non_sellable_value
      FROM private.inventory_cost_balances
      WHERE product_id = v_product_id
      FOR UPDATE;

      IF NOT FOUND OR v_cost_quantity < v_base_quantity THEN
        RAISE EXCEPTION 'Saldo HPP barang % tidak mencukupi untuk klasifikasi kondisi', v_product_id;
      END IF;

      v_reclass_value := round(v_base_quantity * v_average_cost, 2);
      v_after_sellable_quantity := v_cost_quantity - v_base_quantity;
      v_after_sellable_value := greatest(0, v_cost_value - v_reclass_value);
      v_after_non_sellable_quantity := v_after_non_sellable_quantity + v_base_quantity;
      v_after_non_sellable_value := v_after_non_sellable_value + v_reclass_value;

      UPDATE private.inventory_cost_balances
      SET sellable_quantity_base = v_after_sellable_quantity,
          sellable_inventory_value = v_after_sellable_value,
          average_unit_cost = CASE
            WHEN v_after_sellable_quantity = 0 THEN 0
            ELSE average_unit_cost
          END,
          non_sellable_quantity_base = v_after_non_sellable_quantity,
          non_sellable_inventory_value = v_after_non_sellable_value,
          version = version + 1,
          updated_at = now()
      WHERE product_id = v_product_id;

      INSERT INTO private.inventory_cost_movements(
        product_id, cost_pool, movement_type, reference_type, reference_id,
        reference_line_id, quantity_delta_base, value_delta,
        average_cost_before, average_cost_after,
        quantity_after, value_after, created_by
      )
      VALUES
        (v_product_id, 'sellable', 'condition_reclassification', 'stock_return',
         v_return_id, v_line_id, -v_base_quantity, -v_reclass_value,
         v_average_cost,
         CASE WHEN v_after_sellable_quantity = 0 THEN 0 ELSE v_average_cost END,
         v_after_sellable_quantity, v_after_sellable_value, v_actor),
        (v_product_id, 'non_sellable', 'condition_reclassification', 'stock_return',
         v_return_id, v_line_id, v_base_quantity, v_reclass_value,
         v_average_cost, v_average_cost,
         v_after_non_sellable_quantity, v_after_non_sellable_value, v_actor);
    END IF;
  END LOOP;

  UPDATE public.stock_returns
  SET status = 'posted', posted_by = v_actor, posted_at = now()
  WHERE id = v_return_id;

  PERFORM private.write_audit(
    v_actor, 'stock_return.posted', 'stock_return', v_return_id,
    jsonb_build_object(
      'return_no', trim(p_return_no),
      'source_location_id', p_source_location_id,
      'destination_location_id', p_destination_location_id,
      'return_date', p_return_date,
      'item_count', jsonb_array_length(p_items)
    )
  );

  RETURN v_return_id;
END
$$;

COMMENT ON FUNCTION private.rpc_create_stock_return_impl(text,uuid,uuid,date,jsonb,text)
  IS 'Warehouse stock return posting. Allows the same product in separate condition lines while preventing duplicate product/unit/condition lines.';

COMMIT;
