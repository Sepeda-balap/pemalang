-- V2: Prevent posting a sale from another salesperson's assigned stock location.
BEGIN;
CREATE OR REPLACE FUNCTION private.rpc_create_sale_impl(
  p_sale_no text,
  p_sale_date date,
  p_salesperson_id uuid,
  p_items jsonb,
  p_notes text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid;
  v_sale_id uuid;
  v_item jsonb;
  v_product_id uuid;
  v_source_id uuid;
  v_unit_id uuid;
  v_quantity numeric(20,6);
  v_factor numeric(20,6);
  v_base_quantity numeric(20,6);
  v_available numeric(20,6);
  v_sale_price numeric(20,2);
  v_discount numeric(20,2);
  v_gross numeric(20,2);
  v_average_cost numeric(20,6);
  v_cogs numeric(20,2);
  v_cost_quantity numeric(20,6);
  v_cost_value numeric(20,2);
  v_after_quantity numeric(20,6);
  v_after_value numeric(20,2);
  v_line_id uuid;
  v_location_type text;
  v_location_salesperson_id uuid;
  v_first_source_id uuid;
  v_driver_id uuid;
BEGIN
  v_actor := private.require_app_actor(true, p_sale_date);

  IF coalesce(length(trim(p_sale_no)), 0) = 0 THEN
    RAISE EXCEPTION 'Nomor penjualan wajib diisi';
  END IF;
  IF p_sale_date IS NULL OR p_sale_date > (now() AT TIME ZONE 'Asia/Jakarta')::date THEN
    RAISE EXCEPTION 'Tanggal penjualan tidak valid';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Minimal satu barang harus dicatat';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.salespeople
    WHERE id = p_salesperson_id AND is_active IS TRUE
  ) THEN
    RAISE EXCEPTION 'Sales tidak aktif atau tidak ditemukan';
  END IF;

  v_first_source_id := (p_items->0->>'source_location_id')::uuid;
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_items) e(value)
    WHERE e.value->>'source_location_id' IS DISTINCT FROM v_first_source_id::text
  ) THEN
    RAISE EXCEPTION 'Satu nomor penjualan hanya boleh mengambil stok dari satu lokasi';
  END IF;

  SELECT sl.location_type, sl.salesperson_id, assignment.driver_id
  INTO v_location_type, v_location_salesperson_id, v_driver_id
  FROM public.stock_locations sl
  LEFT JOIN LATERAL (
    SELECT vda.driver_id
    FROM public.vehicle_driver_assignments vda
    WHERE vda.vehicle_id = sl.vehicle_id
      AND vda.assigned_from <= now()
      AND (vda.assigned_until IS NULL OR vda.assigned_until > now())
    ORDER BY vda.assigned_from DESC
    LIMIT 1
  ) assignment ON true
  WHERE sl.id = v_first_source_id
    AND sl.is_active IS TRUE;

  IF v_location_type IS NULL OR v_location_type NOT IN ('vehicle', 'salesperson') THEN
    RAISE EXCEPTION 'Lokasi sumber penjualan tidak valid';
  END IF;
  IF v_location_type = 'salesperson'
     AND v_location_salesperson_id IS DISTINCT FROM p_salesperson_id THEN
    RAISE EXCEPTION 'Lokasi stok sales harus sesuai dengan sales yang dipilih';
  END IF;
  IF v_location_type = 'vehicle' AND v_driver_id IS NULL THEN
    RAISE EXCEPTION 'Kendaraan belum memiliki penugasan driver aktif';
  END IF;

  INSERT INTO private.sales(
    sale_no, sale_date, salesperson_id, driver_id_snapshot,
    status, notes, recorded_by
  )
  VALUES(trim(p_sale_no), p_sale_date, p_salesperson_id, v_driver_id,
         'draft', p_notes, v_actor)
  RETURNING id INTO v_sale_id;

  FOR v_item IN
    SELECT value
    FROM jsonb_array_elements(p_items)
    ORDER BY value->>'product_id', value->>'source_location_id'
  LOOP
    IF jsonb_typeof(v_item) IS DISTINCT FROM 'object'
       OR nullif(v_item->>'product_id', '') IS NULL
       OR nullif(v_item->>'source_location_id', '') IS NULL
       OR nullif(v_item->>'unit_id', '') IS NULL
       OR nullif(v_item->>'quantity', '') IS NULL THEN
      RAISE EXCEPTION 'Setiap item memerlukan barang, lokasi stok, satuan, dan jumlah';
    END IF;

    v_product_id := (v_item->>'product_id')::uuid;
    v_source_id := (v_item->>'source_location_id')::uuid;
    v_unit_id := (v_item->>'unit_id')::uuid;
    v_quantity := (v_item->>'quantity')::numeric;
    v_discount := coalesce(nullif(v_item->>'discount_amount', '')::numeric, 0);

    IF v_quantity IS NULL OR v_quantity <= 0 THEN
      RAISE EXCEPTION 'Jumlah penjualan harus lebih dari nol';
    END IF;
    IF v_discount IS NULL OR v_discount < 0 THEN
      RAISE EXCEPTION 'Diskon tidak boleh negatif';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM private.sale_items si
      WHERE si.sale_id = v_sale_id
        AND si.product_id = v_product_id
        AND si.source_location_id = v_source_id
        AND si.unit_id = v_unit_id
    ) THEN
      RAISE EXCEPTION 'Barang/satuan/lokasi duplikat; gabungkan jumlahnya';
    END IF;

    SELECT location_type INTO v_location_type
    FROM public.stock_locations
    WHERE id = v_source_id AND is_active IS TRUE;

    IF v_location_type IS NULL OR v_location_type NOT IN ('vehicle', 'salesperson') THEN
      RAISE EXCEPTION 'Penjualan hanya boleh mengambil stok dari kendaraan atau lokasi sales';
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
      hashtextextended(v_product_id::text || ':' || v_source_id::text || ':good', 0)
    );

    SELECT coalesce(sum(quantity_delta_base), 0)
    INTO v_available
    FROM public.inventory_movements
    WHERE product_id = v_product_id
      AND stock_location_id = v_source_id
      AND stock_condition = 'good';

    IF v_available < v_base_quantity THEN
      RAISE EXCEPTION 'Stok tidak cukup untuk barang % (tersedia %, diminta %)',
        v_product_id, v_available, v_base_quantity;
    END IF;

    SELECT price INTO v_sale_price
    FROM private.product_sale_prices
    WHERE product_id = v_product_id
      AND unit_id = v_unit_id
      AND valid_until IS NULL
    ORDER BY valid_from DESC
    LIMIT 1 FOR SHARE;

    IF v_sale_price IS NULL THEN
      RAISE EXCEPTION 'Harga jual aktif belum ditetapkan untuk barang % dan satuan %',
        v_product_id, v_unit_id;
    END IF;

    SELECT sellable_quantity_base, sellable_inventory_value, average_unit_cost
    INTO v_cost_quantity, v_cost_value, v_average_cost
    FROM private.inventory_cost_balances
    WHERE product_id = v_product_id
    FOR UPDATE;

    IF NOT FOUND OR v_cost_quantity < v_base_quantity THEN
      RAISE EXCEPTION 'Saldo HPP barang % tidak mencukupi untuk penjualan', v_product_id;
    END IF;

    v_gross := round(v_quantity * v_sale_price, 2);
    IF v_discount > v_gross THEN
      RAISE EXCEPTION 'Diskon tidak boleh melebihi penjualan kotor';
    END IF;
    v_cogs := round(v_base_quantity * v_average_cost, 2);
    v_after_quantity := v_cost_quantity - v_base_quantity;
    v_after_value := greatest(0, v_cost_value - v_cogs);

    INSERT INTO private.sale_items(
      sale_id, product_id, source_location_id, unit_id,
      quantity, conversion_factor_snapshot, base_quantity,
      sale_unit_price_snapshot, gross_amount, discount_amount,
      net_amount, average_cost_snapshot, cogs_amount
    )
    VALUES(
      v_sale_id, v_product_id, v_source_id, v_unit_id,
      v_quantity, v_factor, v_base_quantity,
      v_sale_price, v_gross, v_discount, v_gross - v_discount, v_average_cost, v_cogs
    )
    RETURNING id INTO v_line_id;

    INSERT INTO public.inventory_movements(
      product_id, stock_location_id, quantity_delta_base, stock_condition,
      movement_type, reference_type, reference_id, reference_line_id, recorded_by
    )
    VALUES(
      v_product_id, v_source_id, -v_base_quantity, 'good',
      'sale', 'sale', v_sale_id, v_line_id, v_actor
    );

    UPDATE private.inventory_cost_balances
    SET sellable_quantity_base = v_after_quantity,
        sellable_inventory_value = v_after_value,
        average_unit_cost = CASE
          WHEN v_after_quantity = 0 THEN 0
          ELSE average_unit_cost
        END,
        version = version + 1,
        updated_at = now()
    WHERE product_id = v_product_id;

    INSERT INTO private.inventory_cost_movements(
      product_id, cost_pool, movement_type, reference_type, reference_id,
      reference_line_id, quantity_delta_base, value_delta,
      average_cost_before, average_cost_after,
      quantity_after, value_after, created_by
    )
    VALUES(
      v_product_id, 'sellable', 'sale_cogs', 'sale', v_sale_id,
      v_line_id, -v_base_quantity, -v_cogs,
      v_average_cost,
      CASE WHEN v_after_quantity = 0 THEN 0 ELSE v_average_cost END,
      v_after_quantity, v_after_value, v_actor
    );
  END LOOP;

  UPDATE private.sales
  SET status = 'posted', posted_by = v_actor, posted_at = now()
  WHERE id = v_sale_id;

  PERFORM private.write_audit(
    v_actor, 'sale.posted', 'sale', v_sale_id,
    jsonb_build_object(
      'sale_no', trim(p_sale_no),
      'sale_date', p_sale_date,
      'salesperson_id', p_salesperson_id,
      'driver_id_snapshot', v_driver_id,
      'item_count', jsonb_array_length(p_items)
    )
  );

  RETURN v_sale_id;
END
$$;
COMMIT;
