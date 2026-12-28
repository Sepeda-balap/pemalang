-- V2: Admin-only reversal for posted sales. Posted rows remain immutable.
BEGIN;

ALTER TABLE private.sales
  ADD COLUMN IF NOT EXISTS cancelled_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancellation_reason text;

CREATE OR REPLACE FUNCTION public.rpc_admin_reverse_sale(
  p_sale_id uuid,
  p_reason text
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid;
  v_sale_no text;
  v_sale_status text;
  v_line record;
  v_original_movement_id uuid;
  v_cost_quantity numeric(20,6);
  v_cost_value numeric(20,2);
  v_average_before numeric(20,6);
  v_after_quantity numeric(20,6);
  v_after_value numeric(20,2);
  v_average_after numeric(20,6);
BEGIN
  v_actor := private.require_app_actor(true, NULL);

  IF p_sale_id IS NULL THEN
    RAISE EXCEPTION 'Penjualan yang akan dikoreksi wajib dipilih';
  END IF;
  IF coalesce(length(trim(p_reason)), 0) < 5 THEN
    RAISE EXCEPTION 'Alasan koreksi wajib diisi minimal 5 karakter';
  END IF;

  SELECT sale_no, status
  INTO v_sale_no, v_sale_status
  FROM private.sales
  WHERE id = p_sale_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Penjualan tidak ditemukan';
  END IF;
  IF v_sale_status <> 'posted' THEN
    RAISE EXCEPTION 'Hanya penjualan berstatus posted yang dapat dikoreksi';
  END IF;

  FOR v_line IN
    SELECT id, product_id, source_location_id, base_quantity, cogs_amount
    FROM private.sale_items
    WHERE sale_id = p_sale_id
    ORDER BY product_id, source_location_id, id
  LOOP
    PERFORM pg_advisory_xact_lock(
      hashtextextended(v_line.product_id::text || ':' || v_line.source_location_id::text || ':good', 0)
    );

    SELECT id
    INTO v_original_movement_id
    FROM public.inventory_movements
    WHERE reference_type = 'sale'
      AND reference_id = p_sale_id
      AND reference_line_id = v_line.id
      AND movement_type = 'sale'
      AND quantity_delta_base < 0
    ORDER BY created_at
    LIMIT 1;

    IF v_original_movement_id IS NULL THEN
      RAISE EXCEPTION 'Mutasi stok asli untuk detail penjualan % tidak ditemukan', v_line.id;
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.inventory_movements
      WHERE reversal_of_id = v_original_movement_id
    ) THEN
      RAISE EXCEPTION 'Mutasi stok penjualan % sudah pernah dibalik', v_line.id;
    END IF;

    SELECT sellable_quantity_base, sellable_inventory_value, average_unit_cost
    INTO v_cost_quantity, v_cost_value, v_average_before
    FROM private.inventory_cost_balances
    WHERE product_id = v_line.product_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Saldo HPP untuk produk % tidak ditemukan', v_line.product_id;
    END IF;

    v_after_quantity := v_cost_quantity + v_line.base_quantity;
    v_after_value := v_cost_value + v_line.cogs_amount;
    v_average_after := CASE
      WHEN v_after_quantity = 0 THEN 0
      ELSE round(v_after_value / v_after_quantity, 6)
    END;

    INSERT INTO public.inventory_movements(
      product_id, stock_location_id, quantity_delta_base, stock_condition,
      movement_type, reference_type, reference_id, reference_line_id,
      occurred_at, recorded_by, reversal_of_id, notes
    )
    VALUES(
      v_line.product_id, v_line.source_location_id, v_line.base_quantity, 'good',
      'reversal', 'sale_reversal', p_sale_id, v_line.id,
      now(), v_actor, v_original_movement_id, 'Koreksi penjualan ' || v_sale_no || ': ' || trim(p_reason)
    );

    UPDATE private.inventory_cost_balances
    SET sellable_quantity_base = v_after_quantity,
        sellable_inventory_value = v_after_value,
        average_unit_cost = v_average_after,
        version = version + 1,
        updated_at = now()
    WHERE product_id = v_line.product_id;

    INSERT INTO private.inventory_cost_movements(
      product_id, cost_pool, movement_type, reference_type, reference_id,
      reference_line_id, quantity_delta_base, value_delta,
      average_cost_before, average_cost_after, quantity_after, value_after, created_by
    )
    VALUES(
      v_line.product_id, 'sellable', 'sale_reversal', 'sale_reversal', p_sale_id,
      v_line.id, v_line.base_quantity, v_line.cogs_amount,
      v_average_before, v_average_after, v_after_quantity, v_after_value, v_actor
    );
  END LOOP;

  UPDATE private.sales
  SET status = 'cancelled',
      cancelled_by = v_actor,
      cancelled_at = now(),
      cancellation_reason = trim(p_reason),
      updated_at = now()
  WHERE id = p_sale_id;

  PERFORM private.write_audit(
    v_actor,
    'sale.reversed',
    'sale',
    p_sale_id,
    jsonb_build_object('sale_no', v_sale_no, 'reason', trim(p_reason))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_reverse_sale(uuid,text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_admin_reverse_sale(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.rpc_admin_reversible_sales(
  p_limit integer DEFAULT 50
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rows jsonb;
BEGIN
  PERFORM private.require_app_actor(true, NULL);
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 200 THEN
    RAISE EXCEPTION 'Jumlah penjualan harus antara 1 dan 200';
  END IF;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', sale_id,
        'sale_no', sale_no,
        'sale_date', sale_date,
        'salesperson_name', salesperson_name,
        'net_sales', net_sales,
        'cogs', cogs,
        'gross_profit', net_sales - cogs
      )
      ORDER BY sale_date DESC, sale_no DESC
    ),
    '[]'::jsonb
  )
  INTO v_rows
  FROM (
    SELECT s.id AS sale_id, s.sale_no, s.sale_date, sp.full_name AS salesperson_name,
           coalesce(sum(si.net_amount), 0) AS net_sales,
           coalesce(sum(si.cogs_amount), 0) AS cogs
    FROM private.sales s
    JOIN private.sale_items si ON si.sale_id = s.id
    JOIN public.salespeople sp ON sp.id = s.salesperson_id
    WHERE s.status = 'posted'
    GROUP BY s.id, s.sale_no, s.sale_date, sp.full_name
    ORDER BY s.sale_date DESC, s.sale_no DESC
    LIMIT p_limit
  ) recent_sales;

  RETURN jsonb_build_object('rows', v_rows);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_reversible_sales(integer)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_admin_reversible_sales(integer) TO authenticated;

COMMENT ON FUNCTION public.rpc_admin_reverse_sale(uuid,text)
  IS 'Admin-only append-only sale reversal. Restores stock to the original source location and restores the sale COGS value to moving-average inventory cost.';
COMMENT ON FUNCTION public.rpc_admin_reversible_sales(integer)
  IS 'Returns recent posted sales eligible for Admin reversal; financial fields are returned only after Admin role validation.';

COMMIT;
