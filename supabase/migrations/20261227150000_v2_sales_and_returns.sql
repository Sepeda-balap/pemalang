BEGIN;

ALTER TABLE private.sales
  ADD COLUMN driver_id_snapshot uuid REFERENCES public.drivers(id) ON DELETE RESTRICT;
CREATE INDEX sales_driver_snapshot_idx ON private.sales(driver_id_snapshot);

-- Sales are recorded by the warehouse user without accepting or returning
-- any price fields. Current selling price and moving-average HPP are read
-- exclusively from private tables inside this transaction.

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
  v_gross numeric(20,2);
  v_average_cost numeric(20,6);
  v_cogs numeric(20,2);
  v_cost_quantity numeric(20,6);
  v_cost_value numeric(20,2);
  v_after_quantity numeric(20,6);
  v_after_value numeric(20,2);
  v_line_id uuid;
  v_location_type text;
  v_first_source_id uuid;
  v_driver_id uuid;
BEGIN
  v_actor := private.require_app_actor(false, p_sale_date);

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

  SELECT sl.location_type, assignment.driver_id
  INTO v_location_type, v_driver_id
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

    IF v_quantity IS NULL OR v_quantity <= 0 THEN
      RAISE EXCEPTION 'Jumlah penjualan harus lebih dari nol';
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
      v_sale_price, v_gross, 0, v_gross, v_average_cost, v_cogs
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

-- Stock return here means unsold stock returned from a vehicle/sales location
-- to the central warehouse. It is not a customer refund/credit-note workflow.
-- Damaged/reject/expired quantities are reclassified out of sellable HPP.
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
    ORDER BY value->>'product_id'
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

-- Financial totals are returned only to an authenticated Admin. The private
-- ledger remains unexposed through the Data API.
CREATE OR REPLACE FUNCTION public.rpc_admin_monthly_sales_summary(
  p_start date,
  p_end date
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_omzet numeric(20,2);
  v_cogs numeric(20,2);
  v_count bigint;
  v_recent jsonb;
BEGIN
  PERFORM private.require_app_actor(true, NULL);

  IF p_start IS NULL OR p_end IS NULL OR p_start > p_end
     OR p_end > (now() AT TIME ZONE 'Asia/Jakarta')::date THEN
    RAISE EXCEPTION 'Rentang tanggal laporan tidak valid';
  END IF;

  SELECT coalesce(sum(si.net_amount), 0),
         coalesce(sum(si.cogs_amount), 0),
         count(DISTINCT s.id)
  INTO v_omzet, v_cogs, v_count
  FROM private.sales s
  JOIN private.sale_items si ON si.sale_id = s.id
  WHERE s.status = 'posted'
    AND s.sale_date BETWEEN p_start AND p_end;

  SELECT coalesce(
    jsonb_agg(to_jsonb(recent) ORDER BY recent.sale_date DESC, recent.sale_no),
    '[]'::jsonb
  )
  INTO v_recent
  FROM (
    SELECT s.id, s.sale_no, s.sale_date,
           sp.full_name AS salesperson_name,
           d.full_name AS driver_name,
           coalesce(sum(si.net_amount), 0) AS omzet
    FROM private.sales s
    JOIN private.sale_items si ON si.sale_id = s.id
    JOIN public.salespeople sp ON sp.id = s.salesperson_id
    LEFT JOIN public.drivers d ON d.id = s.driver_id_snapshot
    WHERE s.status = 'posted'
      AND s.sale_date BETWEEN p_start AND p_end
    GROUP BY s.id, s.sale_no, s.sale_date, s.created_at, sp.full_name, d.full_name
    ORDER BY s.sale_date DESC, s.created_at DESC
    LIMIT 5
  ) recent;

  RETURN jsonb_build_object(
    'omzet', v_omzet,
    'cogs', v_cogs,
    'gross_profit', v_omzet - v_cogs,
    'transaction_count', v_count,
    'recent_sales', v_recent
  );
END
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_monthly_sales_summary(date,date)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_admin_monthly_sales_summary(date,date)
  TO authenticated;
COMMENT ON FUNCTION public.rpc_admin_monthly_sales_summary(date,date)
  IS 'Returns sales, COGS, gross profit and recent posted sales for an authenticated Admin; private financial tables are not exposed.';

REVOKE ALL ON FUNCTION private.rpc_create_sale_impl(text,date,uuid,jsonb,text)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.rpc_create_stock_return_impl(text,uuid,uuid,date,jsonb,text)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.rpc_create_sale(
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
BEGIN
  IF p_items IS NULL OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Sale items must be a non-empty JSON array';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_items) e(value)
    WHERE jsonb_typeof(e.value) IS DISTINCT FROM 'object'
       OR nullif(e.value->>'product_id', '') IS NULL
       OR nullif(e.value->>'source_location_id', '') IS NULL
       OR nullif(e.value->>'unit_id', '') IS NULL
       OR nullif(e.value->>'quantity', '') IS NULL
  ) THEN
    RAISE EXCEPTION 'Each sale item requires product, source location, unit, and quantity';
  END IF;

  RETURN private.rpc_create_sale_impl(
    p_sale_no, p_sale_date, p_salesperson_id, p_items, p_notes
  );
END
$$;

CREATE OR REPLACE FUNCTION public.rpc_create_stock_return(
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
BEGIN
  IF p_items IS NULL OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Return items must be a non-empty JSON array';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_items) e(value)
    WHERE jsonb_typeof(e.value) IS DISTINCT FROM 'object'
       OR nullif(e.value->>'product_id', '') IS NULL
       OR nullif(e.value->>'unit_id', '') IS NULL
       OR nullif(e.value->>'quantity', '') IS NULL
       OR nullif(e.value->>'condition', '') IS NULL
  ) THEN
    RAISE EXCEPTION 'Each return item requires product, unit, quantity, and condition';
  END IF;

  RETURN private.rpc_create_stock_return_impl(
    p_return_no, p_source_location_id, p_destination_location_id,
    p_return_date, p_items, p_notes
  );
END
$$;

REVOKE ALL ON FUNCTION public.rpc_create_sale(text,date,uuid,jsonb,text)
  FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.rpc_create_stock_return(text,uuid,uuid,date,jsonb,text)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_create_sale(text,date,uuid,jsonb,text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_create_stock_return(text,uuid,uuid,date,jsonb,text)
  TO authenticated;

COMMENT ON FUNCTION public.rpc_create_sale(text,date,uuid,jsonb,text)
  IS 'Posts a sale using private current sale prices and moving-average COGS; warehouse callers provide quantities only.';
COMMENT ON FUNCTION public.rpc_create_stock_return(text,uuid,uuid,date,jsonb,text)
  IS 'Posts unsold stock returns from vehicle/salesperson locations to central warehouse; non-good goods are reclassified to non-sellable inventory.';

COMMIT;
